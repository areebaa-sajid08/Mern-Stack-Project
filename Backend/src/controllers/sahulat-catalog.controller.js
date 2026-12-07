import mongoose from "mongoose";
import serviceCategoryModel from "../models/service-categories.model.js";
import serviceModel from "../models/services.model.js";
import userModel from "../models/users.model.js";
import { getRatingMapByField } from "./sahulat-reviews.controller.js";
import uploadFile from "../../services/storage.service.js";

export function isValidServiceImageFile(file) {
    if (!file?.buffer) return false;
    const isJpeg = file.mimetype === "image/jpeg" && file.buffer[0] === 0xff && file.buffer[1] === 0xd8;
    const isPng = file.mimetype === "image/png" && file.buffer.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
    const isWebp =
        file.mimetype === "image/webp" &&
        file.buffer.subarray(0, 4).toString() === "RIFF" &&
        file.buffer.subarray(8, 12).toString() === "WEBP";
    return isJpeg || isPng || isWebp;
}

function isValidImageUrl(value) {
    if (typeof value !== "string" || !value.trim()) return false;
    try {
        const parsed = new URL(value.trim());
        return parsed.protocol === "https:";
    } catch {
        return false;
    }
}

export async function listCategories(_req, res) {
    const categories = await serviceCategoryModel.find({ isActive: true }).sort({ name: 1 }).lean();
    return res.json({ success: true, data: categories });
}

export async function createCategory(req, res) {
    const { name, description } = req.body || {};
    if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({ success: false, message: "Category name is required" });
    }
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const category = await serviceCategoryModel.create({ name: name.trim(), slug, description });
    return res.status(201).json({ success: true, data: category });
}

export async function listServices(req, res) {
    const filter = { isActive: true };
    if (req.query.category) {
        if (!mongoose.isValidObjectId(req.query.category)) {
            return res.status(400).json({ success: false, message: "Invalid category id" });
        }
        filter.category = req.query.category;
    }
    if (req.query.provider) {
        if (!mongoose.isValidObjectId(req.query.provider)) {
            return res.status(400).json({ success: false, message: "Invalid provider id" });
        }
        filter.provider = req.query.provider;
    }
    if (typeof req.query.search === "string" && req.query.search.trim()) {
        filter.$text = { $search: req.query.search.trim() };
    }

    const services = await serviceModel.find(filter)
        .populate("category", "name slug")
        .populate({ path: "provider", select: "name profileImage providerProfile phone address isActive" })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
    const visibleServices = services.filter(service =>
        service.provider?.providerProfile?.verificationStatus === "verified"
        && service.provider.isActive
    );
    const providerRatings = await getRatingMapByField(
        "provider",
        visibleServices.map(service => service.provider?._id?.toString())
    );
    const enriched = visibleServices.map(service => ({
        ...service,
        ratingSummary: providerRatings.get(service.provider?._id?.toString()) || { averageRating: 0, totalReviews: 0 }
    }));
    return res.json({ success: true, data: enriched });
}

export async function getService(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid service id" });
    }
    const service = await serviceModel.findOne({ _id: req.params.id, isActive: true })
        .populate("category", "name slug")
        .populate({ path: "provider", select: "name profileImage phone address providerProfile.bio providerProfile.verificationStatus isActive" })
        .lean();
    if (!service || !service.provider?.isActive || service.provider.providerProfile?.verificationStatus !== "verified") {
        return res.status(404).json({ success: false, message: "Service not found" });
    }
    const providerRatings = await getRatingMapByField("provider", [service.provider._id.toString()]);
    return res.json({
        success: true,
        data: {
            ...service,
            ratingSummary: providerRatings.get(service.provider._id.toString()) || { averageRating: 0, totalReviews: 0 }
        }
    });
}

export async function createService(req, res) {
    const { category, title, description, price, location, image } = req.body || {};
    if (!mongoose.isValidObjectId(category)) {
        return res.status(400).json({ success: false, message: "Valid category is required" });
    }
    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
        return res.status(400).json({ success: false, message: "Price must be greater than zero" });
    }
    if (req.file && !isValidServiceImageFile(req.file)) {
        return res.status(400).json({ success: false, message: "Service image must be a valid JPEG, PNG, or WebP file" });
    }
    const activeCategory = await serviceCategoryModel.exists({ _id: category, isActive: true });
    if (!activeCategory) {
        return res.status(404).json({ success: false, message: "Active category not found" });
    }
    const provider = await userModel.findOne({
        _id: req.user.id,
        role: "provider",
        "providerProfile.verificationStatus": "verified",
        isActive: true
    });
    if (!provider) {
        return res.status(403).json({ success: false, message: "Provider verification is required to publish services" });
    }

    let imageUrl;
    if (req.file) {
        const uploaded = await uploadFile(req.file.buffer, req.file.originalname, "sahulat/services");
        imageUrl = uploaded.url;
    } else if (isValidImageUrl(image)) {
        imageUrl = image.trim();
    }

    const service = await serviceModel.create({
        provider: req.user.id,
        category,
        title,
        description,
        price: numericPrice,
        location,
        ...(imageUrl ? { image: imageUrl } : {})
    });
    return res.status(201).json({ success: true, data: service });
}

export async function updateService(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid service id" });
    }
    if (req.file && !isValidServiceImageFile(req.file)) {
        return res.status(400).json({ success: false, message: "Service image must be a valid JPEG, PNG, or WebP file" });
    }
    const updates = {};
    for (const field of ["title", "description", "location", "isActive"]) {
        if (req.body?.[field] !== undefined) updates[field] = req.body[field];
    }
    if (req.body?.price !== undefined) {
        const price = Number(req.body.price);
        if (!Number.isFinite(price) || price <= 0) {
            return res.status(400).json({ success: false, message: "Price must be greater than zero" });
        }
        updates.price = price;
    }
    if (req.body?.category !== undefined) {
        if (!mongoose.isValidObjectId(req.body.category)
            || !await serviceCategoryModel.exists({ _id: req.body.category, isActive: true })) {
            return res.status(400).json({ success: false, message: "Valid active category is required" });
        }
        updates.category = req.body.category;
    }

    const existing = await serviceModel.findOne({ _id: req.params.id, provider: req.user.id }).select("_id");
    if (!existing) return res.status(404).json({ success: false, message: "Service not found" });

    if (req.file) {
        const uploaded = await uploadFile(req.file.buffer, req.file.originalname, "sahulat/services");
        updates.image = uploaded.url;
    } else if (req.body?.removeImage === "true" || req.body?.removeImage === true || req.body?.image === "") {
        updates.image = null;
    } else if (isValidImageUrl(req.body?.image)) {
        updates.image = req.body.image.trim();
    }

    const service = await serviceModel.findOneAndUpdate(
        { _id: req.params.id, provider: req.user.id },
        { $set: updates },
        { returnDocument: "after", runValidators: true }
    );
    return res.json({ success: true, data: service });
}

export async function deleteService(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid service id" });
    }
    const service = await serviceModel.findOneAndUpdate(
        { _id: req.params.id, provider: req.user.id },
        { $set: { isActive: false } },
        { returnDocument: "after" }
    );
    if (!service) return res.status(404).json({ success: false, message: "Service not found" });
    return res.json({ success: true, message: "Service deactivated" });
}
