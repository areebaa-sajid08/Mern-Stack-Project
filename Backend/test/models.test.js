import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import app from "../src/app.js";
import { getLoginStatus } from "../src/controllers/auth.controller.js";
import { parseAdminBookingFilters } from "../src/controllers/sahulat-admin.controller.js";
import {
    bookingTransitions,
    buildBookingStatusEvent,
    buildNewBookingEvent,
    buildBookingReceiptData,
    canCompleteBookingOnScheduledDate,
    canTransitionBooking,
    getBookingReceiptFilter,
    shouldRefundBooking,
    updateBookingStatus
} from "../src/controllers/sahulat-bookings.controller.js";
import { canPayBooking } from "../src/controllers/sahulat-payments.controller.js";
import notificationModel from "../src/models/notifications.model.js";
import bookingModel from "../src/models/bookings.model.js";
import paymentModel from "../src/models/payments.model.js";
import userModel from "../src/models/users.model.js";
import { getSocketAuthToken } from "../src/sockets/index.js";

test("login distinguishes inactive accounts from invalid credentials", async () => {
    const password = "correct-password";
    const user = {
        password: await bcrypt.hash(password, 4),
        isActive: false
    };

    assert.equal(await getLoginStatus(user, password), "deactivated");
    assert.equal(await getLoginStatus({ ...user, isActive: true }, password), "active");
    assert.equal(await getLoginStatus(user, "wrong-password"), "invalid");
    assert.equal(await getLoginStatus(null, password), "invalid");
});

