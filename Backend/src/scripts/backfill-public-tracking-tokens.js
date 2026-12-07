import "dotenv/config";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import connectDB from "../db/db.js";
import bookingModel from "../models/bookings.model.js";

const missingTokenFilter = {
    $or: [
        { publicTrackingToken: { $exists: false } },
        { publicTrackingToken: null },
        { publicTrackingToken: "" }
    ]
};

try {
    await connectDB();
    const bookings = await bookingModel.find(missingTokenFilter).select("_id").lean();
    let updated = 0;

    for (const booking of bookings) {
        const result = await bookingModel.updateOne(
            { _id: booking._id, ...missingTokenFilter },
            { $set: { publicTrackingToken: randomBytes(12).toString("hex") } }
        );
        updated += result.modifiedCount;
    }

    console.log(`Added public tracking tokens to ${updated} bookings.`);
} catch (error) {
    console.error("Could not backfill public tracking tokens:", error.message);
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
