import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import app from "../src/app.js";
import bookingModel from "../src/models/bookings.model.js";
import { publicTrackingLimiter } from "../src/routes/sahulat.routes.js";

const publicToken = "abcdef0123456789abcdef01";

function trackingQuery(booking) {
    return {
        select() { return this; },
        populate() { return this; },
        lean: async () => booking
    };
}

function stubBookingLookup(t, booking) {
    const originalFindOne = bookingModel.findOne;
    bookingModel.findOne = () => trackingQuery(booking);
    t.after(() => {
        bookingModel.findOne = originalFindOne;
    });
}

async function listen(t) {
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise(resolve => server.close(resolve)));
    return `http://127.0.0.1:${server.address().port}/api/v1/track/${publicToken}`;
}

test("public booking tracking works without authentication and returns limited data", async t => {
    const changedAt = new Date("2030-06-18T10:00:00.000Z");
    stubBookingLookup(t, {
        _id: "internal-booking-id",
        publicTrackingToken: publicToken,
        bookingNumber: "SH-2030-0004",
        status: "in_progress",
        service: {
            _id: "internal-service-id",
            title: "Home cleaning",
            location: "DHA, Lahore",
            category: { name: "Home Services" }
        },
        scheduledAt: new Date("2030-06-20T10:00:00.000Z"),
        area: "DHA, Lahore",
        categoryName: "Home Services",
        provider: {
            _id: "internal-provider-id",
            name: "Ayesha Khan",
            email: "private@example.test",
            phone: "03000000000",
            providerProfile: { verificationStatus: "verified" }
        },
        customer: { name: "Private Customer", email: "customer@example.test", phone: "03111111111" },
        address: "123 Private Street, DHA, Lahore",
        amount: 5_000,
        paymentStatus: "paid",
        notes: "Private booking note",
        statusHistory: [
            { from: null, to: "pending", changedBy: "internal-user-id", reason: "private reason", changedAt },
            { from: "pending", to: "in_progress", changedBy: "internal-user-id", reason: "private reason", changedAt }
        ]
    });
    const base = await listen(t);

    const response = await fetch(base);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.success, true);
    assert.deepEqual(Object.keys(body.data).sort(), [
        "area",
        "bookingNumber",
        "categoryName",
        "provider",
        "scheduledAt",
        "serviceTitle",
        "status",
        "timeline"
    ]);
    assert.equal(body.data.status, "In progress");
    assert.equal(body.data.provider.firstName, "Ayesha");
    assert.equal(body.data.provider.verified, true);
    assert.deepEqual(body.data.timeline[1], { status: "In progress", changedAt: changedAt.toISOString() });
    assert.deepEqual(Object.keys(body.data.provider).sort(), ["firstName", "verified"]);
    for (const entry of body.data.timeline) {
        assert.deepEqual(Object.keys(entry).sort(), ["changedAt", "status"]);
    }

    const serialized = JSON.stringify(body);
    for (const forbidden of [
        publicToken,
        "internal-booking-id",
        "internal-service-id",
        "internal-provider-id",
        "Private Customer",
        "private@example.test",
        "03000000000",
        "123 Private Street",
        "5000",
        "paymentStatus",
        "private reason",
        "internal-user-id",
        "Private booking note"
    ]) {
        assert.equal(serialized.includes(forbidden), false, `${forbidden} must not be public`);
    }
});

test("unknown public tracking token returns the generic not-found response", async t => {
    stubBookingLookup(t, null);
    const base = await listen(t);
    const response = await fetch(base);

    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), {
        success: false,
        message: "Tracking link not found"
    });
});

test("public tracking endpoint validates token format", async t => {
    stubBookingLookup(t, null);
    const base = await listen(t);
    const response = await fetch(base.replace(publicToken, "invalid"));

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
        success: false,
        message: "Invalid tracking token"
    });
});

test("public tracking endpoint limits each IP to 60 requests per 15 minutes", async t => {
    const originalFindOne = bookingModel.findOne;
    let lookupCount = 0;
    bookingModel.findOne = () => {
        lookupCount += 1;
        return trackingQuery(null);
    };
    t.after(() => {
        bookingModel.findOne = originalFindOne;
        publicTrackingLimiter.resetKey("127.0.0.1");
        publicTrackingLimiter.resetKey("::ffff:127.0.0.1");
    });
    publicTrackingLimiter.resetKey("127.0.0.1");
    publicTrackingLimiter.resetKey("::ffff:127.0.0.1");
    const base = await listen(t);

    let lastResponse;
    for (let requestNumber = 0; requestNumber < 61; requestNumber += 1) {
        lastResponse = await fetch(base);
        await lastResponse.arrayBuffer();
        if (requestNumber < 60) assert.equal(lastResponse.status, 404);
    }

    assert.equal(lastResponse.status, 429);
    assert.equal(lookupCount, 60);
});
