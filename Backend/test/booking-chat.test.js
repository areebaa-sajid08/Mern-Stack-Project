import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import test from "node:test";
import mongoose from "mongoose";
import {
    createBookingMessage,
    getBookingMessages,
    markBookingMessagesRead
} from "../src/controllers/sahulat-messages.controller.js";
import bookingModel from "../src/models/bookings.model.js";
import messageModel from "../src/models/messages.model.js";
import notificationModel from "../src/models/notifications.model.js";
import { bookingMessageLimiter } from "../src/routes/sahulat.routes.js";

const bookingId = "507f1f77bcf86cd799439011";

function makeRequest({ role = "customer", userId = "507f1f77bcf86cd799439012", text = "Hello" } = {}) {
    return {
        params: { id: bookingId },
        query: {},
        body: { text },
        user: { id: userId, role }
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

function stubBookingLookup(t, booking, inspectFilter = () => {}) {
    const originalFindOne = bookingModel.findOne;
    bookingModel.findOne = filter => {
        inspectFilter(filter);
        return {
            select() { return this; },
            lean: async () => booking
        };
    };
    t.after(() => {
        bookingModel.findOne = originalFindOne;
    });
}

test("a stranger cannot read booking messages", async t => {
    let lookupFilter;
    stubBookingLookup(t, null, filter => { lookupFilter = filter; });
    const response = makeResponse();

    await getBookingMessages(makeRequest({ role: "provider" }), response);

    assert.equal(response.statusCode, 404);
    assert.equal(response.body.message, "Booking not found");
    assert.equal(String(lookupFilter.provider), "507f1f77bcf86cd799439012");
});

test("a stranger cannot post to a booking they do not own", async t => {
    let lookupFilter;
    stubBookingLookup(t, null, filter => { lookupFilter = filter; });
    const response = makeResponse();

    await createBookingMessage(makeRequest({ role: "provider" }), response);

    assert.equal(response.statusCode, 404);
    assert.equal(lookupFilter.provider, "507f1f77bcf86cd799439012");
});

test("closed booking chat is read-only", async t => {
    stubBookingLookup(t, {
        _id: bookingId,
        customer: "507f1f77bcf86cd799439012",
        provider: "507f1f77bcf86cd799439013",
        bookingNumber: "SH-2030-0001",
        status: "completed"
    });
    const originalCreate = messageModel.create;
    let createCalled = false;
    messageModel.create = async () => {
        createCalled = true;
    };
    t.after(() => { messageModel.create = originalCreate; });
    const response = makeResponse();

    await createBookingMessage(makeRequest(), response);

    assert.equal(response.statusCode, 409);
    assert.equal(response.body.message, "This booking chat is read-only");
    assert.equal(createCalled, false);
});

test("booking chat rejects messages longer than 500 characters", async t => {
    stubBookingLookup(t, {
        _id: bookingId,
        customer: "507f1f77bcf86cd799439012",
        provider: "507f1f77bcf86cd799439013",
        bookingNumber: "SH-2030-0001",
        status: "confirmed"
    });
    const originalCreate = messageModel.create;
    let createCalled = false;
    messageModel.create = async () => {
        createCalled = true;
    };
    t.after(() => { messageModel.create = originalCreate; });
    const response = makeResponse();

    await createBookingMessage(makeRequest({ text: "x".repeat(501) }), response);

    assert.equal(response.statusCode, 400);
    assert.equal(createCalled, false);
});

test("admins cannot post booking messages", async t => {
    const originalFindOne = bookingModel.findOne;
    bookingModel.findOne = () => {
        throw new Error("Admin write must be rejected before booking lookup");
    };
    t.after(() => { bookingModel.findOne = originalFindOne; });
    const response = makeResponse();

    await createBookingMessage(makeRequest({ role: "admin" }), response);

    assert.equal(response.statusCode, 403);
});

test("message sender role is server-derived and the other participant is notified", async t => {
    stubBookingLookup(t, {
        _id: bookingId,
        customer: "507f1f77bcf86cd799439012",
        provider: "507f1f77bcf86cd799439013",
        bookingNumber: "SH-2030-0001",
        status: "confirmed"
    });
    const originalMessageCreate = messageModel.create;
    const originalNotificationCreate = notificationModel.create;
    const savedDocuments = [];
    messageModel.create = async document => {
        savedDocuments.push(document);
        return {
            ...document,
            _id: new mongoose.Types.ObjectId(),
            createdAt: new Date("2030-06-18T10:00:00.000Z"),
            readAt: null,
            async populate() {
                this.sender = { _id: document.sender, name: "Customer One" };
                return this;
            }
        };
    };
    notificationModel.create = async document => {
        savedDocuments.push(document);
        return document;
    };
    t.after(() => {
        messageModel.create = originalMessageCreate;
        notificationModel.create = originalNotificationCreate;
    });
    const request = makeRequest();
    request.body.senderRole = "admin";
    const response = makeResponse();

    await createBookingMessage(request, response);

    assert.equal(response.statusCode, 201);
    assert.equal(savedDocuments[0].senderRole, "customer");
    assert.equal(savedDocuments[0].text, "Hello");
    assert.equal(savedDocuments[1].recipient, "507f1f77bcf86cd799439013");
    assert.equal(savedDocuments[1].type, "chat_message");
    assert.equal(response.body.data.senderRole, "customer");
});

test("message history is paginated in chronological order and read marks the other sender", async t => {
    const customerId = "507f1f77bcf86cd799439012";
    stubBookingLookup(t, {
        _id: bookingId,
        customer: customerId,
        provider: "507f1f77bcf86cd799439013",
        bookingNumber: "SH-2030-0001",
        status: "in_progress"
    });
    const oldest = {
        _id: "message-1",
        booking: bookingId,
        sender: { _id: customerId, name: "Customer One" },
        senderRole: "customer",
        text: "First",
        readAt: null,
        createdAt: new Date("2030-06-18T10:00:00.000Z")
    };
    const newest = {
        ...oldest,
        _id: "message-2",
        senderRole: "provider",
        sender: { _id: "507f1f77bcf86cd799439013", name: "Provider One" },
        text: "Second",
        createdAt: new Date("2030-06-18T10:01:00.000Z")
    };
    const originals = {
        find: messageModel.find,
        countDocuments: messageModel.countDocuments,
        updateMany: messageModel.updateMany
    };
    messageModel.find = () => ({
        populate() { return this; },
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        lean: async () => [newest, oldest]
    });
    messageModel.countDocuments = async filter => (filter.sender ? 1 : 2);
    let readFilter;
    messageModel.updateMany = async filter => {
        readFilter = filter;
        return { modifiedCount: 1 };
    };
    t.after(() => {
        messageModel.find = originals.find;
        messageModel.countDocuments = originals.countDocuments;
        messageModel.updateMany = originals.updateMany;
    });

    const historyResponse = makeResponse();
    await getBookingMessages(makeRequest(), historyResponse);
    assert.deepEqual(historyResponse.body.data.messages.map(message => message.text), ["First", "Second"]);
    assert.equal(historyResponse.body.data.unreadCount, 1);
    assert.equal(historyResponse.body.data.chatOpen, true);

    const readResponse = makeResponse();
    await markBookingMessagesRead(makeRequest(), readResponse);
    assert.equal(readResponse.body.data.updatedCount, 1);
    assert.equal(readFilter.sender.$ne, customerId);
    assert.equal(readFilter.readAt, null);
});

test("booking message sending is limited to 20 requests per minute per user", async t => {
    const userId = "chat-rate-limit-test-user";
    bookingMessageLimiter.resetKey(userId);
    const app = express();
    app.post(
        "/messages",
        (req, _res, next) => {
            req.user = { id: userId };
            next();
        },
        bookingMessageLimiter,
        (_req, res) => res.sendStatus(200)
    );
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => {
        bookingMessageLimiter.resetKey(userId);
        return new Promise(resolve => server.close(resolve));
    });
    const url = `http://127.0.0.1:${server.address().port}/messages`;

    for (let requestNumber = 0; requestNumber < 20; requestNumber += 1) {
        assert.equal((await fetch(url, { method: "POST" })).status, 200);
    }
    assert.equal((await fetch(url, { method: "POST" })).status, 429);
});

