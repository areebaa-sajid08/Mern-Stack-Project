import mongoose from "mongoose";
import bookingModel from "../models/bookings.model.js";
import messageModel from "../models/messages.model.js";
import { createUserNotification } from "../services/sahulat-notifications.service.js";
import { emitToUser } from "../sockets/index.js";

const openChatStatuses = new Set(["confirmed", "on_the_way", "in_progress"]);
const readableChatStatuses = new Set([
    ...openChatStatuses,
    "completed",
    "cancelled",
    "rejected"
]);

function getBookingFilter(user, bookingId) {
    const filter = { _id: bookingId };
    if (user.role === "customer") filter.customer = user.id;
    if (user.role === "provider") filter.provider = user.id;
    return filter;
}

function serializeMessage(message) {
    return {
        _id: String(message._id),
        booking: String(message.booking),
        sender: {
            _id: String(message.sender?._id || message.sender),
            name: message.sender?.name || "Sahulat member"
        },
        senderRole: message.senderRole,
        text: message.text,
        readAt: message.readAt,
        createdAt: message.createdAt
    };
}

function parsePositiveInteger(value, fallback) {
    if (value === undefined) return fallback;
    if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : null;
}

async function findChatBooking(user, bookingId) {
    if (!mongoose.isValidObjectId(bookingId)) return null;
    return bookingModel.findOne(getBookingFilter(user, bookingId))
        .select("_id customer provider status bookingNumber")
        .lean();
}

export async function getBookingMessages(req, res) {
    const booking = await findChatBooking(req.user, req.params.id);
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });

    const page = parsePositiveInteger(req.query.page, 1);
    const limit = parsePositiveInteger(req.query.limit, 50);
    if (page === null || limit === null || limit > 100) {
        return res.status(400).json({ success: false, message: "Invalid message pagination" });
    }

    const filter = { booking: booking._id };
    const [messages, total, unreadCount] = await Promise.all([
        messageModel.find(filter)
            .populate("sender", "name")
            .sort({ createdAt: -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),
        messageModel.countDocuments(filter),
        req.user.role === "admin"
            ? 0
            : messageModel.countDocuments({
                booking: booking._id,
                sender: { $ne: req.user.id },
                readAt: null
            })
    ]);

    return res.json({
        success: true,
        data: {
            messages: messages.reverse().map(serializeMessage),
            unreadCount,
            chatOpen: openChatStatuses.has(booking.status),
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        }
    });
}

export async function createBookingMessage(req, res) {
    if (req.user.role === "admin") {
        return res.status(403).json({ success: false, message: "Admins can view booking messages but cannot send them" });
    }

    const booking = await findChatBooking(req.user, req.params.id);
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });
    if (!readableChatStatuses.has(booking.status)) {
        return res.status(409).json({ success: false, message: "Chat is not available for this booking" });
    }
    if (!openChatStatuses.has(booking.status)) {
        return res.status(409).json({ success: false, message: "This booking chat is read-only" });
    }

    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    if (!text || text.length > 500) {
        return res.status(400).json({ success: false, message: "Message must be between 1 and 500 characters" });
    }

    const createdMessage = await messageModel.create({
        booking: booking._id,
        sender: req.user.id,
        senderRole: req.user.role,
        text
    });
    await createdMessage.populate("sender", "name");
    const message = serializeMessage(createdMessage);
    const recipient = req.user.role === "customer" ? booking.provider : booking.customer;

    emitToUser(recipient, "chat:message", message);
    await createUserNotification({
        recipient,
        booking: booking._id,
        type: "chat_message",
        title: "New booking message",
        message: `You have a new message about booking ${booking.bookingNumber}.`
    });

    return res.status(201).json({ success: true, data: message });
}

export async function markBookingMessagesRead(req, res) {
    if (req.user.role === "admin") {
        return res.status(403).json({ success: false, message: "Only booking participants can mark messages as read" });
    }

    const booking = await findChatBooking(req.user, req.params.id);
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });

    const result = await messageModel.updateMany(
        {
            booking: booking._id,
            sender: { $ne: req.user.id },
            readAt: null
        },
        { $set: { readAt: new Date() } }
    );
    return res.json({ success: true, data: { updatedCount: result.modifiedCount } });
}
