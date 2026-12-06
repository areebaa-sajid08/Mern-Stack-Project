import mongoose from "mongoose";
import serviceCategoryModel from "../models/service-categories.model.js";
import serviceModel from "../models/services.model.js";
import userModel from "../models/users.model.js";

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
    return res.json({ success: true, data: visibleServices });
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
    return res.json({ success: true, data: service });
}

export async function createService(req, res) {
    const { category, title, description, price, location } = req.body || {};
    if (!mongoose.isValidObjectId(category)) {
        return res.status(400).json({ success: false, message: "Valid category is required" });
    }
    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
        return res.status(400).json({ success: false, message: "Price must be greater than zero" });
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
    const service = await serviceModel.create({
        provider: req.user.id,
        category,
        title,
        description,
        price: numericPrice,
        location
    });
    return res.status(201).json({ success: true, data: service });
}

export async function updateService(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid service id" });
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
    const service = await serviceModel.findOneAndUpdate(
        { _id: req.params.id, provider: req.user.id },
        { $set: updates },
        { returnDocument: "after", runValidators: true }
    );
    if (!service) return res.status(404).json({ success: false, message: "Service not found" });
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
