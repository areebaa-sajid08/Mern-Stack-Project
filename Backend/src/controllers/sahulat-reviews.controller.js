import mongoose from "mongoose";
import bookingModel from "../models/bookings.model.js";
import reviewModel from "../models/reviews.model.js";
import { createUserNotification } from "../services/sahulat-notifications.service.js";

export function summarizeRatings(reviews = []) {
    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let sum = 0;
    for (const review of reviews) {
        const rating = Number(review.rating);
        if (rating >= 1 && rating <= 5) {
            distribution[rating] = (distribution[rating] || 0) + 1;
            sum += rating;
        }
    }
    const totalReviews = reviews.length;
    return {
        averageRating: totalReviews ? Number((sum / totalReviews).toFixed(2)) : 0,
        totalReviews,
        distribution
    };
}

export async function getRatingMapByField(fieldName, ids) {
    if (!ids?.length || mongoose.connection.readyState !== 1) return new Map();
    const objectIds = ids
        .filter(id => mongoose.isValidObjectId(id))
        .map(id => new mongoose.Types.ObjectId(id));
    if (!objectIds.length) return new Map();

    const rows = await reviewModel.aggregate([
        { $match: { [fieldName]: { $in: objectIds } } },
        {
            $group: {
                _id: `$${fieldName}`,
                averageRating: { $avg: "$rating" },
                totalReviews: { $sum: 1 }
            }
        }
    ]);
    return new Map(
        rows.map(row => [
            row._id.toString(),
            {
                averageRating: Number((row.averageRating || 0).toFixed(2)),
                totalReviews: row.totalReviews || 0
            }
        ])
    );
}

export async function createReview(req, res) {
    const bookingId = req.params.id;
    if (!mongoose.isValidObjectId(bookingId)) {
        return res.status(400).json({ success: false, message: "Valid booking id is required" });
    }
    const { rating, comment } = req.body || {};
    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
        return res.status(400).json({ success: false, message: "Rating must be a whole number between 1 and 5" });
    }
    const trimmedComment = typeof comment === "string" ? comment.trim() : undefined;
    if (trimmedComment && trimmedComment.length > 1500) {
        return res.status(400).json({ success: false, message: "Comment must be 1,500 characters or fewer" });
    }

    const booking = await bookingModel.findOne({ _id: bookingId, customer: req.user.id }).lean();
    if (!booking) {
        return res.status(404).json({ success: false, message: "Booking not found" });
    }
    if (booking.status !== "completed") {
        return res.status(409).json({ success: false, message: "Only completed bookings can be reviewed" });
    }

    const existing = await reviewModel.exists({ booking: booking._id });
    if (existing) {
        return res.status(409).json({ success: false, message: "You have already reviewed this booking" });
    }

    const review = await reviewModel.create({
        booking: booking._id,
        customer: req.user.id,
        provider: booking.provider,
        service: booking.service,
        rating: numericRating,
        comment: trimmedComment || undefined
    });

    await createUserNotification({
        recipient: booking.provider,
        booking: booking._id,
        type: "review_received",
        title: "New customer review",
        message: `You received a ${numericRating}-star review for booking ${booking.bookingNumber}.`
    });

    const populated = await reviewModel.findById(review._id)
        .populate("customer", "name")
        .populate("service", "title")
        .lean();

    return res.status(201).json({ success: true, data: populated });
}

export async function listProviderReviews(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid provider id" });
    }
    const reviews = await reviewModel.find({ provider: req.params.id })
        .populate("customer", "name")
        .populate("service", "title")
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
    return res.json({
        success: true,
        data: {
            reviews,
            summary: summarizeRatings(reviews)
        }
    });
}

export async function listServiceReviews(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid service id" });
    }
    const reviews = await reviewModel.find({ service: req.params.id })
        .populate("customer", "name")
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
    return res.json({
        success: true,
        data: {
            reviews,
            summary: summarizeRatings(reviews)
        }
    });
}
