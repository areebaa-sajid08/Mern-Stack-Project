import mongoose from "mongoose";
import userModel from "../models/users.model.js";
import serviceModel from "../models/services.model.js";
import { createUserNotification } from "../services/sahulat-notifications.service.js";
import { getRatingMapByField } from "./sahulat-reviews.controller.js";
import uploadFile from "../../services/storage.service.js";

export async function listProviders(_req, res) {
    const providers = await userModel.find({
        role: "provider",
        isActive: true,
        "providerProfile.verificationStatus": "verified"
    }).select("name profileImage phone address providerProfile.bio providerProfile.verifiedAt").lean();
    const ratings = await getRatingMapByField("provider", providers.map(provider => provider._id.toString()));
    const results = await Promise.all(providers.map(async provider => ({
        ...provider,
        ratingSummary: ratings.get(provider._id.toString()) || { averageRating: 0, totalReviews: 0 },
        services: await serviceModel.find({ provider: provider._id, isActive: true })
            .populate("category", "name slug")
            .select("title description price location category image")
            .lean()
    })));
    return res.json({ success: true, data: results });
}

export async function getProvider(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid provider id" });
    }
    const provider = await userModel.findOne({
        _id: req.params.id,
        role: "provider",
        isActive: true,
        "providerProfile.verificationStatus": "verified"
    }).select("name profileImage phone address providerProfile.bio providerProfile.verifiedAt providerProfile.verificationStatus").lean();
    if (!provider) return res.status(404).json({ success: false, message: "Provider not found" });
    const [services, ratings] = await Promise.all([
        serviceModel.find({ provider: provider._id, isActive: true })
            .populate("category", "name slug")
            .select("title description price location category image")
            .lean(),
        getRatingMapByField("provider", [provider._id.toString()])
    ]);
    return res.json({
        success: true,
        data: {
            ...provider,
            ratingSummary: ratings.get(provider._id.toString()) || { averageRating: 0, totalReviews: 0 },
            services
        }
    });
}

export async function updateProviderProfile(req, res) {
    const updates = {};
    for (const field of ["name", "phone", "address"]) {
        if (typeof req.body?.[field] === "string") updates[field] = req.body[field].trim();
    }
    if (typeof req.body?.bio === "string") updates["providerProfile.bio"] = req.body.bio.trim();
    const provider = await userModel.findOneAndUpdate(
        { _id: req.user.id, role: "provider" },
        { $set: updates },
        { returnDocument: "after", runValidators: true }
    ).select("name email role phone address providerProfile");
    if (!provider) return res.status(404).json({ success: false, message: "Provider account not found" });
    return res.json({ success: true, data: provider });
}

export async function uploadVerificationDocuments(req, res) {
    if (!req.files?.length) {
        return res.status(400).json({ success: false, message: "At least one verification document is required" });
    }
    for (const file of req.files) {
        const pdf = file.mimetype === "application/pdf" && file.buffer.subarray(0, 5).toString() === "%PDF-";
        const image = file.mimetype === "image/jpeg" && file.buffer[0] === 0xff && file.buffer[1] === 0xd8
            || file.mimetype === "image/png" && file.buffer.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
        if (!pdf && !image) {
            return res.status(400).json({ success: false, message: "Documents must be valid PDF, JPEG, or PNG files" });
        }
    }
    const uploads = await Promise.all(req.files.map(file =>
        uploadFile(file.buffer, file.originalname, "sahulat/provider-verification")
    ));
    const urls = uploads.map(upload => upload.url);
    const provider = await userModel.findOneAndUpdate(
        { _id: req.user.id, role: "provider" },
        {
            $set: {
                "providerProfile.verificationDocuments": urls,
                "providerProfile.verificationStatus": "pending",
                "providerProfile.rejectionReason": null,
                "providerProfile.verifiedAt": null
            }
        },
        { returnDocument: "after", runValidators: true }
    ).select("providerProfile");
    if (!provider) return res.status(404).json({ success: false, message: "Provider account not found" });
    return res.status(201).json({ success: true, data: provider.providerProfile });
}

export async function reviewProvider(req, res) {
    const { status, reason } = req.body || {};
    if (!["verified", "rejected"].includes(status)) {
        return res.status(400).json({ success: false, message: "Status must be verified or rejected" });
    }
    if (status === "rejected" && (typeof reason !== "string" || !reason.trim())) {
        return res.status(400).json({ success: false, message: "A rejection reason is required" });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid provider id" });
    }
    if (status === "verified") {
        const hasDocuments = await userModel.exists({
            _id: req.params.id,
            role: "provider",
            "providerProfile.verificationDocuments.0": { $exists: true }
        });
        if (!hasDocuments) {
            return res.status(400).json({ success: false, message: "Provider must submit verification documents first" });
        }
    }
    const provider = await userModel.findOneAndUpdate(
        { _id: req.params.id, role: "provider" },
        {
            $set: {
                "providerProfile.verificationStatus": status,
                "providerProfile.rejectionReason": status === "rejected" ? reason.trim() : null,
                "providerProfile.verifiedAt": status === "verified" ? new Date() : null
            }
        },
        { returnDocument: "after", runValidators: true }
    ).select("name email providerProfile");
    if (!provider) return res.status(404).json({ success: false, message: "Provider not found" });
    await createUserNotification({
        recipient: provider.id,
        type: status === "verified" ? "provider_verified" : "provider_rejected",
        title: status === "verified" ? "Provider verified" : "Verification update",
        message: status === "verified" ? "Your provider account is verified." : reason.trim()
    });
    return res.json({ success: true, data: provider });
}

export async function listPendingProviders(_req, res) {
    const providers = await userModel.find({
        role: "provider",
        "providerProfile.verificationStatus": "pending"
    }).select("name email phone address providerProfile").sort({ createdAt: 1 }).lean();
    return res.json({ success: true, data: providers });
}
