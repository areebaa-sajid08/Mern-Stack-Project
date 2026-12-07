import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
    {
        recipient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        booking: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Booking"
        },
        type: {
            type: String,
            enum: [
                "booking_created",
                "booking_status_changed",
                "provider_verified",
                "provider_rejected",
                "payment_completed",
                "wallet_topup",
                "review_received",
                "chat_message"
            ],
            required: true
        },
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },
        message: {
            type: String,
            required: true,
            trim: true,
            maxlength: 1200
        },
        readAt: {
            type: Date,
            default: null
        },
        isRead: {
            type: Boolean,
            default: false
        }
    },
    { timestamps: true }
);

notificationSchema.pre("init", function (document) {
    if (document.isRead === undefined) document.isRead = Boolean(document.readAt);
});
notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, readAt: 1 });
notificationSchema.index({ recipient: 1, isRead: 1 });

const notificationModel = mongoose.model("Notification", notificationSchema);
export default notificationModel;
