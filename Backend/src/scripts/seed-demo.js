import "dotenv/config";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { readFile } from "node:fs/promises";
import bookingCounterModel from "../models/booking-counter.model.js";
import connectDB from "../db/db.js";
import bookingModel from "../models/bookings.model.js";
import paymentModel from "../models/payments.model.js";
import serviceCategoryModel from "../models/service-categories.model.js";
import serviceModel from "../models/services.model.js";
import userModel from "../models/users.model.js";
import walletModel from "../models/wallets.model.js";
import {
    isTruthyCsvValue,
    mapImportedBookingStatus,
    parseCsv,
    selectProviderSample
} from "./seed-demo-data.js";

const demoPassword = "SahulatDemo2026!"; // Demo only; never use for real accounts.
const demoCategories = [
    { name: "Home Cleaning", slug: "home-cleaning", description: "Home and office cleaning services" },
    { name: "Plumbing", slug: "plumbing", description: "Plumbing installation and repair" },
    { name: "Electrical", slug: "electrical", description: "Electrical installation and repair" },
    { name: "Appliance Repair", slug: "appliance-repair", description: "Home appliance maintenance and repair" },
    { name: "Beauty and Wellness", slug: "beauty-wellness", description: "Personal care and wellness services" }
];
const demoServices = [
    {
        title: "Demo home deep cleaning",
        categorySlug: "home-cleaning",
        description: "A thorough demo cleaning service for kitchens, bathrooms, and living spaces.",
        price: 4500,
        location: "DHA Phase 5, Lahore"
    },
    {
        title: "Demo plumbing repair",
        categorySlug: "plumbing",
        description: "Demo inspection and repair for common household plumbing issues.",
        price: 3200,
        location: "Gulberg III, Lahore"
    },
    {
        title: "Demo electrical inspection",
        categorySlug: "electrical",
        description: "Demo safety inspection and minor electrical repair service.",
        price: 2800,
        location: "Johar Town, Lahore"
    }
];
const statusFlow = ["pending", "confirmed", "on_the_way", "in_progress", "completed"];
const demoBookings = [
    { bookingNumber: "SH-DEMO-0001", title: demoServices[0].title, status: "pending", daysAgo: [1], scheduledDaysFromNow: 4 },
    { bookingNumber: "SH-DEMO-0002", title: demoServices[1].title, status: "confirmed", daysAgo: [4, 3], scheduledDaysFromNow: 3 },
    { bookingNumber: "SH-DEMO-0003", title: demoServices[2].title, status: "on_the_way", daysAgo: [3, 2, 0.02], scheduledMinutesFromNow: 30 },
    { bookingNumber: "SH-DEMO-0004", title: demoServices[0].title, status: "in_progress", daysAgo: [5, 3, 0.04, 0.01], scheduledMinutesFromNow: -20 },
    { bookingNumber: "SH-DEMO-0005", title: demoServices[1].title, status: "completed", daysAgo: [9, 8, 7, 6, 5], scheduledDaysAgo: 6, paid: true }
];

const createdCounts = {
    categories: 0,
    users: 0,
    wallets: 0,
    services: 0,
    bookings: 0,
    payments: 0
};

