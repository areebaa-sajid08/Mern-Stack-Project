import mongoose from "mongoose";
import bookingModel from "../models/bookings.model.js";
import providerAvailabilityModel from "../models/provider-availability.model.js";

export const STANDARD_SLOTS = ["09:00", "11:00", "13:00", "15:00", "17:00", "19:00"];
const ACTIVE_BOOKING_STATUSES = ["pending", "confirmed", "on_the_way", "in_progress"];
const SLOT_CONFLICT_WINDOW_MS = 59 * 60 * 1000;

export function hasBookingSlotConflict(existingTimestamps, requestedDate) {
    const requestedTime = requestedDate.getTime();
    return existingTimestamps.some(timestamp => Math.abs(new Date(timestamp).getTime() - requestedTime) <= SLOT_CONFLICT_WINDOW_MS);
}

export function isSlotAllowedByCalendar(availabilityDoc, slotTime) {
    if (!availabilityDoc) return true;
    return Array.isArray(availabilityDoc.slots) && availabilityDoc.slots.includes(slotTime);
}

export async function getProviderAvailability(req, res) {
    const providerId = req.params.id;
    if (!mongoose.isValidObjectId(providerId)) {
        return res.status(400).json({ success: false, message: "Invalid provider id" });
    }

    const today = new Date().toISOString().slice(0, 10);
    const filter = { provider: providerId, date: { $gte: today } };
    if (typeof req.query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)) {
        filter.date = req.query.date;
    }

    const [availability, activeBookings] = await Promise.all([
        providerAvailabilityModel.find(filter).sort({ date: 1 }).limit(30).lean(),
        bookingModel.find({
            provider: providerId,
            status: { $in: ACTIVE_BOOKING_STATUSES },
            scheduledAt: { $gte: new Date(Date.now() - SLOT_CONFLICT_WINDOW_MS) }
        })
            .select("scheduledAt status")
            .sort({ scheduledAt: 1 })
            .lean()
    ]);

    return res.json({
        success: true,
        data: {
            standardSlots: STANDARD_SLOTS,
            availability,
            bookedSlots: activeBookings.map(booking => booking.scheduledAt)
        }
    });
}

export async function getMyAvailability(req, res) {
    const today = new Date().toISOString().slice(0, 10);
    const [availability, activeBookings] = await Promise.all([
        providerAvailabilityModel.find({ provider: req.user.id, date: { $gte: today } })
            .sort({ date: 1 })
            .limit(30)
            .lean(),
        bookingModel.find({
            provider: req.user.id,
            status: { $in: ACTIVE_BOOKING_STATUSES },
            scheduledAt: { $gte: new Date(Date.now() - SLOT_CONFLICT_WINDOW_MS) }
        })
            .select("bookingNumber scheduledAt status")
            .sort({ scheduledAt: 1 })
            .lean()
    ]);
    return res.json({
        success: true,
        data: {
            standardSlots: STANDARD_SLOTS,
            availability,
            bookedSlots: activeBookings
        }
    });
}

export async function upsertMyAvailability(req, res) {
    const { date, slots } = req.body || {};
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({ success: false, message: "Date must be formatted as YYYY-MM-DD" });
    }
    const today = new Date().toISOString().slice(0, 10);
    if (date < today) {
        return res.status(400).json({ success: false, message: "Cannot set availability for a past date" });
    }
    if (!Array.isArray(slots)) {
        return res.status(400).json({ success: false, message: "slots must be an array of HH:mm strings" });
    }
    const uniqueSlots = [...new Set(slots.map(slot => String(slot).trim()))].sort();
    if (uniqueSlots.some(slot => !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot))) {
        return res.status(400).json({ success: false, message: "Every slot must be a valid 24-hour HH:mm time" });
    }

    const updated = await providerAvailabilityModel.findOneAndUpdate(
        { provider: req.user.id, date },
        { $set: { slots: uniqueSlots } },
        { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();

    return res.json({ success: true, data: updated });
}

export async function deleteMyAvailability(req, res) {
    const { date } = req.params;
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({ success: false, message: "Date must be formatted as YYYY-MM-DD" });
    }
    await providerAvailabilityModel.deleteOne({ provider: req.user.id, date });
    return res.json({ success: true, message: "Availability schedule cleared for date" });
}
