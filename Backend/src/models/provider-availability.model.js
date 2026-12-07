import mongoose from "mongoose";

const providerAvailabilitySchema = new mongoose.Schema(
    {
        provider: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        date: {
            type: String,
            required: true,
            match: /^\d{4}-\d{2}-\d{2}$/
        },
        slots: {
            type: [String],
            default: [],
            validate: {
                validator: values => Array.isArray(values) && values.every(slot => /^\d{2}:\d{2}$/.test(slot)),
                message: "Each slot must be formatted as HH:mm"
            }
        }
    },
    { timestamps: true }
);

providerAvailabilitySchema.index({ provider: 1, date: 1 }, { unique: true });

export default mongoose.model("ProviderAvailability", providerAvailabilitySchema);