function slugify(value) {
    return value.toLowerCase().trim().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function assertUniqueRows(rows, key, filename) {
    const values = rows.map(row => String(row[key] || "").trim());
    if (values.some(value => !value)) throw new Error(`${filename} contains a missing ${key}`);
    if (new Set(values).size !== values.length) throw new Error(`${filename} contains duplicate ${key} values`);
}

function normalizeDate(value, dateOnlyTime = "09:00:00") {
    const text = String(value || "").trim();
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T${dateOnlyTime}` : text.replace(" ", "T");
    const date = new Date(normalized);
    if (!text || Number.isNaN(date.getTime())) throw new Error(`Invalid date in sample data: ${text || "(empty)"}`);
    return date;
}

function addMinutes(date, minutes) {
    return new Date(date.getTime() + minutes * 60 * 1000);
}

function laterDate(first, second) {
    return first > second ? first : second;
}

function buildImportedStatusHistory({ status, reason, bookedAt, scheduledAt, customerId, providerId, adminId }) {
    const pendingAt = bookedAt;
    const confirmedAt = addMinutes(bookedAt, 5);
    const onTheWayAt = laterDate(addMinutes(bookedAt, 20), addMinutes(scheduledAt, -30));
    const inProgressAt = laterDate(addMinutes(onTheWayAt, 15), scheduledAt);
    const completedAt = addMinutes(inProgressAt, 90);
    const cancelledAt = reason === "No-show"
        ? laterDate(addMinutes(onTheWayAt, 45), addMinutes(scheduledAt, 30))
        : addMinutes(bookedAt, 15);
    const historyByStatus = {
        pending: [{ to: "pending", changedBy: customerId, changedAt: pendingAt }],
        in_progress: [
            { to: "pending", changedBy: customerId, changedAt: pendingAt },
            { to: "confirmed", changedBy: providerId, changedAt: confirmedAt },
            { to: "on_the_way", changedBy: providerId, changedAt: onTheWayAt },
            { to: "in_progress", changedBy: providerId, changedAt: inProgressAt }
        ],
        completed: [
            { to: "pending", changedBy: customerId, changedAt: pendingAt },
            { to: "confirmed", changedBy: providerId, changedAt: confirmedAt },
            { to: "on_the_way", changedBy: providerId, changedAt: onTheWayAt },
            { to: "in_progress", changedBy: providerId, changedAt: inProgressAt },
            { to: "completed", changedBy: providerId, changedAt: completedAt }
        ],
        cancelled: reason === "No-show"
            ? [
                { to: "pending", changedBy: customerId, changedAt: pendingAt },
                { to: "confirmed", changedBy: providerId, changedAt: confirmedAt },
                { to: "on_the_way", changedBy: providerId, changedAt: onTheWayAt },
                { to: "cancelled", changedBy: adminId, changedAt: cancelledAt, reason }
            ]
            : [
                { to: "pending", changedBy: customerId, changedAt: pendingAt },
                { to: "cancelled", changedBy: customerId, changedAt: cancelledAt }
            ]
    };

    return historyByStatus[status].map((entry, index, history) => ({
        from: index === 0 ? null : history[index - 1].to,
        ...entry
    }));
}

async function nextBookingNumber() {
    const year = new Date().getFullYear();
    const counter = await bookingCounterModel.findOneAndUpdate(
        { _id: `booking-${year}` },
        { $inc: { sequence: 1 } },
        { returnDocument: "after", upsert: true, setDefaultsOnInsert: true }
    );
    return `SH-${year}-${String(counter.sequence).padStart(4, "0")}`;
}

async function seedDemo() {
    const [serviceText, providerText, customerText, bookingText, paymentText] = await Promise.all(
        ["services", "providers", "customers", "bookings", "payments"].map(name =>
            readFile(new URL(`../../data/${name}.csv`, import.meta.url), "utf8")
        )
    );
    const sourceServices = parseCsv(serviceText);
    const sourceProviders = parseCsv(providerText);
    const sourceCustomers = parseCsv(customerText).slice(0, 25);
    const sourceBookings = parseCsv(bookingText);
    const sourcePayments = parseCsv(paymentText);
    if (sourceServices.length !== 17) {
        throw new Error(`Expected 17 source services, found ${sourceServices.length}`);
    }
    assertUniqueRows(sourceServices, "service_id", "services.csv");
    assertUniqueRows(sourceProviders, "provider_id", "providers.csv");
    assertUniqueRows(sourceCustomers, "customer_id", "customers.csv sample");
    assertUniqueRows(sourceBookings, "booking_id", "bookings.csv");
    assertUniqueRows(sourcePayments, "payment_id", "payments.csv");
    const servicesBySourceId = new Map(sourceServices.map(service => [service.service_id, service]));
    const sampleCustomerIds = new Set(sourceCustomers.map(customer => customer.customer_id));
    const { selectedVerified, selectedPending } = selectProviderSample(
        sourceProviders,
        sourceServices,
        sourceBookings,
        sampleCustomerIds
    );
    const selectedProviders = [...selectedVerified, ...selectedPending];
    const now = new Date();
    const passwordHash = await bcrypt.hash(demoPassword, 12);

    const categoriesToSeed = new Map(demoCategories.map(category => [category.slug, category]));
    for (const service of sourceServices) {
        const slug = slugify(service.category);
        if (!categoriesToSeed.has(slug)) {
            categoriesToSeed.set(slug, {
                name: service.category,
                slug,
                description: `Services in ${service.category}`
            });
        }
    }
    const categoriesBySlug = new Map();
    for (const category of categoriesToSeed.values()) {
        const existed = await serviceCategoryModel.exists({ slug: category.slug });
        const savedCategory = await serviceCategoryModel.findOneAndUpdate(
            { slug: category.slug },
            { $set: { isActive: true }, $setOnInsert: category },
            { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        if (!existed) createdCounts.categories += 1;
        categoriesBySlug.set(savedCategory.slug, savedCategory);
    }
    const categoriesByName = new Map(
        [...categoriesBySlug.values()].map(category => [category.name.toLowerCase(), category])
    );

    async function upsertUser(profile) {
        const email = profile.email.toLowerCase();
        const existed = await userModel.exists({ email });
        const savedUser = await userModel.findOneAndUpdate(
            { email },
            { $set: { ...profile, email, password: passwordHash, isActive: true } },
            { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        if (!existed) createdCounts.users += 1;
        return savedUser;
    }

    async function upsertService({ providerId, category, title, description, price, location }) {
        const filter = { provider: providerId, title };
        const existed = await serviceModel.exists(filter);
        const service = await serviceModel.findOneAndUpdate(
            filter,
            {
                $set: {
                    provider: providerId,
                    category: category._id,
                    title,
                    description,
                    price,
                    location,
                    isActive: true
                }
            },
            { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        if (!existed) createdCounts.services += 1;
        return service;
    }

    async function upsertWallet(user) {
        const existed = await walletModel.exists({ user: user._id });
        await walletModel.findOneAndUpdate(
            { user: user._id },
            { $set: { balance: 20_000 }, $setOnInsert: { user: user._id } },
            { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        if (!existed) createdCounts.wallets += 1;
    }

    const admin = await upsertUser({
        name: "Sahulat Demo Admin",
        email: "admin@sahulat.test",
        role: "admin"
    });
    const customer = await upsertUser({
        name: "Sahulat Demo Customer",
        email: "customer@sahulat.test",
        role: "customer",
        phone: "+92 300 000 1001",
        address: "Model Town, Lahore"
    });
    const provider = await upsertUser({
        name: "Sahulat Demo Provider",
        email: "provider@sahulat.test",
        role: "provider",
        phone: "+92 300 000 1002",
        address: "Gulberg, Lahore",
        providerProfile: {
            bio: "A demo professional offering home services around Lahore.",
            verificationStatus: "verified",
            verificationDocuments: ["https://example.invalid/demo-provider-verification.pdf"],
            rejectionReason: null,
            verifiedAt: now
        }
    });
    await upsertUser({
        name: "Sahulat Pending Provider",
        email: "pending.provider@sahulat.test",
        role: "provider",
        phone: "+92 300 000 1003",
        address: "Johar Town, Lahore",
        providerProfile: {
            bio: "A demo provider profile waiting for review.",
            verificationStatus: "pending",
            verificationDocuments: ["https://example.invalid/pending-provider-document.pdf"],
            rejectionReason: null,
            verifiedAt: null
        }
    });

    const customerUsersBySourceId = new Map();
    for (const sourceCustomer of sourceCustomers) {
        const user = await upsertUser({
            name: sourceCustomer.full_name,
            email: sourceCustomer.email,
            role: "customer",
            phone: sourceCustomer.phone,
            address: [sourceCustomer.area, sourceCustomer.city].filter(Boolean).join(", ")
        });
        customerUsersBySourceId.set(sourceCustomer.customer_id, { source: sourceCustomer, user });
    }

    const providerUsersBySourceId = new Map();
    for (const sourceProvider of selectedProviders) {
        const service = servicesBySourceId.get(sourceProvider.service_id);
        if (!service) throw new Error(`Unknown service_id ${sourceProvider.service_id} for provider ${sourceProvider.provider_id}`);
        const areas = sourceProvider.areas_served.split(";").map(area => area.trim()).filter(Boolean);
        if (areas.length === 0) throw new Error(`Provider ${sourceProvider.provider_id} has no areas_served`);
        const verified = isTruthyCsvValue(sourceProvider.verified);
        const joinedAt = sourceProvider.joined_date ? normalizeDate(sourceProvider.joined_date) : now;
        const user = await upsertUser({
            name: sourceProvider.provider_name,
            email: `provider${sourceProvider.provider_id.toLowerCase()}@sahulat.test`,
            role: "provider",
            address: areas[0],
            providerProfile: {
                bio: `${service.service_name} provider with ${sourceProvider.years_experience || "local"} years of experience.`,
                verificationStatus: verified ? "verified" : "pending",
                verificationDocuments: verified
                    ? []
                    : [`https://example.invalid/${sourceProvider.provider_id.toLowerCase()}-verification.pdf`],
                rejectionReason: null,
                verifiedAt: verified ? joinedAt : null
            }
        });
        providerUsersBySourceId.set(sourceProvider.provider_id, { source: sourceProvider, user });
    }

    const sourceServiceDocuments = new Map();
    for (const sourceProvider of selectedProviders) {
        const sourceService = servicesBySourceId.get(sourceProvider.service_id);
        const category = categoriesByName.get(sourceService.category.toLowerCase());
        if (!category) throw new Error(`No category was seeded for ${sourceService.category}`);
        const area = sourceProvider.areas_served.split(";").map(value => value.trim()).find(Boolean);
        const minimumPrice = Number(sourceService.min_price_pkr);
        const maximumPrice = Number(sourceService.max_price_pkr);
        if (!Number.isFinite(minimumPrice) || !Number.isFinite(maximumPrice) || minimumPrice <= 0 || maximumPrice < minimumPrice) {
            throw new Error(`Invalid price range for service ${sourceService.service_id}`);
        }
        const service = await upsertService({
            providerId: providerUsersBySourceId.get(sourceProvider.provider_id).user._id,
            category,
            title: sourceService.service_name,
            description: `${sourceProvider.provider_name} offers ${sourceService.service_name} in ${area}.`,
            price: (minimumPrice + maximumPrice) / 2,
            location: area
        });
        sourceServiceDocuments.set(`${sourceProvider.provider_id}:${sourceService.service_id}`, service);
    }

    const demoServicesByTitle = new Map();
    for (const definition of demoServices) {
        const category = categoriesBySlug.get(definition.categorySlug);
        const savedService = await upsertService({
            providerId: provider._id,
            category,
            ...definition
        });
        demoServicesByTitle.set(definition.title, { savedService, category, definition });
    }

    await upsertWallet(customer);
    for (const sourceCustomer of customerUsersBySourceId.values()) {
        await upsertWallet(sourceCustomer.user);
    }

    const eligibleBookings = [];
    for (const row of sourceBookings) {
        const mappedStatus = mapImportedBookingStatus(row.status);
        const sourceCustomer = customerUsersBySourceId.get(row.customer_id);
        const sourceProvider = providerUsersBySourceId.get(row.provider_id);
        if (!mappedStatus || !sourceCustomer || !sourceProvider) continue;

        const sourceService = servicesBySourceId.get(sourceProvider.source.service_id);
        const service = sourceServiceDocuments.get(`${row.provider_id}:${sourceService.service_id}`);
        if (!service) throw new Error(`No seeded service found for provider ${row.provider_id}`);
        const amount = Number(row.quoted_price_pkr);
        if (!Number.isFinite(amount) || amount <= 0) throw new Error(`Invalid quoted price on booking ${row.booking_id}`);
        eligibleBookings.push({
            row,
            mappedStatus,
            customer: sourceCustomer,
            provider: sourceProvider,
            service,
            sourceService,
            bookedAt: normalizeDate(row.booked_at),
            scheduledAt: normalizeDate(row.scheduled_for),
            amount
        });
    }
    const importedBookings = eligibleBookings.slice(0, 150);
    const importedBookingsBySourceId = new Map(importedBookings.map(booking => [booking.row.booking_id, booking]));
    const paymentsByBookingId = new Map();
    let excludedFraudRows = 0;
    for (const payment of sourcePayments) {
        if (isTruthyCsvValue(payment.is_flagged_fraud)) {
            excludedFraudRows += 1;
            continue;
        }
        const booking = importedBookingsBySourceId.get(payment.booking_id);
        if (!booking || booking.mappedStatus.status !== "completed" || paymentsByBookingId.has(payment.booking_id)) continue;
        const amount = Number(payment.amount_pkr);
        if (!payment.payment_id || !Number.isFinite(amount) || amount <= 0) {
            throw new Error(`Invalid non-fraud payment row for booking ${payment.booking_id}`);
        }
        paymentsByBookingId.set(payment.booking_id, { ...payment, amount, paidAt: normalizeDate(payment.paid_at) });
    }

    const importedBookingDocuments = new Map();
    for (const booking of importedBookings) {
        const externalId = booking.row.booking_id;
        const notes = `Imported Sahulat sample booking ${externalId}`;
        const existing = await bookingModel.findOne({ notes }).select("_id bookingNumber");
        const bookingNumber = existing?.bookingNumber || await nextBookingNumber();
        const area = booking.row.area || booking.service.location;
        const statusHistory = buildImportedStatusHistory({
            ...booking.mappedStatus,
            bookedAt: booking.bookedAt,
            scheduledAt: booking.scheduledAt,
            customerId: booking.customer.user._id,
            providerId: booking.provider.user._id,
            adminId: admin._id
        });
        const bookingDocument = {
            bookingNumber,
            customer: booking.customer.user._id,
            provider: booking.provider.user._id,
            service: booking.service._id,
            scheduledAt: booking.scheduledAt,
            address: [area, booking.customer.source.city].filter(Boolean).join(", "),
            notes,
            categorySlug: slugify(booking.sourceService.category),
            categoryName: booking.sourceService.category,
            area,
            amount: booking.amount,
            status: booking.mappedStatus.status,
            paymentStatus: paymentsByBookingId.has(externalId) ? "paid" : "unpaid",
            statusHistory,
            updatedAt: statusHistory[statusHistory.length - 1].changedAt
        };
        // Seed full historical transitions directly; runtime hooks keep booking history append-only.
        const result = await bookingModel.collection.updateOne(
            { bookingNumber },
            {
                $set: bookingDocument,
                $setOnInsert: {
                    createdAt: booking.bookedAt,
                    publicTrackingToken: randomBytes(12).toString("hex")
                }
            },
            { upsert: true }
        );
        if (!existing && result.upsertedCount) createdCounts.bookings += 1;
        const savedBooking = existing || await bookingModel.findOne({ bookingNumber }).select("_id bookingNumber");
        importedBookingDocuments.set(externalId, { booking: savedBooking, customer: booking.customer.user });
    }

    for (const [bookingId, sourcePayment] of paymentsByBookingId) {
        const imported = importedBookingDocuments.get(bookingId);
        const idempotencyKey = `seed-${sourcePayment.payment_id}`;
        const existed = await paymentModel.exists({ customer: imported.customer._id, idempotencyKey });
        await paymentModel.collection.updateOne(
            { customer: imported.customer._id, idempotencyKey },
            {
                $set: {
                    customer: imported.customer._id,
                    booking: imported.booking._id,
                    idempotencyKey,
                    amount: sourcePayment.amount,
                    type: "booking_payment",
                    method: "wallet",
                    status: "completed",
                    transactionId: `SEED-${sourcePayment.payment_id}`,
                    createdAt: sourcePayment.paidAt,
                    updatedAt: sourcePayment.paidAt
                }
            },
            { upsert: true }
        );
        if (!existed) createdCounts.payments += 1;
    }

    const demoBookingIds = new Map();
    for (const [index, seed] of demoBookings.entries()) {
        const serviceInfo = demoServicesByTitle.get(seed.title);
        const service = serviceInfo.savedService;
        const statusIndex = statusFlow.indexOf(seed.status);
        const statusHistory = statusFlow.slice(0, statusIndex + 1).map((status, historyIndex, history) => {
            const changedAt = new Date(now.getTime() - seed.daysAgo[historyIndex] * 24 * 60 * 60 * 1000);
            return {
                from: historyIndex ? history[historyIndex - 1] : null,
                to: status,
                changedBy: historyIndex ? provider._id : customer._id,
                changedAt
            };
        });
        const scheduledAt = seed.scheduledDaysAgo
            ? new Date(now.getTime() - seed.scheduledDaysAgo * 24 * 60 * 60 * 1000)
            : seed.scheduledMinutesFromNow !== undefined
                ? new Date(now.getTime() + seed.scheduledMinutesFromNow * 60 * 1000)
                : new Date(now.getTime() + seed.scheduledDaysFromNow * 24 * 60 * 60 * 1000);
        const createdAt = statusHistory[0].changedAt;
        const existing = await bookingModel.exists({ bookingNumber: seed.bookingNumber });
        await bookingModel.collection.updateOne(
            { bookingNumber: seed.bookingNumber },
            {
                $set: {
                    bookingNumber: seed.bookingNumber,
                    customer: customer._id,
                    provider: provider._id,
                    service: service._id,
                    scheduledAt,
                    address: `Unit ${index + 1}, ${service.location}`,
                    notes: "Demo booking data.",
                    categorySlug: serviceInfo.category.slug,
                    categoryName: serviceInfo.category.name,
                    area: service.location,
                    amount: service.price,
                    status: seed.status,
                    paymentStatus: seed.paid ? "paid" : "unpaid",
                    statusHistory,
                    updatedAt: statusHistory[statusHistory.length - 1].changedAt
                },
                $setOnInsert: {
                    createdAt,
                    publicTrackingToken: randomBytes(12).toString("hex")
                }
            },
            { upsert: true }
        );
        if (!existing) createdCounts.bookings += 1;
        const savedBooking = await bookingModel.findOne({ bookingNumber: seed.bookingNumber }).select("_id");
        demoBookingIds.set(seed.bookingNumber, savedBooking._id);
    }

    const paidBooking = demoBookings.find(booking => booking.paid);
    const paidBookingId = demoBookingIds.get(paidBooking.bookingNumber);
    const paidService = demoServicesByTitle.get(paidBooking.title).savedService;
    const demoPaymentExists = await paymentModel.exists({ booking: paidBookingId, type: "booking_payment" });
    await paymentModel.updateOne(
        { booking: paidBookingId, type: "booking_payment" },
        {
            $set: {
                customer: customer._id,
                booking: paidBookingId,
                idempotencyKey: "demo-booking-payment-v1",
                amount: paidService.price,
                type: "booking_payment",
                method: "wallet",
                status: "completed",
                transactionId: "DEMO-BOOKING-PAYMENT-0001"
            }
        },
        { upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    if (!demoPaymentExists) createdCounts.payments += 1;

    const totalCreated = Object.values(createdCounts).reduce((total, count) => total + count, 0);
    const verifiedByCategory = selectedVerified.reduce((counts, sourceProvider) => {
        counts[sourceProvider.category] = (counts[sourceProvider.category] || 0) + 1;
        return counts;
    }, {});
    console.log(`Created ${totalCreated} records this run:`);
    console.log(`  Categories: ${createdCounts.categories}; users: ${createdCounts.users}; wallets: ${createdCounts.wallets}`);
    console.log(`  Services: ${createdCounts.services}; bookings: ${createdCounts.bookings}; payments: ${createdCounts.payments}`);
    console.log(`CSV sample: ${sourceCustomers.length} customers (PKR 20,000 each), ${selectedVerified.length} verified providers (${JSON.stringify(verifiedByCategory)}), ${selectedPending.length} pending providers.`);
    console.log(`Eligible CSV bookings: ${eligibleBookings.length}; imported: ${importedBookings.length} (target approximately 150).`);
    console.log(`Imported ${paymentsByBookingId.size} non-fraud payments; excluded ${excludedFraudRows} fraud-flagged payment rows.`);
    console.log("Demo-only logins (passwords are demo only):");
    console.log(`Admin: ${admin.email} / ${demoPassword}`);
    console.log(`Customer: ${customer.email} / ${demoPassword}`);
    console.log(`Verified provider: ${provider.email} / ${demoPassword}`);
    console.log(`Pending provider: pending.provider@sahulat.test / ${demoPassword}`);
    console.log(`Imported customer logins use their CSV email; imported provider logins use provider<id>@sahulat.test. All use ${demoPassword} (demo only).`);
}

try {
    if (process.env.NODE_ENV === "production") {
        throw new Error("The demo seed is disabled when NODE_ENV is production");
    }
    await connectDB();
    await seedDemo();
} catch (error) {
    console.error("Could not seed demo data:", error.message);
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
