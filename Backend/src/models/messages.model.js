import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
    {
        booking: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Booking",
            required: true,
            index: true
        },
        sender: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        senderRole: {
            type: String,
            enum: ["customer", "provider", "admin"],
            required: true
        },
        text: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 500
        },
        readAt: {
            type: Date,
            default: null
        },
        createdAt: {
            type: Date,
            default: Date.now,
            immutable: true
        }
    },
    { versionKey: false }
);

messageSchema.index({ booking: 1, createdAt: 1, _id: 1 });

const messageModel = mongoose.model("Message", messageSchema);
export default messageModel;
