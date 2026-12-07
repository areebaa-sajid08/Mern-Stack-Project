import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
    {
        customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking" },
        idempotencyKey: { type: String, required: true, maxlength: 200 },
        amount: { type: Number, required: true, min: 0.01 },
        type: { type: String, enum: ["booking_payment", "booking_refund", "wallet_credit", "wallet_topup"], required: true },
        method: { type: String, enum: ["wallet", "admin", "simulated"], default: "wallet" },
        status: { type: String, enum: ["completed", "paid"], default: "completed" },
        transactionId: { type: String, required: true, unique: true },
        creditedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
    },
    { timestamps: true }
);

paymentSchema.index({ customer: 1, idempotencyKey: 1 }, { unique: true });
paymentSchema.index(
    { booking: 1 },
    {
        unique: true,
        partialFilterExpression: {
            booking: { $exists: true },
            type: "booking_payment"
        }
    }
);

const paymentModel = mongoose.model("Payment", paymentSchema);

export async function ensurePaymentIndexes() {
    const indexes = await paymentModel.collection.indexes();
    const staleBookingIndex = indexes.find(
        index => index.name === "booking_1" && index.partialFilterExpression?.type !== "booking_payment"
    );
    if (staleBookingIndex) {
        await paymentModel.collection.dropIndex("booking_1");
        await paymentModel.createIndexes();
    }
}

export default paymentModel;
