import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { hasBookingSlotConflict, isSlotAllowedByCalendar } from "../src/controllers/sahulat-availability.controller.js";
import { summarizeRatings } from "../src/controllers/sahulat-reviews.controller.js";
import providerAvailabilityModel from "../src/models/provider-availability.model.js";
import reviewModel from "../src/models/reviews.model.js";

test("summarizeRatings computes average, total, and star distribution accurately", () => {
    const empty = summarizeRatings([]);
    assert.deepEqual(empty, {
        averageRating: 0,
        totalReviews: 0,
        distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
    });

    const summary = summarizeRatings([
        { rating: 5 },
        { rating: 4 },
        { rating: 5 },
        { rating: 2 }
    ]);
    assert.equal(summary.averageRating, 4);
    assert.equal(summary.totalReviews, 4);
    assert.deepEqual(summary.distribution, { 1: 0, 2: 1, 3: 0, 4: 1, 5: 2 });
});

test("reviewModel validates integer ratings between 1 and 5", async () => {
    const base = {
        booking: new mongoose.Types.ObjectId(),
        customer: new mongoose.Types.ObjectId(),
        provider: new mongoose.Types.ObjectId(),
        service: new mongoose.Types.ObjectId(),
        comment: "Great work"
    };

    const valid = new reviewModel({ ...base, rating: 5 });
    await valid.validate();

    const decimal = new reviewModel({ ...base, rating: 4.5 });
    const decimalErr = await decimal.validate().then(() => null, error => error);
    assert.ok(decimalErr.errors.rating);

    const outOfRange = new reviewModel({ ...base, rating: 6 });
    const rangeErr = await outOfRange.validate().then(() => null, error => error);
    assert.ok(rangeErr.errors.rating);
});

test("availability conflict helper detects overlapping bookings within 59 minutes", () => {
    const existing = [new Date("2030-06-18T11:00:00.000Z")];

    assert.equal(hasBookingSlotConflict(existing, new Date("2030-06-18T11:00:00.000Z")), true);
    assert.equal(hasBookingSlotConflict(existing, new Date("2030-06-18T11:30:00.000Z")), true);
    assert.equal(hasBookingSlotConflict(existing, new Date("2030-06-18T12:00:00.000Z")), false);
    assert.equal(hasBookingSlotConflict(existing, new Date("2030-06-18T09:00:00.000Z")), false);
});

test("calendar availability helper enforces configured slots when present", async () => {
    assert.equal(isSlotAllowedByCalendar(null, "11:00"), true);
    assert.equal(isSlotAllowedByCalendar({ slots: ["09:00", "15:00"] }, "09:00"), true);
    assert.equal(isSlotAllowedByCalendar({ slots: ["09:00", "15:00"] }, "11:00"), false);

    const validDoc = new providerAvailabilityModel({
        provider: new mongoose.Types.ObjectId(),
        date: "2030-06-18",
        slots: ["09:00", "13:00"]
    });
    await validDoc.validate();

    const invalidSlotDoc = new providerAvailabilityModel({
        provider: new mongoose.Types.ObjectId(),
        date: "2030-06-18",
        slots: ["9am"]
    });
    const slotError = await invalidSlotDoc.validate().then(() => null, error => error);
    assert.ok(slotError.errors.slots);
});
