import mongoose from "mongoose";

const serviceCategorySchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 100 },
        slug: { type: String, required: true, lowercase: true, trim: true, unique: true },
        description: { type: String, trim: true, maxlength: 500 },
        isActive: { type: Boolean, default: true }
    },
    { timestamps: true }
);

export default mongoose.model("ServiceCategory", serviceCategorySchema);
