import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import bookingModel from "../models/bookings.model.js";
import paymentModel from "../models/payments.model.js";
import userModel from "../models/users.model.js";
import walletModel from "../models/wallets.model.js";
import { createUserNotification } from "../services/sahulat-notifications.service.js";

function getIdempotencyKey(req) {
    const key = req.get("Idempotency-Key") || req.body?.idempotencyKey;
    return normalizeIdempotencyKey(key);
}

function normalizeIdempotencyKey(value) {
    return typeof value === "string" && value.trim().length >= 8 && value.trim().length <= 200
        ? value.trim()
        : null;
}

export function canPayBooking(booking) {
    return booking.paymentStatus === "unpaid"
        && ["pending", "confirmed", "on_the_way", "in_progress", "completed"].includes(booking.status);
}

export async function getWallet(req, res) {
    const wallet = await walletModel.findOneAndUpdate(
        { user: req.user.id },
        { $setOnInsert: { balance: 0 } },
        { returnDocument: "after", upsert: true, setDefaultsOnInsert: true }
    ).select("balance updatedAt");
    const transactions = await paymentModel.find({ customer: req.user.id })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
    return res.json({ success: true, data: { wallet, transactions } });
}

export async function topUpWallet(req, res) {
    const { amount } = req.body || {};
    const idempotencyKey = normalizeIdempotencyKey(req.get("Idempotency-Key"));
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 100 || amount > 50_000) {
        return res.status(400).json({ success: false, message: "Amount must be between PKR 100 and PKR 50,000" });
    }
    if (!idempotencyKey) {
        return res.status(400).json({ success: false, message: "Idempotency-Key header must be 8 to 200 characters" });
    }

    const customerId = req.user.id;
    const existing = await paymentModel.findOne({ customer: customerId, idempotencyKey });
    if (existing) {
        if (existing.type !== "wallet_topup" || existing.amount !== amount) {
            return res.status(409).json({ success: false, message: "Idempotency key was already used for another request" });
        }
        const wallet = await walletModel.findOne({ user: customerId }).select("balance updatedAt").lean();
        return res.json({ success: true, data: { payment: existing, wallet }, idempotentReplay: true });
    }

    const session = await mongoose.startSession();
    let payment;
    let wallet;
    try {
        await session.withTransaction(async () => {
            wallet = await walletModel.findOneAndUpdate(
                { user: customerId },
                { $inc: { balance: amount }, $setOnInsert: { user: customerId } },
                { returnDocument: "after", upsert: true, setDefaultsOnInsert: true, session }
            );
            const [created] = await paymentModel.create([{
                customer: customerId,
                idempotencyKey,
                amount,
                type: "wallet_topup",
                method: "simulated",
                status: "paid",
                transactionId: randomUUID()
            }], { session });
            payment = created;
        });
    } catch (error) {
        if (error.code === 11000) {
            const duplicate = await paymentModel.findOne({ customer: customerId, idempotencyKey });
            if (duplicate?.type === "wallet_topup" && duplicate.amount === amount) {
                const currentWallet = await walletModel.findOne({ user: customerId }).select("balance updatedAt").lean();
                return res.json({
                    success: true,
                    data: { payment: duplicate, wallet: currentWallet },
                    idempotentReplay: true
                });
            }
            if (duplicate) {
                return res.status(409).json({ success: false, message: "Idempotency key was already used for another request" });
            }
        }
        throw error;
    } finally {
        await session.endSession();
    }

    await createUserNotification({
        recipient: customerId,
        type: "wallet_topup",
        title: "Wallet top-up complete",
        message: `PKR ${amount.toLocaleString("en-PK")} added to your wallet`
    });
    return res.status(201).json({ success: true, data: { payment, wallet } });
}

