import mongoose from "mongoose";

const serviceSchema = new mongoose.Schema(
    {
        provider: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        category: { type: mongoose.Schema.Types.ObjectId, ref: "ServiceCategory", required: true },
        title: { type: String, required: true, trim: true, maxlength: 120 },
        description: { type: String, required: true, trim: true, maxlength: 3000 },
        price: { type: Number, required: true, min: 0.01 },
        location: { type: String, required: true, trim: true, maxlength: 200 },
        image: { type: String, trim: true, maxlength: 2048 },
        isActive: { type: Boolean, default: true }
    },
    { timestamps: true }
);

serviceSchema.index({ category: 1, isActive: 1 });
serviceSchema.index({ title: "text", description: "text", location: "text" });

export default mongoose.model("Service", serviceSchema);