test("API exposes Sahulat routes and removes the legacy clinic API", async t => {
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise(resolve => server.close(resolve)));
    const base = `http://127.0.0.1:${server.address().port}`;

    const healthResponse = await fetch(`${base}/api/health`);
    assert.equal(healthResponse.status, 200);
    assert.equal(healthResponse.headers.get("x-content-type-options"), "nosniff");
    assert.equal((await fetch(`${base}/api/appointments/my`)).status, 404);
    assert.equal((await fetch(`${base}/api/doctors`)).status, 404);
    assert.equal((await fetch(`${base}/api/auth/login`, { method: "POST" })).status, 404);
    assert.equal((await fetch(`${base}/api/notifications`)).status, 404);
    assert.equal((await fetch(`${base}/api/notifications/read-all`, { method: "PATCH" })).status, 404);
    assert.equal((await fetch(`${base}/api/admin/stats`)).status, 404);
    assert.equal((await fetch(`${base}/api/v1/admin/stats`)).status, 401);
    assert.equal((await fetch(`${base}/api/v1/bookings/507f1f77bcf86cd799439011/receipt`)).status, 401);
    const bookingMessagesPath = `${base}/api/v1/bookings/507f1f77bcf86cd799439011/messages`;
    assert.equal((await fetch(bookingMessagesPath)).status, 401);
    assert.equal((await fetch(bookingMessagesPath, { method: "POST" })).status, 401);
    assert.equal((await fetch(`${bookingMessagesPath}/read`, { method: "PATCH" })).status, 401);
    const bookingPaymentPath = `${base}/api/v1/bookings/507f1f77bcf86cd799439011/pay`;
    assert.equal((await fetch(bookingPaymentPath, { method: "POST" })).status, 401);
    assert.equal((await fetch(`${base}/api/v1/wallet/topup`, { method: "POST" })).status, 401);
    assert.equal((await fetch(`${base}/api/v1/payments/booking`, { method: "POST" })).status, 404);
    const providerVerificationPath = `${base}/api/v1/providers/507f1f77bcf86cd799439011/verify`;
    assert.equal((await fetch(providerVerificationPath, { method: "PATCH" })).status, 401);
    assert.equal((await fetch(`${base}/api/v1/providers/507f1f77bcf86cd799439011/verification`, { method: "PATCH" })).status, 404);

    const invalidAdminInvite = await fetch(`${base}/api/v1/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            name: "Platform Admin",
            email: "admin@example.com",
            password: "password123",
            role: "admin",
            inviteCode: "incorrect"
        })
    });
    assert.equal(invalidAdminInvite.status, 403);

    const blockedOrigin = await fetch(`${base}/api/health`, {
        headers: { origin: "https://untrusted.example" }
    });
    assert.equal(blockedOrigin.status, 403);

    const hostedOrigin = await fetch(`${base}/api/health`, {
        headers: { origin: "https://final-hackathon-practice-q631.vercel.app" }
    });
    assert.equal(hostedOrigin.status, 200);
    assert.equal(hostedOrigin.headers.get("access-control-allow-origin"), "https://final-hackathon-practice-q631.vercel.app");

    const currentVercelOrigin = await fetch(`${base}/api/health`, {
        headers: { origin: "https://mern-stack-project-jjbf.vercel.app" }
    });
    assert.equal(currentVercelOrigin.status, 200);
    assert.equal(currentVercelOrigin.headers.get("access-control-allow-origin"), "https://mern-stack-project-jjbf.vercel.app");
});

test("booking receipts include payment and refund data", () => {
    const booking = {
        bookingNumber: "SH-2030-0003",
        publicTrackingToken: "abcdef0123456789abcdef01",
        service: { title: "Home cleaning", category: { name: "Cleaning" } },
        provider: { name: "Provider One" },
        customer: { name: "Customer One" },
        scheduledAt: new Date("2030-06-18T10:00:00.000Z"),
        address: "123 Main Street",
        paymentStatus: "refunded"
    };
    const payment = {
        transactionId: "payment-transaction",
        amount: 125,
        method: "wallet",
        createdAt: new Date("2030-06-17T10:00:00.000Z")
    };
    const refund = {
        transactionId: "refund-transaction",
        amount: 125,
        createdAt: new Date("2030-06-19T10:00:00.000Z")
    };
    assert.deepEqual(buildBookingReceiptData(booking, payment, refund), {
        receiptNumber: "payment-transaction",
        bookingNumber: "SH-2030-0003",
        publicTrackingToken: "abcdef0123456789abcdef01",
        serviceTitle: "Home cleaning",
        category: "Cleaning",
        providerName: "Provider One",
        customerName: "Customer One",
        scheduledAt: booking.scheduledAt,
        address: "123 Main Street",
        amount: 125,
        paymentMethod: "wallet",
        paidAt: payment.createdAt,
        paymentStatus: "refunded",
        refund: {
            transactionId: "refund-transaction",
            amount: 125,
            refundedAt: refund.createdAt
        }
    });
    const paidReceipt = buildBookingReceiptData({ ...booking, paymentStatus: "paid" }, payment);
    assert.equal(paidReceipt.paymentStatus, "paid");
    assert.equal(Object.hasOwn(paidReceipt, "refund"), false);
    assert.deepEqual(
        getBookingReceiptFilter({ role: "customer", id: "customer-id" }, "booking-id"),
        { _id: "booking-id", customer: "customer-id" }
    );
    assert.deepEqual(
        getBookingReceiptFilter({ role: "provider", id: "provider-id" }, "booking-id"),
        { _id: "booking-id", provider: "provider-id" }
    );
    assert.deepEqual(
        getBookingReceiptFilter({ role: "admin", id: "admin-id" }, "booking-id"),
        { _id: "booking-id" }
    );
});

test("booking socket events expose concise live update payloads", () => {
    const changedAt = new Date("2030-06-18T10:00:00.000Z");
    const booking = {
        _id: "booking-id",
        bookingNumber: "SH-2030-0004",
        service: { title: "Home cleaning" },
        customer: { name: "Customer One" },
        scheduledAt: changedAt,
        address: "123 Main Street",
        amount: 125,
        status: "confirmed",
        paymentStatus: "unpaid",
        statusHistory: [{ to: "confirmed", changedAt }]
    };
    assert.deepEqual(buildNewBookingEvent(booking), {
        bookingId: "booking-id",
        bookingNumber: "SH-2030-0004",
        serviceTitle: "Home cleaning",
        customerName: "Customer One",
        scheduledAt: changedAt,
        address: "123 Main Street",
        amount: 125,
        status: "confirmed",
        paymentStatus: "unpaid"
    });
    assert.deepEqual(buildBookingStatusEvent(booking), {
        bookingId: "booking-id",
        bookingNumber: "SH-2030-0004",
        status: "confirmed",
        paymentStatus: "unpaid",
        changedAt
    });
});

test("socket auth supports the bearer token and authenticated session cookie", () => {
    assert.equal(getSocketAuthToken("bearer-token", "token=cookie-token"), "bearer-token");
    assert.equal(getSocketAuthToken(undefined, "theme=light; token=cookie-token"), "cookie-token");
    assert.equal(getSocketAuthToken(undefined, "theme=light"), null);
});

test("admin booking filters validate and build a bounded query", () => {
    const providerId = new mongoose.Types.ObjectId();
    const parsed = parseAdminBookingFilters({
        status: "completed",
        provider: providerId.toString(),
        category: "Home-Cleaning",
        area: "Lahore DHA",
        q: "SH-2030-1",
        from: "2030-06-01",
        to: "2030-06-30",
        page: "2",
        limit: "25"
    });
    assert.equal(parsed.error, undefined);
    assert.equal(parsed.filter.status, "completed");
    assert.equal(parsed.filter.provider.toString(), providerId.toString());
    assert.equal(parsed.filter.categorySlug, "home-cleaning");
    assert.equal(parsed.filter.area.test("lahore dha"), true);
    assert.equal(parsed.search.test("sh-2030-1"), true);
    assert.equal(parsed.filter.createdAt.$gte.toISOString(), "2030-06-01T00:00:00.000Z");
    assert.equal(parsed.filter.createdAt.$lte.toISOString(), "2030-06-30T23:59:59.999Z");
    assert.equal(parsed.page, 2);
    assert.equal(parsed.limit, 25);

    assert.match(parseAdminBookingFilters({ status: "unknown" }).error, /status/);
    assert.match(parseAdminBookingFilters({ page: "0" }).error, /page/);
    assert.match(parseAdminBookingFilters({ limit: "101" }).error, /limit/);
    assert.match(parseAdminBookingFilters({ from: "2030-06-20", to: "2030-06-01" }).error, /from/);
    assert.match(parseAdminBookingFilters({ q: ["first", "second"] }).error, /single string/);
    assert.match(parseAdminBookingFilters({ unused: "value" }).error, /Unsupported/);
});

test("Sahulat user roles and provider verification profile validate", async () => {
    const customer = new userModel({
        name: "Customer One",
        email: "customer@example.com",
        password: "hashed-password",
        role: "customer"
    });
    await customer.validate();

    const provider = new userModel({
        name: "Provider One",
        email: "provider@example.com",
        password: "hashed-password",
        role: "provider",
        providerProfile: {
            verificationStatus: "pending",
            verificationDocuments: ["https://ik.imagekit.io/example/document.pdf"]
        }
    });
    await provider.validate();
    assert.equal(provider.providerProfile.verificationStatus, "pending");
    provider.providerProfile.verificationStatus = "approved";
    const error = await provider.validate().then(() => null, validationError => validationError);
    assert.ok(error.errors["providerProfile.verificationStatus"]);
});

test("Sahulat booking history and wallet ledger entries validate", async () => {
    const customer = new mongoose.Types.ObjectId();
    const provider = new mongoose.Types.ObjectId();
    const service = new mongoose.Types.ObjectId();
    const booking = new bookingModel({
        bookingNumber: "SH-2030-0001",
        customer,
        provider,
        service,
        scheduledAt: new Date("2030-06-18T10:00:00.000Z"),
        address: "123 Main Street",
        categorySlug: "home-cleaning",
        categoryName: "Home Cleaning",
        area: "Lahore",
        amount: 125,
        status: "confirmed"
    });
    await booking.validate();
    assert.deepEqual(
        booking.statusHistory.map(({ from, to, changedBy }) => ({ from, to, changedBy })),
        [{ from: null, to: "confirmed", changedBy: customer }]
    );
    assert.ok(booking.statusHistory[0].changedAt instanceof Date);
    assert.match(booking.publicTrackingToken, /^[a-f0-9]{24}$/);
    assert.equal(bookingModel.schema.path("publicTrackingToken").options.unique, true);
    assert.equal(bookingModel.schema.path("publicTrackingToken").options.sparse, true);
    assert.equal(bookingModel.schema.path("publicTrackingToken").options.select, false);
    assert.equal(booking.categorySlug, "home-cleaning");
    assert.equal(booking.categoryName, "Home Cleaning");
    assert.equal(booking.area, "Lahore");
    booking.status = "on_the_way";
    await booking.validate();

    const walletCredit = new paymentModel({
        customer,
        idempotencyKey: "admin-credit-0001",
        amount: 500,
        type: "wallet_credit",
        method: "admin",
        transactionId: "transaction-0001",
        creditedBy: new mongoose.Types.ObjectId()
    });

    test("booking lifecycle passes through on-the-way before work starts", () => {
        assert.deepEqual(bookingTransitions.provider.confirmed, ["on_the_way"]);
        assert.deepEqual(bookingTransitions.provider.on_the_way, ["in_progress"]);
        assert.deepEqual(bookingTransitions.provider.in_progress, ["completed"]);
        assert.equal(bookingTransitions.customer.on_the_way, undefined);
    });
    await walletCredit.validate();

    const walletTopUp = new paymentModel({
        customer,
        idempotencyKey: "wallet-topup-0001",
        amount: 1_000,
        type: "wallet_topup",
        method: "wallet",
        status: "paid",
        transactionId: "transaction-topup-0001"
    });
    await walletTopUp.validate();
});

test("booking status and history are protected by Mongoose hooks", async () => {
    const id = new mongoose.Types.ObjectId();
    const customer = new mongoose.Types.ObjectId();
    const originalFindOneAndUpdate = bookingModel.collection.findOneAndUpdate;
    let capturedUpdate;
    bookingModel.collection.findOneAndUpdate = async (_filter, update) => {
        capturedUpdate = update;
        return null;
    };
    try {
        await bookingModel.transitionStatus(
            { _id: id, status: "pending" },
            { status: "confirmed", changedBy: customer },
            { returnDocument: "after", runValidators: true }
        );
    } finally {
        bookingModel.collection.findOneAndUpdate = originalFindOneAndUpdate;
    }
    assert.equal(capturedUpdate.$push.statusHistory.from, "pending");
    assert.equal(capturedUpdate.$push.statusHistory.to, "confirmed");
    assert.equal(capturedUpdate.$push.statusHistory.changedBy.toString(), customer.toString());
    assert.ok(capturedUpdate.$push.statusHistory.changedAt instanceof Date);

    await assert.rejects(
        bookingModel.updateOne({ _id: id }, { $set: { status: "cancelled" } }).exec(),
        /Booking status and history must be updated through the status transition method/
    );
    await assert.rejects(
        bookingModel.findOneAndUpdate({ _id: id }, { $set: { status: "cancelled" } }).exec(),
        /Booking status must be changed through the status transition method/
    );
    await assert.rejects(
        bookingModel.updateOne({ _id: id }, { $push: { statusHistory: { to: "cancelled" } } }).exec(),
        /Booking status and history must be updated through the status transition method/
    );
    await assert.rejects(
        bookingModel.updateOne({ _id: id }, { $pull: { statusHistory: { to: "pending" } } }).exec(),
        /Booking status and history must be updated through the status transition method/
    );

    const makeExistingBooking = () => bookingModel.hydrate({
        _id: id,
        bookingNumber: "SH-2030-0002",
        customer,
        provider: new mongoose.Types.ObjectId(),
        service: new mongoose.Types.ObjectId(),
        scheduledAt: new Date("2030-06-18T10:00:00.000Z"),
        address: "123 Main Street",
        amount: 125,
        status: "pending",
        statusHistory: [{ from: null, to: "pending", changedBy: customer }]
    });
    const editedBooking = makeExistingBooking();
    editedBooking.statusHistory[0].to = "completed";
    const editError = await editedBooking.validate().then(() => null, validationError => validationError);
    assert.ok(editError.errors.statusHistory);

    const deletedBooking = makeExistingBooking();
    deletedBooking.statusHistory.splice(0, 1);
    const deleteError = await deletedBooking.validate().then(() => null, validationError => validationError);
    assert.ok(deleteError.errors.statusHistory);
});

test("booking transitions enforce lifecycle, role, owner, payment and refund rules", () => {
    const customerId = new mongoose.Types.ObjectId();
    const providerId = new mongoose.Types.ObjectId();
    const booking = {
        customer: customerId,
        provider: providerId,
        status: "confirmed",
        paymentStatus: "unpaid"
    };
    const provider = { id: providerId, role: "provider" };
    const customer = { id: customerId, role: "customer" };

    assert.deepEqual(bookingTransitions.provider.confirmed, ["on_the_way"]);
    assert.deepEqual(bookingTransitions.provider.on_the_way, ["in_progress"]);
    assert.deepEqual(bookingTransitions.provider.in_progress, ["completed"]);
    assert.ok(bookingTransitions.admin.on_the_way.includes("cancelled"));
    assert.deepEqual(bookingTransitions.customer, { pending: ["cancelled"], confirmed: ["cancelled"] });
    assert.equal(canTransitionBooking(provider, booking, "on_the_way"), true);
    assert.equal(canTransitionBooking(provider, booking, "in_progress"), false);
    assert.equal(canTransitionBooking({ ...customer, role: "unknown" }, booking, "on_the_way"), false);
    assert.equal(canTransitionBooking({ ...customer, id: new mongoose.Types.ObjectId() }, booking, "cancelled"), false);

    booking.status = "on_the_way";
    assert.equal(canTransitionBooking(customer, booking, "cancelled"), false);
    assert.equal(canTransitionBooking({ role: "admin" }, booking, "cancelled"), true);
    assert.equal(canPayBooking(booking), true);
    assert.equal(canPayBooking({ ...booking, status: "completed" }), true);
    assert.equal(canPayBooking({ ...booking, status: "cancelled" }), false);
    assert.equal(shouldRefundBooking({ ...booking, paymentStatus: "paid" }, "cancelled"), true);
});

test("providers can complete a booking only on its scheduled Pakistan calendar date", async () => {
    const scheduledAt = new Date("2030-07-12T10:00:00+05:00");
    const booking = {
        provider: new mongoose.Types.ObjectId(),
        status: "in_progress",
        scheduledAt
    };

    assert.equal(canCompleteBookingOnScheduledDate(booking, new Date("2030-07-12T01:00:00.000Z")), true);
    assert.equal(canCompleteBookingOnScheduledDate(booking, new Date("2030-07-12T19:00:00.000Z")), false);
    assert.equal(canCompleteBookingOnScheduledDate({ scheduledAt: "invalid" }, new Date()), false);

    const originalFindById = bookingModel.findById;
    bookingModel.findById = async () => booking;
    const response = {
        statusCode: 200,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };
    try {
        await updateBookingStatus({
            params: { id: new mongoose.Types.ObjectId().toString() },
            user: { id: booking.provider, role: "provider" },
            body: { status: "completed" }
        }, response);
    } finally {
        bookingModel.findById = originalFindById;
    }

    assert.equal(response.statusCode, 400);
    assert.equal(response.body.message, "A booking can only be marked complete on its scheduled date");
    assert.equal(booking.status, "in_progress");
});

test("user model rejects legacy clinic roles", async () => {
    const user = new userModel({
        name: "Former Doctor",
        email: "doctor@example.com",
        password: "hashed-password",
        role: "doctor"
    });
    const error = await user.validate().then(() => null, validationError => validationError);
    assert.ok(error.errors.role);
});

test("notification model validates Sahulat booking event types", async () => {
    const notification = new notificationModel({
        recipient: new mongoose.Types.ObjectId(),
        booking: new mongoose.Types.ObjectId(),
        type: "booking_created",
        title: "New booking request",
        message: "A customer requested a booking."
    });
    await notification.validate();
    assert.equal(notification.readAt, null);

    notification.type = "wallet_topup";
    await notification.validate();

    notification.type = "chat_message";
    await notification.validate();

    notification.type = "appointment_requested";
    const error = await notification.validate().then(() => null, validationError => validationError);
    assert.ok(error.errors.type);
});
