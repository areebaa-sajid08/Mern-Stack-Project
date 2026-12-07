import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema(
    {
        booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", required: true, unique: true },
        customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        provider: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        service: { type: mongoose.Schema.Types.ObjectId, ref: "Service", required: true, index: true },
        rating: { type: Number, required: true, min: 1, max: 5, validate: { validator: Number.isInteger, message: "Rating must be a whole number from 1 to 5" } },
        comment: { type: String, trim: true, maxlength: 1500 }
    },
    { timestamps: true }
);

reviewSchema.index({ provider: 1, createdAt: -1 });
reviewSchema.index({ service: 1, createdAt: -1 });

export default mongoose.model("Review", reviewSchema);
