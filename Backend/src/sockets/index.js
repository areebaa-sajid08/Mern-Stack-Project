import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import connectDB from "../db/db.js";
import userModel from "../models/users.model.js";

let io;

export function getSocketAuthToken(authToken, cookieHeader) {
    if (authToken) return authToken;
    const cookie = cookieHeader?.split(";").map(value => value.trim()).find(value => value.startsWith("token="));
    return cookie?.slice("token=".length) || null;
}

export function initializeSockets(httpServer) {
    const origins = new Set([
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://final-hackathon-practice-q631.vercel.app",
        "https://mern-stack-project-jjbf.vercel.app",
        ...(process.env.CORS_ORIGINS || "").split(",").map(origin => origin.trim()).filter(Boolean)
    ]);
    io = new Server(httpServer, {
        cors: {
            origin(origin, callback) {
                if (!origin || origins.has(origin)) return callback(null, true);
                return callback(new Error("Origin is not allowed by CORS"));
            },
            credentials: true
        }
    });

    io.use(async (socket, next) => {
        let payload;
        try {
            const token = getSocketAuthToken(socket.handshake.auth?.token, socket.handshake.headers.cookie);
            if (!token) return next(new Error("Authentication required"));
            payload = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
                return next(new Error("Invalid or expired token"));
            }
            return next(error);
        }
        try {
            await connectDB();
            const user = await userModel.findById(payload.id).select("_id isActive");
            if (!user?.isActive) return next(new Error("Account is unavailable"));
            socket.data.userId = user.id;
            return next();
        } catch (error) {
            return next(error);
        }
    });

    io.on("connection", socket => {
        socket.join(`user:${socket.data.userId}`);
    });
    return io;
}

export function getSocketServer() {
    return io;
}

export function emitToUser(userId, event, payload) {
    if (!io || !userId) return;
    io.to(`user:${userId}`).emit(event, payload);
}

export function emitToUsers(userIds, event, payload) {
    for (const userId of new Set(userIds.filter(Boolean).map(String))) {
        emitToUser(userId, event, payload);
    }
}
