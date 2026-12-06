import mongoose from "mongoose";
import bookingCounterModel from "../models/booking-counter.model.js";
import bookingModel from "../models/bookings.model.js";
import paymentModel from "../models/payments.model.js";
import serviceModel from "../models/services.model.js";
import userModel from "../models/users.model.js";
import walletModel from "../models/wallets.model.js";
import { createUserNotification } from "../services/sahulat-notifications.service.js";
import { emitToUser, emitToUsers } from "../sockets/index.js";

async function nextBookingNumber() {
    const year = new Date().getFullYear();
    const counter = await bookingCounterModel.findOneAndUpdate(
        { _id: `booking-${year}` },
        { $inc: { sequence: 1 } },
        { returnDocument: "after", upsert: true, setDefaultsOnInsert: true }
    );
    return `SH-${year}-${String(counter.sequence).padStart(4, "0")}`;
}

function populateBooking(query) {
    return query
        .populate("customer", "name email phone")
        .populate("provider", "name email phone profileImage")
        .populate({ path: "service", select: "title description price location category", populate: { path: "category", select: "name slug" } });
}

export async function createBooking(req, res) {
    const { serviceId, scheduledAt, address, notes } = req.body || {};
    if (!mongoose.isValidObjectId(serviceId)) {
        return res.status(400).json({ success: false, message: "Valid serviceId is required" });
    }
    const date = new Date(scheduledAt);
    if (!scheduledAt || Number.isNaN(date.getTime()) || date <= new Date()) {
        return res.status(400).json({ success: false, message: "scheduledAt must be a future date" });
    }
    const service = await serviceModel.findOne({ _id: serviceId, isActive: true })
        .populate("provider", "role isActive providerProfile.verificationStatus")
        .populate("category", "name slug");
    if (!service || !service.provider?.isActive || service.provider.role !== "provider"
        || service.provider.providerProfile?.verificationStatus !== "verified") {
        return res.status(404).json({ success: false, message: "Available verified service not found" });
    }
    if (!service.category) {
        return res.status(409).json({ success: false, message: "The service category is unavailable" });
    }
    const bookingNumber = await nextBookingNumber();
    const booking = await bookingModel.create({
        bookingNumber,
        customer: req.user.id,
        provider: service.provider.id,
        service: service.id,
        scheduledAt: date,
        address,
        notes,
        categorySlug: service.category.slug,
        categoryName: service.category.name,
        area: service.location,
        amount: service.price,
        status: "pending"
    });
    const data = await populateBooking(bookingModel.findById(booking.id)).lean();
    emitToUser(service.provider.id, "booking:new", buildNewBookingEvent(data));
    await createUserNotification({
        recipient: service.provider.id,
        booking: booking.id,
        type: "booking_created",
        title: "New booking request",
        message: `Booking ${bookingNumber} is waiting for your response.`
    });
    return res.status(201).json({ success: true, data });
}

export async function listBookings(req, res) {
    const filter = {};
    if (req.user.role === "customer") filter.customer = req.user.id;
    if (req.user.role === "provider") filter.provider = req.user.id;
    if (req.user.role === "admin" && req.query.status) filter.status = req.query.status;
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const [bookings, total] = await Promise.all([
        populateBooking(bookingModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)).lean(),
        bookingModel.countDocuments(filter)
    ]);
    return res.json({ success: true, data: { bookings, pagination: { page, limit, total } } });
}

export async function getBooking(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid booking id" });
    }
    const filter = { _id: req.params.id };
    if (req.user.role === "customer") filter.customer = req.user.id;
    if (req.user.role === "provider") filter.provider = req.user.id;
    const booking = await populateBooking(bookingModel.findOne(filter)).lean();
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });
    return res.json({ success: true, data: booking });
}

