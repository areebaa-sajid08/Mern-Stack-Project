import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../db/db.js";
import bookingModel from "../models/bookings.model.js";

try {
    await connectDB();
    const bookings = await bookingModel.find({
        $or: [
            { categorySlug: { $exists: false } },
            { categorySlug: null },
            { categoryName: { $exists: false } },
            { categoryName: null },
            { area: { $exists: false } },
            { area: null }
        ]
    }).populate({
        path: "service",
        select: "category location",
        populate: { path: "category", select: "name slug" }
    });

    const operations = [];
    let skipped = 0;
    for (const booking of bookings) {
        const service = booking.service;
        const snapshot = {};
        if (!booking.categorySlug && service?.category?.slug) snapshot.categorySlug = service.category.slug;
        if (!booking.categoryName && service?.category?.name) snapshot.categoryName = service.category.name;
        if (!booking.area && service?.location) snapshot.area = service.location;
        if (Object.keys(snapshot).length) {
            operations.push({ updateOne: { filter: { _id: booking._id }, update: { $set: snapshot } } });
        }
        if (
            (!booking.categorySlug && !snapshot.categorySlug)
            || (!booking.categoryName && !snapshot.categoryName)
            || (!booking.area && !snapshot.area)
        ) {
            skipped += 1;
            console.warn(`Could not fully backfill booking ${booking.bookingNumber}: service or category data is unavailable`);
        }
    }

    if (operations.length) await bookingModel.bulkWrite(operations, { ordered: false });
    console.log(`Backfilled booking snapshots for ${operations.length} bookings; ${skipped} require review.`);
    if (skipped) process.exitCode = 1;
} catch (error) {
    console.error("Could not backfill booking snapshots:", error.message);
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
