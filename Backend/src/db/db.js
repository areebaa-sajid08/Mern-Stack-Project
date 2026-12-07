import mongoose from "mongoose";
import { ensurePaymentIndexes } from "../models/payments.model.js";

let connectionPromise;

async function connectDB() {
    const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
    if (!uri) {
        throw new Error("MONGODB_URI or MONGO_URI must be set");
    }
    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }
    if (connectionPromise) {
        return connectionPromise;
    }

    connectionPromise = mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 })
        .then(async connection => {
            await ensurePaymentIndexes().catch(error => {
                console.warn("Could not verify payment indexes:", error.message);
            });
            console.log("Connected to MongoDB");
            return connection;
        })
        .finally(() => {
            connectionPromise = undefined;
        });
    return connectionPromise;
}

export default connectDB;
