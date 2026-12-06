import express from "express";
import rateLimit from "express-rate-limit";
import { getCurrentUser, loginUser, logoutUser, registerUser } from "../controllers/auth.controller.js";
import {
    createBooking,
    getBooking,
    getBookingReceipt,
    listAdminBookings,
    listBookings,
    updateBookingStatus
} from "../controllers/sahulat-bookings.controller.js";
import {
    createCategory,
    createService,
    deleteService,
    getService,
    listCategories,
    listServices,
    updateService
} from "../controllers/sahulat-catalog.controller.js";
import { getDashboardStats } from "../controllers/sahulat-admin.controller.js";
import {
    getWallet,
    payBooking,
    creditWallet,
    topUpWallet
} from "../controllers/sahulat-payments.controller.js";
import {
    getProvider,
    listPendingProviders,
    listProviders,
    reviewProvider,
    updateProviderProfile,
    uploadVerificationDocuments
} from "../controllers/sahulat-providers.controller.js";
import {
    listSahulatNotifications,
    markAllSahulatNotificationsRead,
    markSahulatNotificationRead
} from "../controllers/sahulat-notifications.controller.js";
import { authenticateToken, requireRole } from "../middlewares/auth.middleware.js";
import upload from "../middlewares/upload.middleware.js";

const router = express.Router();
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { success: false, message: "Too many authentication attempts; try again later" }
});

router.post("/auth/register", registerUser);
router.post("/auth/login", loginLimiter, loginUser);
router.post("/auth/logout", logoutUser);
router.get("/auth/me", authenticateToken, getCurrentUser);

router.get("/categories", listCategories);
router.post("/categories", authenticateToken, requireRole("admin"), createCategory);

router.get("/services", listServices);
router.get("/services/:id", getService);
router.post("/services", authenticateToken, requireRole("provider"), createService);
router.patch("/services/:id", authenticateToken, requireRole("provider"), updateService);
router.delete("/services/:id", authenticateToken, requireRole("provider"), deleteService);

router.get("/providers", listProviders);
router.get("/providers/pending", authenticateToken, requireRole("admin"), listPendingProviders);
router.get("/providers/:id", getProvider);
router.patch("/providers/me", authenticateToken, requireRole("provider"), updateProviderProfile);
router.post(
    "/providers/me/verification-documents",
    authenticateToken,
    requireRole("provider"),
    upload.array("documents", 5),
    uploadVerificationDocuments
);
router.patch("/providers/:id/verify", authenticateToken, requireRole("admin"), reviewProvider);

router.route("/bookings")
    .get(authenticateToken, requireRole("customer", "provider", "admin"), listBookings)
    .post(authenticateToken, requireRole("customer"), createBooking);
router.get("/bookings/admin/all", authenticateToken, requireRole("admin"), listAdminBookings);
router.get("/bookings/:id/receipt", authenticateToken, requireRole("customer", "provider", "admin"), getBookingReceipt);
router.get("/bookings/:id", authenticateToken, requireRole("customer", "provider", "admin"), getBooking);
router.patch("/bookings/:id/status", authenticateToken, requireRole("customer", "provider", "admin"), updateBookingStatus);

router.get("/wallet", authenticateToken, requireRole("customer"), getWallet);
router.post("/wallet/topup", authenticateToken, requireRole("customer"), topUpWallet);
router.post("/bookings/:id/pay", authenticateToken, requireRole("customer"), payBooking);
router.get("/notifications", authenticateToken, listSahulatNotifications);
router.patch("/notifications/read-all", authenticateToken, markAllSahulatNotificationsRead);
router.patch("/notifications/:id/read", authenticateToken, markSahulatNotificationRead);

router.get("/admin/stats", authenticateToken, requireRole("admin"), getDashboardStats);
router.post("/admin/wallets/credit", authenticateToken, requireRole("admin"), creditWallet);

export default router;
