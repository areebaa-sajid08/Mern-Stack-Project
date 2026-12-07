import { randomBytes } from "node:crypto";
import mongoose from "mongoose";

const statusHistoryChanges = new WeakMap();

const statusHistorySchema = new mongoose.Schema(
    {
        from: { type: String, default: null },
        to: { type: String, required: true },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        reason: { type: String, trim: true, maxlength: 500 },
        changedAt: { type: Date, default: Date.now }
    },
    { _id: false }
);

const bookingSchema = new mongoose.Schema(
    {
        bookingNumber: { type: String, required: true, unique: true },
        customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        provider: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        service: { type: mongoose.Schema.Types.ObjectId, ref: "Service", required: true },
        publicTrackingToken: {
            type: String,
            unique: true,
            sparse: true,
            select: false,
            default: () => randomBytes(12).toString("hex")
        },
        scheduledAt: { type: Date, required: true },
        address: { type: String, required: true, trim: true, maxlength: 500 },
        notes: { type: String, trim: true, maxlength: 2000 },
        categorySlug: { type: String, trim: true, lowercase: true, maxlength: 100 },
        categoryName: { type: String, trim: true, maxlength: 100 },
        area: { type: String, trim: true, maxlength: 200 },
        amount: { type: Number, required: true, min: 0.01 },
        status: {
            type: String,
            enum: ["pending", "confirmed", "on_the_way", "in_progress", "completed", "cancelled", "rejected"],
            default: "pending",
            index: true
        },
        paymentStatus: { type: String, enum: ["unpaid", "paid", "refunded"], default: "unpaid" },
        statusHistory: { type: [statusHistorySchema], default: [] }
    },
    { timestamps: true }
);

function updateTouchesPath(update, path) {
    if (!update || typeof update !== "object") return false;
    if (Object.hasOwn(update, path)) return true;
    return Object.entries(update).some(([operator, value]) => {
        if (!operator.startsWith("$") || !value || typeof value !== "object") return false;
        if (Object.keys(value).some(key => key === path || key.startsWith(`${path}.`))) return true;
        return operator === "$rename" && Object.values(value).includes(path);
    });
}

function getUpdatedStatus(update) {
    if (Object.hasOwn(update, "status")) return update.status;
    return update.$set?.status ?? update.$setOnInsert?.status;
}

function getPreviousStatus(filter) {
    if (typeof filter.status === "string") return filter.status;
    return filter.status?.$eq;
}

bookingSchema.pre("validate", function () {
    if (this.isNew) {
        this.statusHistory = [{
            from: null,
            to: this.status,
            changedBy: this.customer
        }];
        return;
    }
    if (this.isModified("statusHistory")) {
        this.invalidate("statusHistory", "Booking status history is append-only");
    }
    if (this.isModified("status")) {
        this.invalidate("status", "Use the booking status transition method");
    }
});

bookingSchema.pre("findOneAndUpdate", function () {
    const update = this.getUpdate() || {};
    if (updateTouchesPath(update, "statusHistory")) {
        throw new Error("Booking status history is append-only");
    }
    if (!updateTouchesPath(update, "status")) return;

    const change = statusHistoryChanges.get(this);
    const from = getPreviousStatus(this.getQuery());
    const to = getUpdatedStatus(update);
    if (!change || !from || !to || !change.changedBy) {
        throw new Error("Booking status must be changed through the status transition method");
    }

    this.setUpdate({
        ...update,
        $push: {
            ...update.$push,
            statusHistory: {
                from,
                to,
                changedBy: change.changedBy,
                ...(change.reason ? { reason: change.reason } : {})
            }
        }
    });
    statusHistoryChanges.delete(this);
});

for (const method of ["updateOne", "updateMany", "replaceOne", "findOneAndReplace"]) {
    bookingSchema.pre(method, function () {
        const update = this.getUpdate() || {};
        if (updateTouchesPath(update, "statusHistory") || updateTouchesPath(update, "status")) {
            throw new Error("Booking status and history must be updated through the status transition method");
        }
    });
}

bookingSchema.statics.transitionStatus = function (filter, { status, changedBy, reason, set = {} }, options = {}) {
    const query = this.findOneAndUpdate(
        filter,
        { $set: { ...set, status } },
        options
    );
    statusHistoryChanges.set(query, { changedBy, reason });
    return query;
};

bookingSchema.index({ customer: 1, createdAt: -1 });
bookingSchema.index({ provider: 1, createdAt: -1 });

export default mongoose.model("Booking", bookingSchema);