export async function payBooking(req, res) {
    const bookingId = req.params.id;
    const idempotencyKey = getIdempotencyKey(req);
    if (!mongoose.isValidObjectId(bookingId)) {
        return res.status(400).json({ success: false, message: "Valid booking id is required" });
    }
    if (!idempotencyKey) {
        return res.status(400).json({ success: false, message: "Idempotency-Key must be 8 to 200 characters" });
    }
    const existing = await paymentModel.findOne({ customer: req.user.id, idempotencyKey });
    if (existing) {
        if (existing.type !== "booking_payment" || existing.booking?.toString() !== bookingId) {
            return res.status(409).json({ success: false, message: "Idempotency key was already used for another request" });
        }
        return res.json({ success: true, data: existing, idempotentReplay: true });
    }
    const booking = await bookingModel.findOne({ _id: bookingId, customer: req.user.id });
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });
    if (!canPayBooking(booking)) {
        return res.status(409).json({ success: false, message: "Booking cannot be paid in its current state" });
    }

    const session = await mongoose.startSession();
    let payment;
    try {
        await session.withTransaction(async () => {
            const wallet = await walletModel.findOneAndUpdate(
                { user: req.user.id, balance: { $gte: booking.amount } },
                { $inc: { balance: -booking.amount } },
                { returnDocument: "after", session }
            );
            if (!wallet) {
                const exists = await walletModel.exists({ user: req.user.id }).session(session);
                throw Object.assign(new Error(exists ? "Insufficient wallet balance" : "Wallet has no funds"), {
                    statusCode: 409,
                    code: "WALLET_INSUFFICIENT_FUNDS"
                });
            }
            const [created] = await paymentModel.create([{
                customer: req.user.id,
                booking: booking.id,
                idempotencyKey,
                amount: booking.amount,
                type: "booking_payment",
                method: "wallet",
                transactionId: randomUUID()
            }], { session });
            const updated = await bookingModel.updateOne(
                { _id: booking.id, paymentStatus: "unpaid", status: { $in: ["pending", "confirmed", "on_the_way", "in_progress", "completed"] } },
                { $set: { paymentStatus: "paid" } },
                { session }
            );
            if (updated.modifiedCount !== 1) {
                throw Object.assign(new Error("Booking is no longer available for payment"), { statusCode: 409 });
            }
            payment = created;
        });
    } catch (error) {
        if (error.code === 11000) {
            const duplicate = await paymentModel.findOne({ customer: req.user.id, idempotencyKey });
            if (duplicate?.booking?.toString() === bookingId) {
                return res.json({ success: true, data: duplicate, idempotentReplay: true });
            }
            if (duplicate) {
                return res.status(409).json({ success: false, message: "Idempotency key was already used for another request" });
            }
        }
        if (error.statusCode) {
            return res.status(error.statusCode).json({ success: false, message: error.message });
        }
        throw error;
    } finally {
        await session.endSession();
    }

    await createUserNotification({
        recipient: booking.provider,
        booking: booking.id,
        type: "payment_completed",
        title: "Booking payment received",
        message: `Payment for booking ${booking.bookingNumber} is complete.`
    });
    return res.status(201).json({ success: true, data: payment });
}

export async function creditWallet(req, res) {
    const { userId, amount } = req.body || {};
    const idempotencyKey = getIdempotencyKey(req);
    const creditAmount = Number(amount);
    if (!mongoose.isValidObjectId(userId)) {
        return res.status(400).json({ success: false, message: "Valid userId is required" });
    }
    if (!Number.isFinite(creditAmount) || creditAmount <= 0) {
        return res.status(400).json({ success: false, message: "Amount must be greater than zero" });
    }
    if (!idempotencyKey) {
        return res.status(400).json({ success: false, message: "Idempotency-Key must be 8 to 200 characters" });
    }
    const customer = await userModel.findOne({ _id: userId, role: "customer", isActive: true }).select("_id");
    if (!customer) return res.status(404).json({ success: false, message: "Active customer not found" });
    const existing = await paymentModel.findOne({ customer: userId, idempotencyKey });
    if (existing) {
        if (existing.type !== "wallet_credit" || existing.amount !== creditAmount) {
            return res.status(409).json({ success: false, message: "Idempotency key was already used for another request" });
        }
        return res.json({ success: true, data: existing, idempotentReplay: true });
    }

    const session = await mongoose.startSession();
    let payment;
    try {
        await session.withTransaction(async () => {
            await walletModel.findOneAndUpdate(
                { user: userId },
                { $inc: { balance: creditAmount }, $setOnInsert: { user: userId } },
                { returnDocument: "after", upsert: true, setDefaultsOnInsert: true, session }
            );
            const [created] = await paymentModel.create([{
                customer: userId,
                idempotencyKey,
                amount: creditAmount,
                type: "wallet_credit",
                method: "admin",
                transactionId: randomUUID(),
                creditedBy: req.user.id
            }], { session });
            payment = created;
        });
    } catch (error) {
        if (error.code === 11000) {
            const duplicate = await paymentModel.findOne({ customer: userId, idempotencyKey });
            if (duplicate?.type === "wallet_credit" && duplicate.amount === creditAmount) {
                return res.json({ success: true, data: duplicate, idempotentReplay: true });
            }
        }
        throw error;
    } finally {
        await session.endSession();
    }
    return res.status(201).json({ success: true, data: payment });
}