export function buildBookingReceiptData(booking, payment, refund) {
    return {
        receiptNumber: payment.transactionId,
        bookingNumber: booking.bookingNumber,
        serviceTitle: booking.service.title,
        category: booking.service.category?.name ?? null,
        providerName: booking.provider.name,
        customerName: booking.customer.name,
        scheduledAt: booking.scheduledAt,
        address: booking.address,
        amount: payment.amount,
        paymentMethod: payment.method,
        paidAt: payment.createdAt,
        paymentStatus: booking.paymentStatus,
        ...(refund ? {
            refund: {
                transactionId: refund.transactionId,
                amount: refund.amount,
                refundedAt: refund.createdAt
            }
        } : {})
    };
}

export function getBookingReceiptFilter(user, bookingId) {
    const filter = { _id: bookingId };
    if (user.role === "customer") filter.customer = user.id;
    if (user.role === "provider") filter.provider = user.id;
    return filter;
}

export async function getBookingReceipt(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ success: false, message: "Booking not found" });
    }
    const booking = await bookingModel.findOne(getBookingReceiptFilter(req.user, req.params.id))
        .populate({
            path: "service",
            select: "title category",
            populate: { path: "category", select: "name" }
        })
        .populate("provider", "name")
        .populate("customer", "name")
        .lean();
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });
    if (!["paid", "refunded"].includes(booking.paymentStatus)) {
        return res.status(409).json({
            success: false,
            code: "BOOKING_NOT_PAID",
            message: "A receipt is available only after this booking is paid or refunded."
        });
    }
    if (!booking.service || !booking.provider || !booking.customer) {
        return res.status(409).json({ success: false, message: "Receipt details are unavailable for this booking" });
    }
    const payment = await paymentModel.findOne({ booking: booking._id, type: "booking_payment" })
        .select("transactionId amount method createdAt")
        .lean();
    if (!payment) {
        return res.status(409).json({ success: false, message: "The booking payment record is unavailable" });
    }
    let refund;
    if (booking.paymentStatus === "refunded") {
        refund = await paymentModel.findOne({ booking: booking._id, type: "booking_refund" })
            .select("transactionId amount createdAt")
            .lean();
        if (!refund) {
            return res.status(409).json({ success: false, message: "The booking refund record is unavailable" });
        }
    }
    return res.json({ success: true, data: buildBookingReceiptData(booking, payment, refund) });
}

export const bookingTransitions = {
    customer: { pending: ["cancelled"], confirmed: ["cancelled"] },
    provider: {
        pending: ["confirmed", "rejected"],
        confirmed: ["on_the_way"],
        on_the_way: ["in_progress"],
        in_progress: ["completed"]
    },
    admin: {
        pending: ["confirmed", "rejected", "cancelled"],
        confirmed: ["on_the_way", "cancelled"],
        on_the_way: ["in_progress", "cancelled"],
        in_progress: ["completed", "cancelled"]
    }
};

export function canTransitionBooking(user, booking, nextStatus) {
    if (!user || !booking) return false;
    const transitions = bookingTransitions[user?.role];
    if (!transitions?.[booking.status]?.includes(nextStatus)) return false;
    if (user.role === "admin") return true;
    const owner = user.role === "customer" ? booking.customer : booking.provider;
    const userId = user.id ?? user._id;
    return owner != null && userId != null
        && (owner._id ?? owner).toString() === userId.toString();
}

export function shouldRefundBooking(booking, nextStatus) {
    return booking.paymentStatus === "paid" && ["cancelled", "rejected"].includes(nextStatus);
}

export function buildNewBookingEvent(booking) {
    return {
        bookingId: booking._id,
        bookingNumber: booking.bookingNumber,
        serviceTitle: booking.service?.title,
        customerName: booking.customer?.name,
        scheduledAt: booking.scheduledAt,
        address: booking.address,
        amount: booking.amount,
        status: booking.status,
        paymentStatus: booking.paymentStatus
    };
}

export function buildBookingStatusEvent(booking) {
    const latestHistory = booking.statusHistory?.[booking.statusHistory.length - 1];
    return {
        bookingId: booking._id,
        bookingNumber: booking.bookingNumber,
        status: booking.status,
        paymentStatus: booking.paymentStatus,
        changedAt: latestHistory?.changedAt ?? booking.updatedAt
    };
}

