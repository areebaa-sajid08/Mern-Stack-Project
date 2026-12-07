import bookingModel from "../models/bookings.model.js";

const statusLabels = {
    pending: "Pending",
    confirmed: "Confirmed",
    on_the_way: "On the way",
    in_progress: "In progress",
    completed: "Completed",
    cancelled: "Cancelled",
    rejected: "Rejected"
};

function getStatusLabel(status) {
    return statusLabels[status] || "Unknown";
}

export async function getPublicBookingTracking(req, res) {
    const { token } = req.params;
    if (!/^[a-f0-9]{24}$/.test(token)) {
        return res.status(400).json({ success: false, message: "Invalid tracking token" });
    }

    const booking = await bookingModel.findOne({ publicTrackingToken: token })
        .select("bookingNumber status service scheduledAt area categoryName statusHistory provider")
        .populate({
            path: "service",
            select: "title category location",
            populate: { path: "category", select: "name" }
        })
        .populate("provider", "name providerProfile.verificationStatus")
        .lean();
    if (!booking || !booking.service || !booking.provider) {
        return res.status(404).json({ success: false, message: "Tracking link not found" });
    }

    const timeline = (booking.statusHistory || []).map(entry => ({
        status: getStatusLabel(entry.to),
        changedAt: entry.changedAt
    }));
    const providerFirstName = booking.provider.name?.trim().split(/\s+/)[0] || "Provider";

    return res.json({
        success: true,
        data: {
            bookingNumber: booking.bookingNumber,
            status: getStatusLabel(booking.status),
            serviceTitle: booking.service.title,
            categoryName: booking.categoryName || booking.service.category?.name || "Service",
            area: booking.area || booking.service.location || null,
            scheduledAt: booking.scheduledAt,
            provider: {
                firstName: providerFirstName,
                verified: booking.provider.providerProfile?.verificationStatus === "verified"
            },
            timeline
        }
    });
}
