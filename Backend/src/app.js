import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import sahulatRoutes from "./routes/sahulat.routes.js";

const app = express();
const defaultOrigins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://final-hackathon-practice-q631.vercel.app",
    "https://mern-stack-project-jjbf.vercel.app"
];
const allowedOrigins = new Set([
    ...defaultOrigins,
    ...(process.env.CORS_ORIGINS || "")
        .split(",")
        .map(origin => origin.trim())
        .filter(Boolean)
]);

app.use(helmet());
app.use(cors({
    origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
            return callback(null, true);
        }
        const error = new Error("Origin is not allowed by CORS");
        error.statusCode = 403;
        return callback(error);
    },
    credentials: true
}));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.get("/api/health", (_req, res) => res.status(200).json({ status: "ok" }));
app.use("/api/v1", sahulatRoutes);

app.use((_req, res) => res.status(404).json({ message: "Route not found" }));
app.use((error, _req, res, _next) => {
    if (error.name === "MulterError") {
        return res.status(400).json({
            message: error.code === "LIMIT_FILE_SIZE"
                ? "Uploaded file must be 5 MB or smaller"
                : "Invalid file upload"
        });
    }
    if (error.statusCode === 403) {
        return res.status(403).json({ message: error.message });
    }
    if (error.message === "MONGODB_URI or MONGO_URI must be set") {
        return res.status(503).json({ message: "Database is not configured" });
    }
    if (error.name === "MongooseServerSelectionError" || error.name === "MongoNetworkError") {
        console.error("MongoDB is unavailable:", error.message);
        return res.status(503).json({ message: "Database is unavailable" });
    }
    if (error.code === 11000) {
        return res.status(409).json({ message: "A record with those details already exists" });
    }
    if (error.name === "ValidationError" || error.name === "CastError" || error instanceof SyntaxError) {
        return res.status(400).json({ message: error.message });
    }

    console.error(error);
    return res.status(500).json({ message: "Internal server error" });
});

export default app;
