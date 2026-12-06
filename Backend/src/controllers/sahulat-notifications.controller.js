import mongoose from "mongoose";
import notificationModel from "../models/notifications.model.js";

export async function listSahulatNotifications(req, res) {
    const [notifications, unreadCount] = await Promise.all([
        notificationModel.find({ recipient: req.user.id })
            .populate("booking", "bookingNumber status")
            .sort({ createdAt: -1 })
            .limit(50)
            .lean(),
        notificationModel.countDocuments({
            recipient: req.user.id,
            $or: [{ isRead: false }, { isRead: { $exists: false }, readAt: null }]
        })
    ]);
    return res.json({ success: true, data: { notifications, unreadCount } });
}

export async function markSahulatNotificationRead(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid notification id" });
    }
    const notification = await notificationModel.findOneAndUpdate(
        { _id: req.params.id, recipient: req.user.id },
        { $set: { isRead: true, readAt: new Date() } },
        { returnDocument: "after", runValidators: true }
    );
    if (!notification) return res.status(404).json({ success: false, message: "Notification not found" });
    return res.json({ success: true, data: notification });
}

export async function markAllSahulatNotificationsRead(req, res) {
    const result = await notificationModel.updateMany(
        {
            recipient: req.user.id,
            $or: [{ isRead: false }, { isRead: { $exists: false }, readAt: null }]
        },
        { $set: { isRead: true, readAt: new Date() } }
    );
    return res.json({ success: true, data: { updatedCount: result.modifiedCount } });
}
