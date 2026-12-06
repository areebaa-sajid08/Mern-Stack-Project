import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../db/db.js";
import serviceCategoryModel from "../models/service-categories.model.js";

const categories = [
    { name: "Home Cleaning", slug: "home-cleaning", description: "Home and office cleaning services" },
    { name: "Plumbing", slug: "plumbing", description: "Plumbing installation and repair" },
    { name: "Electrical", slug: "electrical", description: "Electrical installation and repair" },
    { name: "Appliance Repair", slug: "appliance-repair", description: "Home appliance maintenance and repair" },
    { name: "Beauty and Wellness", slug: "beauty-wellness", description: "Personal care and wellness services" }
];

try {
    await connectDB();
    await Promise.all(categories.map(category => serviceCategoryModel.updateOne(
        { slug: category.slug },
        { $setOnInsert: category },
        { upsert: true }
    )));
    console.log("Sahulat service categories are ready");
} catch (error) {
    console.error("Could not seed Sahulat categories:", error.message);
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
