import notificationModel from "../models/notifications.model.js";
import { getSocketServer } from "../sockets/index.js";

export async function createUserNotification({ recipient, booking, type, title, message }) {
    const notification = await notificationModel.create({
        recipient,
        booking,
        type,
        title,
        message
    });
    getSocketServer()?.to(`user:${recipient}`).emit("notification:new", notification);
    return notification;
}
