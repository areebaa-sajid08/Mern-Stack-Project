import mongoose from "mongoose";
import bookingModel from "../models/bookings.model.js";
import paymentModel from "../models/payments.model.js";
import serviceCategoryModel from "../models/service-categories.model.js";
import serviceModel from "../models/services.model.js";
import userModel from "../models/users.model.js";

const bookingStatuses = new Set([
    "pending",
    "confirmed",
    "on_the_way",
    "in_progress",
    "completed",
    "cancelled",
    "rejected"
]);
const adminBookingQueryKeys = new Set(["status", "provider", "category", "area", "q", "from", "to", "page", "limit"]);

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function readQueryString(query, key, maxLength) {
    if (query[key] === undefined) return { value: "" };
    if (typeof query[key] !== "string") return { error: `${key} must be a single string` };
    const value = query[key].trim();
    if (value.length > maxLength) return { error: `${key} is too long` };
    return { value };
}

function readDate(query, key, isEndDate) {
    const input = readQueryString(query, key, 40);
    if (input.error || !input.value) return input;
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(input.value);
    const isDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(input.value);
    if (!isDateOnly && !isDateTime) return { error: `${key} must be an ISO date or datetime` };
    const date = isDateOnly ? new Date(`${input.value}T00:00:00.000Z`) : new Date(input.value);
    if (Number.isNaN(date.getTime()) || (isDateOnly && date.toISOString().slice(0, 10) !== input.value)) {
        return { error: `${key} must be a valid date` };
    }
    if (isDateOnly && isEndDate) date.setUTCHours(23, 59, 59, 999);
    return { value: date };
}

function readPositiveInteger(query, key, defaultValue, maximum) {
    if (query[key] === undefined) return { value: defaultValue };
    const raw = query[key];
    if (typeof raw !== "string" || !/^[1-9]\d*$/.test(raw)) {
        return { error: `${key} must be a positive integer` };
    }
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value > maximum) {
        return { error: `${key} must not exceed ${maximum}` };
    }
    return { value };
}

export function parseAdminBookingFilters(query = {}) {
    const unknownKey = Object.keys(query).find(key => !adminBookingQueryKeys.has(key));
    if (unknownKey) return { error: `Unsupported filter: ${unknownKey}` };

    const statusResult = readQueryString(query, "status", 30);
    const providerResult = readQueryString(query, "provider", 24);
    const categoryResult = readQueryString(query, "category", 100);
    const areaResult = readQueryString(query, "area", 200);
    const searchResult = readQueryString(query, "q", 120);
    const fromResult = readDate(query, "from", false);
    const toResult = readDate(query, "to", true);
    const pageResult = readPositiveInteger(query, "page", 1, 1_000_000);
    const limitResult = readPositiveInteger(query, "limit", 20, 100);
    const invalid = [
        statusResult,
        providerResult,
        categoryResult,
        areaResult,
        searchResult,
        fromResult,
        toResult,
        pageResult,
        limitResult
    ].find(result => result.error);
    if (invalid) return { error: invalid.error };

    if (statusResult.value && !bookingStatuses.has(statusResult.value)) {
        return { error: "status is not a valid booking status" };
    }
    if (providerResult.value && !mongoose.isValidObjectId(providerResult.value)) {
        return { error: "provider must be a valid provider id" };
    }
    if (categoryResult.value && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(categoryResult.value)) {
        return { error: "category must be a valid category slug" };
    }
    if (fromResult.value && toResult.value && fromResult.value > toResult.value) {
        return { error: "from must be earlier than or equal to to" };
    }

    const filter = {};
    if (statusResult.value) filter.status = statusResult.value;
    if (providerResult.value) filter.provider = new mongoose.Types.ObjectId(providerResult.value);
    if (categoryResult.value) filter.categorySlug = categoryResult.value.toLowerCase();
    if (areaResult.value) filter.area = new RegExp(`^${escapeRegex(areaResult.value)}$`, "i");
    if (fromResult.value || toResult.value) {
        filter.createdAt = {};
        if (fromResult.value) filter.createdAt.$gte = fromResult.value;
        if (toResult.value) filter.createdAt.$lte = toResult.value;
    }
    return {
        filter,
        page: pageResult.value,
        limit: limitResult.value,
        search: searchResult.value ? new RegExp(escapeRegex(searchResult.value), "i") : null
    };
}

