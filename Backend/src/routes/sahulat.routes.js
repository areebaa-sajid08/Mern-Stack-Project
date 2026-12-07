import express from "express";
import rateLimit from "express-rate-limit";
import { getCurrentUser, loginUser, logoutUser, registerUser } from "../controllers/auth.controller.js";
import {
    createBooking,
    getBooking,
    getBookingReceipt,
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
import { getDashboardStats, listAdminBookings, listAdminCustomers } from "../controllers/sahulat-admin.controller.js";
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
import {
    deleteMyAvailability,
    getMyAvailability,
    getProviderAvailability,
    upsertMyAvailability
} from "../controllers/sahulat-availability.controller.js";
import {
    createReview,
    listProviderReviews,
    listServiceReviews
} from "../controllers/sahulat-reviews.controller.js";
import { getPublicBookingTracking } from "../controllers/sahulat-tracking.controller.js";
import {
    createBookingMessage,
    getBookingMessages,
    markBookingMessagesRead
} from "../controllers/sahulat-messages.controller.js";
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
export const publicTrackingLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { success: false, message: "Too many tracking requests; try again later" }
});
export const bookingMessageLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    keyGenerator: req => String(req.user.id),
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { success: false, message: "Too many messages; please wait before sending again" }
});

router.post("/auth/register", registerUser);
router.post("/auth/login", loginLimiter, loginUser);
router.post("/auth/logout", logoutUser);
router.get("/auth/me", authenticateToken, getCurrentUser);
router.get("/track/:token", publicTrackingLimiter, getPublicBookingTracking);

router.get("/categories", listCategories);
router.post("/categories", authenticateToken, requireRole("admin"), createCategory);

router.get("/services", listServices);
router.get("/services/:id", getService);
router.get("/services/:id/reviews", listServiceReviews);
router.post("/services", authenticateToken, requireRole("provider"), upload.single("image"), createService);
router.patch("/services/:id", authenticateToken, requireRole("provider"), upload.single("image"), updateService);
router.delete("/services/:id", authenticateToken, requireRole("provider"), deleteService);

router.get("/providers", listProviders);
router.get("/providers/pending", authenticateToken, requireRole("admin"), listPendingProviders);
router.get("/providers/me/availability", authenticateToken, requireRole("provider"), getMyAvailability);
router.put("/providers/me/availability", authenticateToken, requireRole("provider"), upsertMyAvailability);
router.delete("/providers/me/availability/:date", authenticateToken, requireRole("provider"), deleteMyAvailability);
router.get("/providers/:id", getProvider);
router.get("/providers/:id/reviews", listProviderReviews);
router.get("/providers/:id/availability", getProviderAvailability);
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
router.get("/bookings/:id/messages", authenticateToken, requireRole("customer", "provider", "admin"), getBookingMessages);
router.post(
    "/bookings/:id/messages",
    authenticateToken,
    requireRole("customer", "provider", "admin"),
    bookingMessageLimiter,
    createBookingMessage
);
router.patch(
    "/bookings/:id/messages/read",
    authenticateToken,
    requireRole("customer", "provider", "admin"),
    markBookingMessagesRead
);
router.get("/bookings/:id", authenticateToken, requireRole("customer", "provider", "admin"), getBooking);
router.patch("/bookings/:id/status", authenticateToken, requireRole("customer", "provider", "admin"), updateBookingStatus);
router.post("/bookings/:id/review", authenticateToken, requireRole("customer"), createReview);

router.get("/wallet", authenticateToken, requireRole("customer"), getWallet);
router.post("/wallet/topup", authenticateToken, requireRole("customer"), topUpWallet);
router.post("/bookings/:id/pay", authenticateToken, requireRole("customer"), payBooking);
router.get("/notifications", authenticateToken, listSahulatNotifications);
router.patch("/notifications/read-all", authenticateToken, markAllSahulatNotificationsRead);
router.patch("/notifications/:id/read", authenticateToken, markSahulatNotificationRead);

router.get("/admin/stats", authenticateToken, requireRole("admin"), getDashboardStats);
router.get("/admin/customers", authenticateToken, requireRole("admin"), listAdminCustomers);
router.post("/admin/wallets/credit", authenticateToken, requireRole("admin"), creditWallet);

export default router;
