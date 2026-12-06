import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { topUpWallet } from "../src/controllers/sahulat-payments.controller.js";
import { requireRole } from "../src/middlewares/auth.middleware.js";
import notificationModel from "../src/models/notifications.model.js";
import paymentModel from "../src/models/payments.model.js";
import walletModel from "../src/models/wallets.model.js";

function makeRequest(amount, idempotencyKey = "topup-attempt-01") {
    return {
        body: { amount },
        user: { id: "customer-1", role: "customer" },
        get(name) {
            return name === "Idempotency-Key" ? idempotencyKey : undefined;
        }
    };
}

function makeResponse() {
    return {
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
}

function mockTopUpDependencies(t) {
    const state = {
        balance: 0,
        walletUpdates: 0,
        payments: new Map(),
        notifications: []
    };
    const originals = {
        paymentFindOne: paymentModel.findOne,
        paymentCreate: paymentModel.create,
        walletFindOne: walletModel.findOne,
        walletFindOneAndUpdate: walletModel.findOneAndUpdate,
        notificationCreate: notificationModel.create,
        startSession: mongoose.startSession
    };
    paymentModel.findOne = async ({ customer, idempotencyKey }) => (
        state.payments.get(`${customer}:${idempotencyKey}`) || null
    );
    paymentModel.create = async ([document]) => {
        const payment = {
            ...document,
            _id: `payment-${state.payments.size + 1}`,
            createdAt: new Date("2030-01-01T00:00:00.000Z")
        };
        state.payments.set(`${document.customer}:${document.idempotencyKey}`, payment);
        return [payment];
    };
    walletModel.findOneAndUpdate = async (filter, update) => {
        state.walletUpdates += 1;
        state.balance += update.$inc.balance;
        return { user: filter.user, balance: state.balance, updatedAt: new Date("2030-01-01T00:00:00.000Z") };
    };
    walletModel.findOne = () => ({
        select() {
            return this;
        },
        lean: async () => ({ balance: state.balance, updatedAt: new Date("2030-01-01T00:00:00.000Z") })
    });
    notificationModel.create = async document => {
        state.notifications.push(document);
        return document;
    };
    mongoose.startSession = async () => ({
        withTransaction: callback => callback(),
        endSession: async () => {}
    });

    t.after(() => {
        paymentModel.findOne = originals.paymentFindOne;
        paymentModel.create = originals.paymentCreate;
        walletModel.findOne = originals.walletFindOne;
        walletModel.findOneAndUpdate = originals.walletFindOneAndUpdate;
        notificationModel.create = originals.notificationCreate;
        mongoose.startSession = originals.startSession;
    });
    return state;
}

test("wallet top-up accepts an allowed amount and records the simulated payment", async t => {
    const state = mockTopUpDependencies(t);
    const response = makeResponse();

    await topUpWallet(makeRequest(1_000), response);

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.data.wallet.balance, 1_000);
    assert.equal(response.body.data.payment.type, "wallet_topup");
    assert.equal(response.body.data.payment.status, "paid");
    assert.equal(response.body.data.payment.method, "simulated");
    assert.equal(state.notifications[0].message, "PKR 1,000 added to your wallet");
});

test("wallet top-up rejects invalid amounts and a missing idempotency header", async () => {
    for (const amount of [99, 50_001, "500", Number.NaN, Number.POSITIVE_INFINITY]) {
        const response = makeResponse();
        await topUpWallet(makeRequest(amount), response);
        assert.equal(response.statusCode, 400);
    }

    const missingHeader = makeResponse();
    const bodyKeyOnlyRequest = makeRequest(500, null);
    bodyKeyOnlyRequest.body.idempotencyKey = "body-only-key";
    await topUpWallet(bodyKeyOnlyRequest, missingHeader);
    assert.equal(missingHeader.statusCode, 400);
});

test("wallet top-up customer role guard rejects providers", () => {
    const response = makeResponse();
    let nextCalled = false;
    requireRole("customer")(
        { user: { id: "provider-1", role: "provider" } },
        response,
        () => { nextCalled = true; }
    );

    assert.equal(response.statusCode, 403);
    assert.equal(nextCalled, false);
});

test("reusing a wallet top-up idempotency key credits the wallet only once", async t => {
    const state = mockTopUpDependencies(t);
    const firstResponse = makeResponse();
    const retryResponse = makeResponse();

    await topUpWallet(makeRequest(2_000), firstResponse);
    await topUpWallet(makeRequest(2_000), retryResponse);

    assert.equal(firstResponse.statusCode, 201);
    assert.equal(retryResponse.statusCode, 200);
    assert.equal(retryResponse.body.idempotentReplay, true);
    assert.equal(state.balance, 2_000);
    assert.equal(state.walletUpdates, 1);
    assert.equal(state.payments.size, 1);
    assert.equal(state.notifications.length, 1);

    const reusedWithDifferentAmount = makeResponse();
    await topUpWallet(makeRequest(3_000), reusedWithDifferentAmount);
    assert.equal(reusedWithDifferentAmount.statusCode, 409);
    assert.equal(state.balance, 2_000);
    assert.equal(state.walletUpdates, 1);
});