export async function getDashboardStats(_req, res) {
    const [
        customers,
        providers,
        pendingProviders,
        services,
        bookings,
        bookingsByStatus,
        paidTotals,
        refundTotals,
        bookingsByCategory,
        bookingsByArea,
        revenueByCategory
    ] = await Promise.all([
        userModel.countDocuments({ role: "customer" }),
        userModel.countDocuments({ role: "provider", "providerProfile.verificationStatus": "verified" }),
        userModel.countDocuments({ role: "provider", "providerProfile.verificationStatus": "pending" }),
        serviceModel.countDocuments({ isActive: true }),
        bookingModel.countDocuments(),
        bookingModel.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
        paymentModel.aggregate([
            { $match: { type: "booking_payment", status: { $in: ["completed", "paid"] } } },
            {
                $lookup: {
                    from: bookingModel.collection.name,
                    localField: "booking",
                    foreignField: "_id",
                    as: "booking"
                }
            },
            { $unwind: { path: "$booking", preserveNullAndEmptyArrays: true } },
            { $match: { "booking.paymentStatus": { $ne: "refunded" } } },
            { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } }
        ]),
        paymentModel.aggregate([
            { $match: { type: "booking_refund" } },
            { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } }
        ]),
        bookingModel.aggregate([
            {
                $group: {
                    _id: { $ifNull: ["$categorySlug", null] },
                    categoryName: { $first: { $ifNull: ["$categoryName", "Uncategorized"] } },
                    count: { $sum: 1 }
                }
            },
            { $project: { _id: 0, categorySlug: "$_id", categoryName: 1, count: 1 } },
            { $sort: { count: -1, categoryName: 1 } }
        ]),
        bookingModel.aggregate([
            {
                $group: {
                    _id: {
                        $cond: [
                            { $eq: [{ $ifNull: ["$area", ""] }, ""] },
                            "Unknown area",
                            "$area"
                        ]
                    },
                    count: { $sum: 1 }
                }
            },
            { $project: { _id: 0, area: "$_id", count: 1 } },
            { $sort: { count: -1, area: 1 } }
        ]),
        paymentModel.aggregate([
            { $match: { type: "booking_payment", status: { $in: ["completed", "paid"] } } },
            {
                $lookup: {
                    from: bookingModel.collection.name,
                    localField: "booking",
                    foreignField: "_id",
                    as: "booking"
                }
            },
            { $unwind: "$booking" },
            { $match: { "booking.paymentStatus": { $ne: "refunded" } } },
            {
                $group: {
                    _id: { $ifNull: ["$booking.categorySlug", null] },
                    categoryName: { $first: { $ifNull: ["$booking.categoryName", "Uncategorized"] } },
                    revenue: { $sum: "$amount" },
                    completedPayments: { $sum: 1 }
                }
            },
            { $project: { _id: 0, categorySlug: "$_id", categoryName: 1, revenue: 1, completedPayments: 1 } },
            { $sort: { revenue: -1, categoryName: 1 } }
        ])
    ]);

    return res.json({
        success: true,
        data: {
            customers,
            verifiedProviders: providers,
            pendingProviders,
            activeServices: services,
            totalBookings: bookings,
            bookingsByStatus: Object.fromEntries(bookingsByStatus.map(item => [item._id, item.count])),
            bookingsByCategory,
            bookingsByArea,
            revenueByCategory,
            revenue: paidTotals[0]?.total || 0,
            completedPayments: paidTotals[0]?.count || 0,
            refundedAmount: refundTotals[0]?.total || 0,
            refundedPayments: refundTotals[0]?.count || 0
        }
    });
}

export async function listAdminCustomers(req, res) {
    const queryResult = readQueryString(req.query || {}, "q", 120);
    if (queryResult.error) return res.status(400).json({ success: false, message: queryResult.error });
    const filter = { role: "customer", isActive: true };
    if (queryResult.value) {
        const pattern = new RegExp(escapeRegex(queryResult.value), "i");
        filter.$or = [{ name: pattern }, { email: pattern }];
    }
    const customers = await userModel.find(filter)
        .select("_id name email phone address")
        .sort({ name: 1 })
        .limit(25)
        .lean();
    return res.json({ success: true, data: customers });
}

export async function listAdminBookings(req, res) {
    const parsed = parseAdminBookingFilters(req.query);
    if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });
    const { filter, page, limit, search } = parsed;
    const pipeline = [
        { $match: filter },
        {
            $lookup: {
                from: userModel.collection.name,
                localField: "customer",
                foreignField: "_id",
                as: "customer"
            }
        },
        { $unwind: { path: "$customer", preserveNullAndEmptyArrays: true } },
        {
            $lookup: {
                from: userModel.collection.name,
                localField: "provider",
                foreignField: "_id",
                as: "provider"
            }
        },
        { $unwind: { path: "$provider", preserveNullAndEmptyArrays: true } },
        ...(search ? [{
            $match: {
                $or: [
                    { bookingNumber: search },
                    { "customer.name": search },
                    { "provider.name": search }
                ]
            }
        }] : []),
        { $sort: { createdAt: -1, _id: -1 } },
        {
            $facet: {
                bookings: [
                    { $skip: (page - 1) * limit },
                    { $limit: limit },
                    {
                        $lookup: {
                            from: serviceModel.collection.name,
                            localField: "service",
                            foreignField: "_id",
                            as: "service"
                        }
                    },
                    { $unwind: { path: "$service", preserveNullAndEmptyArrays: true } },
                    {
                        $lookup: {
                            from: serviceCategoryModel.collection.name,
                            localField: "service.category",
                            foreignField: "_id",
                            as: "serviceCategory"
                        }
                    },
                    {
                        $project: {
                            _id: 1,
                            bookingNumber: 1,
                            status: 1,
                            paymentStatus: 1,
                            amount: 1,
                            scheduledAt: 1,
                            address: 1,
                            createdAt: 1,
                            categorySlug: 1,
                            categoryName: 1,
                            area: 1,
                            customer: { _id: "$customer._id", name: "$customer.name" },
                            provider: { _id: "$provider._id", name: "$provider.name" },
                            service: {
                                title: "$service.title",
                                category: {
                                    name: {
                                        $ifNull: [
                                            { $arrayElemAt: ["$serviceCategory.name", 0] },
                                            "$categoryName"
                                        ]
                                    },
                                    slug: {
                                        $ifNull: [
                                            { $arrayElemAt: ["$serviceCategory.slug", 0] },
                                            "$categorySlug"
                                        ]
                                    }
                                }
                            }
                        }
                    }
                ],
                total: [{ $count: "count" }]
            }
        }
    ];
    const [result] = await bookingModel.aggregate(pipeline);
    const total = result?.total[0]?.count || 0;
    return res.json({
        success: true,
        data: {
            bookings: result?.bookings || [],
            pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
        }
    });
}