const statusLabels = {
    pending: "Requested",
    confirmed: "Accepted",
    on_the_way: "On the way",
    in_progress: "In progress",
    completed: "Completed",
    cancelled: "Cancelled",
    rejected: "Declined"
};

export async function updateBookingStatus(req, res) {
    const { status, reason } = req.body || {};
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid booking id" });
    }
    const booking = await bookingModel.findById(req.params.id);
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });
    if (!canTransitionBooking(req.user, booking, status)) {
        return res.status(400).json({ success: false, message: "Invalid booking status transition" });
    }
    if (["cancelled", "rejected"].includes(status) && (typeof reason !== "string" || !reason.trim())) {
        return res.status(400).json({ success: false, message: "A reason is required for cancellation or rejection" });
    }
    const ownership = req.user.role === "customer"
        ? { customer: req.user.id }
        : req.user.role === "provider"
            ? { provider: req.user.id }
            : {};
    const transition = {
        status,
        changedBy: req.user.id,
        reason: typeof reason === "string" ? reason.trim() : undefined
    };
    let updated;
    if (shouldRefundBooking(booking, status)) {
        const session = await mongoose.startSession();
        try {
            await session.withTransaction(async () => {
                await walletModel.findOneAndUpdate(
                    { user: booking.customer },
                    { $inc: { balance: booking.amount }, $setOnInsert: { user: booking.customer } },
                    { returnDocument: "after", upsert: true, setDefaultsOnInsert: true, session }
                );
                await paymentModel.create([{
                    customer: booking.customer,
                    booking: booking.id,
                    idempotencyKey: `refund-${booking.id}`,
                    amount: booking.amount,
                    type: "booking_refund",
                    method: "wallet",
                    transactionId: `refund-${booking.id}`
                }], { session });
                updated = await bookingModel.transitionStatus(
                    { _id: booking.id, status: booking.status, paymentStatus: "paid", ...ownership },
                    { ...transition, set: { paymentStatus: "refunded" } },
                    { returnDocument: "after", runValidators: true, session }
                );
                if (!updated) {
                    throw Object.assign(new Error("Booking status changed; refresh and try again"), { statusCode: 409 });
                }
            });
        } catch (error) {
            if (error.statusCode) {
                return res.status(error.statusCode).json({ success: false, message: error.message });
            }
            throw error;
        } finally {
            await session.endSession();
        }
    } else {
        updated = await bookingModel.transitionStatus(
            { _id: booking.id, status: booking.status, ...ownership },
            transition,
            { returnDocument: "after", runValidators: true }
        );
    }
    if (!updated) {
        return res.status(409).json({ success: false, message: "Booking status changed; refresh and try again" });
    }
    const data = await populateBooking(bookingModel.findById(updated.id)).lean();
    emitToUsers(
        [booking.customer, booking.provider],
        "booking:status",
        buildBookingStatusEvent(data)
    );
    const recipient = req.user.role === "customer" ? booking.provider : booking.customer;
    await createUserNotification({
        recipient,
        booking: booking.id,
        type: "booking_status_changed",
        title: "Booking status updated",
        message: `Booking ${booking.bookingNumber} is now ${statusLabels[status] || status}${reason ? `: ${reason.trim()}` : "."}`
    });
    return res.json({ success: true, data });
}

export async function listAdminBookings(req, res) {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.provider) {
        if (!mongoose.isValidObjectId(req.query.provider)) {
            return res.status(400).json({ success: false, message: "Invalid provider id" });
        }
        filter.provider = req.query.provider;
    }
    if (req.query.from || req.query.to) {
        filter.createdAt = {};
        if (req.query.from) filter.createdAt.$gte = new Date(req.query.from);
        if (req.query.to) filter.createdAt.$lte = new Date(req.query.to);
        if (Object.values(filter.createdAt).some(date => Number.isNaN(date.getTime()))) {
            return res.status(400).json({ success: false, message: "Invalid date filter" });
        }
    }
    const bookings = await populateBooking(bookingModel.find(filter).sort({ createdAt: -1 }).limit(200)).lean();
    return res.json({ success: true, data: bookings });
}
