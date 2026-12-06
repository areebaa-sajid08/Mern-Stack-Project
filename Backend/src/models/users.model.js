import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            maxlength: 254,
            match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/
        },
        password: {
            type: String,
            required: true,
            select: false
        },
        role: {
            type: String,
            enum: ["admin", "provider", "customer"],
            default: "customer",
            required: true
        },
        phone: {
            type: String,
            trim: true,
            maxlength: 30
        },
        address: {
            type: String,
            trim: true,
            maxlength: 500
        },
        providerProfile: {
            bio: { type: String, trim: true, maxlength: 2000 },
            verificationStatus: {
                type: String,
                enum: ["pending", "verified", "rejected"],
                default: "pending"
            },
            verificationDocuments: {
                type: [String],
                default: []
            },
            rejectionReason: { type: String, trim: true, maxlength: 500 },
            verifiedAt: { type: Date, default: null }
        },
        profileImage: {
            type: String,
            trim: true,
            maxlength: 2048
        },
        isActive: {
            type: Boolean,
            default: true,
            required: true
        }
    },
    {
        timestamps: true,
        toJSON: {
            transform(_document, result) {
                delete result.password;
                delete result.__v;
                return result;
            }
        }
    }
);

userSchema.index({ role: 1, isActive: 1, name: 1 });

const userModel = mongoose.model("User", userSchema);
export default userModel;
