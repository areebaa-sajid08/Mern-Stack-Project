import { useCallback, useEffect, useRef, useState } from "react";
import {
    ArrowRight,
    CalendarDays,
    Check,
    Clock3,
    CreditCard,
    FileText,
    History,
    MapPin,
    MessageCircle,
    RotateCw,
    Star,
    Truck,
    Wallet,
    X
} from "lucide-react";
import { Link } from "react-router-dom";
import { apiRequest, formatDate, formatMoney } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import { useLanguage } from "../context/useLanguage.js";
import {
    buttonDanger,
    buttonOutline,
    buttonPrimary,
    buttonQuiet,
    eyebrow,
    fieldLabel,
    inputClass,
    statusBadgeStyles,
    statusLabels
} from "../lib/ui.js";
import useScrollReveal from "../hooks/useScrollReveal.js";
import { subscribeToSocket } from "../lib/socket.js";
import Modal from "../components/Modal.jsx";
import WalletTopUpDialog from "../components/WalletTopUpDialog.jsx";
import BookingChatPanel from "../components/BookingChatPanel.jsx";

const lifecycleSteps = ["pending", "confirmed", "on_the_way", "in_progress", "completed"];

function getOrCreateIdempotencyKey(keyMap, bookingId) {
    if (!keyMap.has(bookingId)) {
        const key = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        keyMap.set(bookingId, key);
    }
    return keyMap.get(bookingId);
}

export default function BookingsPage({ embedded = false }) {
    const { user, token } = useAuth();
    const { t } = useLanguage();
    const pageRef = useRef(null);
    const paymentKeysRef = useRef(new Map());
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [activeFilter, setActiveFilter] = useState("all");
    const [busyId, setBusyId] = useState("");
    const [notice, setNotice] = useState("");
    const [expandedId, setExpandedId] = useState("");
    const [topUpOpen, setTopUpOpen] = useState(false);
    const [showAddMoney, setShowAddMoney] = useState(false);
    const [liveToast, setLiveToast] = useState("");
    const [highlightedBookingId, setHighlightedBookingId] = useState("");
    const [reasonDialog, setReasonDialog] = useState(null);
    const [reasonText, setReasonText] = useState("");
    const [reviewDialogBooking, setReviewDialogBooking] = useState(null);
    const [reviewRating, setReviewRating] = useState(5);
    const [reviewComment, setReviewComment] = useState("");
    const [submittingReview, setSubmittingReview] = useState(false);
    const [activeChatBooking, setActiveChatBooking] = useState(null);
    const activeChatBookingRef = useRef("");
    const toastTimer = useRef(null);
    const highlightTimer = useRef(null);

    useScrollReveal(pageRef, bookings.map(booking => booking._id).join(","));

    const loadBookings = useCallback(async () => {
        setLoading(true);
        try {
            const result = await apiRequest("/bookings", { token });
            setBookings(result.data?.bookings || []);
            setError("");
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setLoading(false);
        }
    }, [token]);

    const showLiveUpdate = useCallback((message, bookingId) => {
        setLiveToast(message);
        setHighlightedBookingId(bookingId);
        window.clearTimeout(toastTimer.current);
        window.clearTimeout(highlightTimer.current);
        toastTimer.current = window.setTimeout(() => setLiveToast(""), 4200);
        highlightTimer.current = window.setTimeout(() => setHighlightedBookingId(""), 2800);
    }, []);

    const refreshBooking = useCallback(async bookingId => {
        try {
            const result = await apiRequest(`/bookings/${bookingId}`, { token });
            setBookings(current =>
                current.some(booking => booking._id === bookingId)
                    ? current.map(booking => (booking._id === bookingId
                        ? { ...result.data, unreadMessageCount: booking.unreadMessageCount || 0 }
                        : booking))
                    : [{ ...result.data, unreadMessageCount: 0 }, ...current]
            );
        } catch (requestError) {
            setError(requestError.message);
        }
    }, [token]);

    const handleBookingStatus = useCallback(payload => {
        if (!payload?.bookingId) return;
        setBookings(current =>
            current.map(booking =>
                booking._id === payload.bookingId
                    ? { ...booking, status: payload.status, paymentStatus: payload.paymentStatus }
                    : booking
            )
        );
        showLiveUpdate(
            `Booking ${payload.bookingNumber} is now ${statusLabels[payload.status] || payload.status}.`,
            payload.bookingId
        );
        void refreshBooking(payload.bookingId);
    }, [refreshBooking, showLiveUpdate]);

    const clearBookingUnreadCount = useCallback(bookingId => {
        setBookings(current => current.map(booking =>
            booking._id === bookingId ? { ...booking, unreadMessageCount: 0 } : booking
        ));
    }, []);

    const closeBookingChat = useCallback(() => {
        activeChatBookingRef.current = "";
        setActiveChatBooking(null);
    }, []);

    const openBookingChat = useCallback(booking => {
        activeChatBookingRef.current = booking._id;
        setActiveChatBooking(booking);
    }, []);

    const handleNewBooking = useCallback(payload => {
        if (!payload?.bookingId) return;
        const booking = {
            _id: payload.bookingId,
            bookingNumber: payload.bookingNumber,
            service: { title: payload.serviceTitle },
            customer: { name: payload.customerName },
            scheduledAt: payload.scheduledAt,
            address: payload.address,
            amount: payload.amount,
            status: payload.status,
            paymentStatus: payload.paymentStatus
        };
        setActiveFilter("all");
        setBookings(current => [booking, ...current.filter(item => item._id !== booking._id)]);
        showLiveUpdate(`New booking request ${payload.bookingNumber}.`, payload.bookingId);
        void refreshBooking(payload.bookingId);
    }, [refreshBooking, showLiveUpdate]);

    useEffect(() => {
        const timer = window.setTimeout(loadBookings, 0);
        return () => window.clearTimeout(timer);
    }, [loadBookings]);

    useEffect(() => {
        if (!user) return undefined;
        const unsubscribeConnect = subscribeToSocket(token, "connect", () => {
            void loadBookings();
        });
        const unsubscribeStatus = subscribeToSocket(token, "booking:status", handleBookingStatus);
        const unsubscribeNew = subscribeToSocket(token, "booking:new", handleNewBooking);
        const unsubscribeMessages = subscribeToSocket(token, "chat:message", message => {
            const bookingId = String(message.booking);
            setBookings(current => current.map(booking => (
                booking._id === bookingId
                    ? {
                        ...booking,
                        unreadMessageCount: activeChatBookingRef.current === bookingId
                            ? 0
                            : (booking.unreadMessageCount || 0) + 1
                    }
                    : booking
            )));
        });
        return () => {
            unsubscribeConnect();
            unsubscribeStatus();
            unsubscribeNew();
            unsubscribeMessages();
        };
    }, [user, token, loadBookings, handleBookingStatus, handleNewBooking]);

    useEffect(() => () => {
        window.clearTimeout(toastTimer.current);
        window.clearTimeout(highlightTimer.current);
    }, []);

    const filtered = bookings.filter(booking => {
        if (activeFilter === "active") return ["pending", "confirmed", "on_the_way", "in_progress"].includes(booking.status);
        if (activeFilter === "complete") return ["completed", "cancelled", "rejected"].includes(booking.status);
        return true;
    });

    async function executeStatusChange(booking, status, reason) {
        setBusyId(booking._id);
        setNotice("");
        setError("");
        setShowAddMoney(false);
        try {
            await apiRequest(`/bookings/${booking._id}/status`, {
                method: "PATCH",
                token,
                body: JSON.stringify({
                    status,
                    ...(reason ? { reason } : {})
                })
            });
            setNotice(
                status === "cancelled"
                    ? "Booking cancelled. Any completed wallet payment has been refunded."
                    : `Booking updated to ${statusLabels[status] || status}.`
            );
            setReasonDialog(null);
            setReasonText("");
            await loadBookings();
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusyId("");
        }
    }

    function requestStatusChange(booking, status) {
        if (["cancelled", "rejected"].includes(status)) {
            setReasonDialog({ booking, status });
            setReasonText(
                status === "rejected"
                    ? "Unable to accept this request at the requested time"
                    : user.role === "admin"
                        ? "Cancelled by platform administrator"
                        : "Plans changed — cancelled by customer"
            );
            return;
        }
        void executeStatusChange(booking, status);
    }

    async function pay(booking) {
        setBusyId(booking._id);
        setError("");
        setShowAddMoney(false);
        const idempotencyKey = getOrCreateIdempotencyKey(paymentKeysRef.current, booking._id);
        try {
            await apiRequest(`/bookings/${booking._id}/pay`, {
                method: "POST",
                token,
                headers: { "Idempotency-Key": idempotencyKey }
            });
            paymentKeysRef.current.delete(booking._id);
            setNotice("Payment complete. Your provider has been notified.");
            await loadBookings();
        } catch (requestError) {
            if (!/network|timeout|5\d\d/i.test(requestError.message)) {
                paymentKeysRef.current.delete(booking._id);
            }
            setError(requestError.message);
            setShowAddMoney(/insufficient wallet balance|wallet has no funds/i.test(requestError.message));
        } finally {
            setBusyId("");
        }
    }

    function handleTopUpSuccess({ payment }) {
        setError("");
        setShowAddMoney(false);
        setLiveToast(`${formatMoney(payment.amount)} added to your wallet.`);
        window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setLiveToast(""), 3_800);
    }

    async function submitReview(event) {
        event.preventDefault();
        if (!reviewDialogBooking) return;
        setSubmittingReview(true);
        setError("");
        try {
            const result = await apiRequest(`/bookings/${reviewDialogBooking._id}/review`, {
                method: "POST",
                token,
                body: JSON.stringify({
                    rating: reviewRating,
                    comment: reviewComment.trim()
                })
            });
            setBookings(current =>
                current.map(item =>
                    item._id === reviewDialogBooking._id ? { ...item, review: result.data } : item
                )
            );
            setNotice("Thank you! Your review has been published.");
            setReviewDialogBooking(null);
            setReviewRating(5);
            setReviewComment("");
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSubmittingReview(false);
        }
    }

    const localizedStatus = {
        pending: t("statusPending"),
        confirmed: t("statusConfirmed"),
        on_the_way: t("statusOnTheWay"),
        in_progress: t("statusInProgress"),
        completed: t("statusCompleted"),
        cancelled: t("statusCancelled"),
        rejected: t("statusRejected")
    };

    const heading =
        user.role === "provider"
            ? t("bookingRequests")
            : user.role === "admin"
                ? t("allBookings")
                : t("yourBookings");
    const Container = embedded ? "section" : "main";

    return (
        <>
            <Container
                ref={pageRef}
                className={
                    embedded
                        ? "min-w-0 space-y-5 pt-4"
                        : "mx-auto min-h-[calc(100dvh-var(--site-header-height))] w-full max-w-[1200px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-14"
                }
            >
                {liveToast && (
                    <div
                        className="fixed inset-x-4 bottom-4 z-50 mx-auto flex w-full max-w-[390px] items-start gap-3 rounded-2xl border border-line bg-[var(--bg-surface)] px-4 py-3.5 text-sm font-semibold text-ink shadow-[var(--shadow-elevated)]"
                        role="status"
                        aria-live="polite"
                    >
                        <span className="grid size-6 flex-none place-items-center rounded-full bg-brand-soft text-brand">
                            <Check size={14} />
                        </span>
                        <span className="min-w-0 flex-1 break-words text-xs leading-relaxed">{liveToast}</span>
                        <button
                            type="button"
                            className="grid size-7 flex-none place-items-center rounded-lg text-ink-muted hover:text-ink"
                            onClick={() => setLiveToast("")}
                            aria-label="Dismiss update"
                        >
                            <X size={14} />
                        </button>
                    </div>
                )}

                {!embedded && (
                    <div data-reveal="left" className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
                        <div className="min-w-0">
                            <span className={eyebrow}>{t("bookingsEyebrow")}</span>
                            <h1 className="mb-1 mt-2 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl lg:text-4xl">
                                {heading}
                                <span className="text-accent">.</span>
                            </h1>
                            <p className="mb-0 text-sm text-ink-secondary">
                                {t("bookingsSubtitle")}
                            </p>
                        </div>
                        <Link to="/" className={buttonPrimary}>
                            <span>{t("exploreServices")}</span>
                            <ArrowRight size={16} className="rtl:rotate-180" />
                        </Link>
                    </div>
                )}

                {notice && (
                    <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-[#b7e2c7] bg-[#e9f9ef] p-3.5 text-xs font-medium text-[#156936] dark:border-[#1f4d31] dark:bg-[#112a1b] dark:text-[#6ee79d]">
                        <Check size={16} className="flex-none" />
                        <span className="flex-1">{notice}</span>
                        <button type="button" className="grid size-7 place-items-center" onClick={() => setNotice("")} aria-label="Dismiss message">
                            <X size={15} />
                        </button>
                    </div>
                )}

                {error && (
                    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-[#f0c6c0] bg-[#fdf0ee] p-3.5 text-xs font-medium text-[#9e2c1f] dark:border-[#5d2621] dark:bg-[#2d1412] dark:text-[#fca5a5]">
                        <span className="min-w-0 flex-1 break-words">{error}</span>
                        {showAddMoney && (
                            <button
                                className="inline-flex min-h-9 flex-none items-center gap-2 rounded-lg bg-brand px-3.5 text-xs font-bold text-white"
                                type="button"
                                onClick={() => setTopUpOpen(true)}
                            >
                                Add funds
                            </button>
                        )}
                        <button onClick={loadBookings} aria-label="Retry" className="grid size-9 flex-none place-items-center rounded-lg hover:bg-black/5">
                            <RotateCw size={15} />
                        </button>
                    </div>
                )}

                <div className="mb-5 flex min-w-0 flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="scrollbar-hint flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-[var(--bg-subtle)] p-1">
                        {[
                            ["all", t("filterAll")],
                            ["active", t("filterActive")],
                            ["complete", t("filterPast")]
                        ].map(([value, label]) => (
                            <button
                                type="button"
                                key={value}
                                className={`min-h-9 flex-none whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition ${
                                    activeFilter === value
                                        ? "bg-[var(--bg-surface)] text-ink shadow-sm"
                                        : "text-ink-muted hover:text-ink"
                                }`}
                                onClick={() => setActiveFilter(value)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    <span className="text-xs font-semibold text-ink-muted tabular-nums">
                        {filtered.length} {filtered.length === 1 ? "booking" : "bookings"}
                    </span>
                </div>

                {loading ? (
                    <div className="flex min-h-56 items-center justify-center gap-3 text-sm text-ink-muted">
                        <span className="size-5 animate-spin rounded-full border-2 border-line-strong border-t-brand" />
                        Loading bookings…
                    </div>
                ) : filtered.length ? (
                    <div className="grid gap-4">
                        {filtered.map((booking, index) => {
                            const otherPerson = user.role === "provider" ? booking.customer : booking.provider;
                            const canRespond = (user.role === "provider" || user.role === "admin") && booking.status === "pending";
                            const nextStatus =
                                (user.role === "provider" || user.role === "admin") && booking.status === "confirmed"
                                    ? "on_the_way"
                                    : (user.role === "provider" || user.role === "admin") && booking.status === "on_the_way"
                                        ? "in_progress"
                                        : (user.role === "provider" || user.role === "admin") && booking.status === "in_progress"
                                            ? "completed"
                                            : null;
                            const actionLabels = {
                                on_the_way: "On the way",
                                in_progress: "Start job",
                                completed: "Mark complete"
                            };
                            const canCancel =
                                (user.role === "customer" && ["pending", "confirmed"].includes(booking.status)) ||
                                (user.role === "admin" && ["pending", "confirmed", "on_the_way", "in_progress"].includes(booking.status));
                            const canPay =
                                user.role === "customer" &&
                                booking.paymentStatus === "unpaid" &&
                                !["cancelled", "rejected"].includes(booking.status);
                            const canChat = [
                                "confirmed",
                                "on_the_way",
                                "in_progress",
                                "completed",
                                "cancelled",
                                "rejected"
                            ].includes(booking.status);
                            const currentStepIndex = lifecycleSteps.indexOf(booking.status);

                            return (
                                <article
                                    data-reveal={index % 2 === 0 ? "left" : "right"}
                                    className={`surface-card grid min-w-0 gap-5 rounded-2xl p-5 transition-all duration-300 sm:grid-cols-[minmax(0,1fr)_235px] sm:p-6 ${
                                        highlightedBookingId === booking._id ? "ring-2 ring-brand shadow-[var(--shadow-elevated)]" : ""
                                    }`}
                                    key={booking._id}
                                >
                                    <div className="min-w-0">
                                        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                                            <span
                                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                                    statusBadgeStyles[booking.status] || statusBadgeStyles.pending
                                                }`}
                                            >
                                                {localizedStatus[booking.status] || statusLabels[booking.status] || booking.status}
                                            </span>
                                            <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-medium text-ink-secondary">
                                                {booking.bookingNumber}
                                            </span>
                                        </div>

                                        <h2 className="mb-1 mt-3 break-words font-display text-lg font-bold text-ink">
                                            {booking.service?.title || "Service booking"}
                                        </h2>
                                        <p className="mb-3 text-xs text-ink-muted">
                                            {user.role === "provider" ? "Customer: " : "Professional: "}
                                            <strong className="font-semibold text-ink-secondary">
                                                {otherPerson?.name || "Sahulat member"}
                                            </strong>
                                        </p>

                                        {/* Lifecycle Stepper */}
                                        {currentStepIndex >= 0 && (
                                            <div className="mb-4 grid grid-cols-5 gap-1.5 rounded-xl bg-[var(--bg-muted)] p-2.5">
                                                {lifecycleSteps.map((step, stepIdx) => {
                                                    const reached = stepIdx <= currentStepIndex;
                                                    return (
                                                        <div key={step} className="grid gap-1">
                                                            <div
                                                                className={`h-1.5 rounded-full transition ${
                                                                    reached ? "bg-brand" : "bg-line-strong"
                                                                }`}
                                                            />
                                                            <span
                                                                className={`truncate text-[10px] font-semibold ${
                                                                    reached ? "text-ink" : "text-ink-muted"
                                                                }`}
                                                            >
                                                                {localizedStatus[step] || statusLabels[step]}
                                                            </span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        <div className="flex min-w-0 flex-col gap-2 text-xs text-ink-secondary sm:flex-row sm:flex-wrap sm:gap-5">
                                            <span className="inline-flex min-w-0 items-center gap-1.5">
                                                <CalendarDays size={15} className="flex-none text-brand" />
                                                {formatDate(booking.scheduledAt)}
                                            </span>
                                            <span className="inline-flex min-w-0 items-start gap-1.5 break-words [overflow-wrap:anywhere]">
                                                <MapPin size={15} className="mt-0.5 flex-none text-accent" />
                                                {booking.address}
                                            </span>
                                        </div>

                                        {booking.notes && (
                                            <p className="mb-0 mt-3 rounded-xl border border-line bg-[var(--bg-muted)] px-3 py-2 text-xs italic leading-relaxed text-ink-secondary">
                                                “{booking.notes}”
                                            </p>
                                        )}

                                        {booking.statusHistory?.length > 0 && (
                                            <button
                                                type="button"
                                                className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-bold text-brand hover:bg-brand-soft"
                                                onClick={() => setExpandedId(current => (current === booking._id ? "" : booking._id))}
                                            >
                                                <History size={14} />
                                                {expandedId === booking._id ? "Hide history" : `Status history (${booking.statusHistory.length})`}
                                            </button>
                                        )}

                                        {expandedId === booking._id && (
                                            <ol className="mt-3 grid gap-2.5 border-s-2 border-line-strong ps-4">
                                                {booking.statusHistory.map((entry, idx) => (
                                                    <li
                                                        className="relative grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 text-xs"
                                                        key={`${entry.to}-${entry.changedAt || idx}`}
                                                    >
                                                        <span className="absolute -start-[21px] top-1 size-2.5 rounded-full border-2 border-brand bg-[var(--bg-surface)]" />
                                                        <strong className="break-words text-ink">
                                                            {statusLabels[entry.to] || entry.to}
                                                        </strong>
                                                        <time className="whitespace-nowrap text-[11px] text-ink-muted">
                                                            {formatDate(entry.changedAt)}
                                                        </time>
                                                        {entry.reason && (
                                                            <small className="col-span-2 break-words text-xs text-ink-secondary">
                                                                {entry.reason}
                                                            </small>
                                                        )}
                                                    </li>
                                                ))}
                                            </ol>
                                        )}
                                    </div>

                                    <div className="flex flex-col items-start justify-between border-t border-line pt-4 sm:items-end sm:border-s sm:border-t-0 sm:ps-5 sm:pt-0">
                                        <div className="sm:text-end">
                                            <span className="block font-display text-xl font-extrabold text-ink tabular-nums">
                                                {formatMoney(booking.amount)}
                                            </span>
                                            <span
                                                className={`mt-1 inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${
                                                    booking.paymentStatus === "paid"
                                                        ? "bg-brand-soft text-brand"
                                                        : booking.paymentStatus === "refunded"
                                                            ? "bg-accent-soft text-accent-deep"
                                                            : "bg-[var(--bg-subtle)] text-ink-muted"
                                                }`}
                                            >
                                                {booking.paymentStatus === "paid"
                                                    ? "Paid"
                                                    : booking.paymentStatus === "refunded"
                                                        ? "Refunded"
                                                        : "Unpaid"}
                                            </span>
                                        </div>

                                        <div className="mt-4 grid w-full grid-cols-1 gap-2 sm:flex sm:w-full sm:flex-col sm:items-stretch">
                                            {canChat && (
                                                <button
                                                    type="button"
                                                    className={`${buttonOutline} relative w-full px-3 text-xs`}
                                                    onClick={() => openBookingChat(booking)}
                                                >
                                                    <MessageCircle size={15} /> Chat
                                                    {booking.unreadMessageCount > 0 && (
                                                        <span className="ms-auto inline-flex min-w-5 items-center justify-center rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-white">
                                                            {booking.unreadMessageCount > 99 ? "99+" : booking.unreadMessageCount}
                                                        </span>
                                                    )}
                                                </button>
                                            )}
                                            {canRespond && (
                                                <>
                                                    <button
                                                        type="button"
                                                        className={`${buttonPrimary} w-full px-3 text-xs`}
                                                        disabled={busyId === booking._id}
                                                        onClick={() => requestStatusChange(booking, "confirmed")}
                                                    >
                                                        <Check size={15} /> Accept
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className={`${buttonDanger} w-full px-3`}
                                                        disabled={busyId === booking._id}
                                                        onClick={() => requestStatusChange(booking, "rejected")}
                                                    >
                                                        <X size={15} /> Decline
                                                    </button>
                                                </>
                                            )}

                                            {nextStatus && (
                                                <button
                                                    type="button"
                                                    className={`${buttonPrimary} w-full px-3 text-xs`}
                                                    disabled={busyId === booking._id}
                                                    onClick={() => requestStatusChange(booking, nextStatus)}
                                                >
                                                    {nextStatus === "on_the_way" ? <Truck size={15} /> : <Check size={15} />}
                                                    {actionLabels[nextStatus]}
                                                </button>
                                            )}

                                            {canPay && (
                                                <button
                                                    type="button"
                                                    className={`${buttonOutline} w-full px-3 text-xs`}
                                                    disabled={busyId === booking._id}
                                                    onClick={() => pay(booking)}
                                                >
                                                    <CreditCard size={15} />
                                                    {busyId === booking._id ? "Processing…" : "Pay with wallet"}
                                                </button>
                                            )}

                                            {canCancel && (
                                                <button
                                                    type="button"
                                                    className={`${buttonQuiet} w-full px-3`}
                                                    disabled={busyId === booking._id}
                                                    onClick={() => requestStatusChange(booking, "cancelled")}
                                                >
                                                    Cancel booking
                                                </button>
                                            )}

                                            {booking.paymentStatus === "unpaid" && user.role === "customer" && !["cancelled", "rejected"].includes(booking.status) && (
                                                <Link
                                                    to="/wallet"
                                                    className="inline-flex min-h-9 items-center justify-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-brand"
                                                >
                                                    <Wallet size={13} /> Check wallet
                                                </Link>
                                            )}

                                            {["paid", "refunded"].includes(booking.paymentStatus) && (
                                                <Link
                                                    to={`/bookings/${booking._id}/receipt`}
                                                    className={`${buttonOutline} w-full px-3 text-xs`}
                                                >
                                                    <FileText size={14} /> {t("viewReceipt")}
                                                </Link>
                                            )}

                                            {user.role === "customer" && booking.status === "completed" && !booking.review && (
                                                <button
                                                    type="button"
                                                    className={`${buttonPrimary} w-full px-3 text-xs`}
                                                    onClick={() => {
                                                        setReviewDialogBooking(booking);
                                                        setReviewRating(5);
                                                        setReviewComment("");
                                                    }}
                                                >
                                                    <Star size={14} /> {t("writeReview")}
                                                </button>
                                            )}

                                            {booking.review && (
                                                <span className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#fef7e2] px-3 py-2 text-xs font-bold text-[#8a5508] dark:bg-[#2c220e] dark:text-[#fbbf24]">
                                                    <Star size={13} className="fill-current" />
                                                    {booking.review.rating}.0 · {t("reviewedLabel")}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                ) : (
                    <div data-reveal="scale" className="surface-card grid min-h-[290px] content-center justify-items-center rounded-2xl border-dashed p-8 text-center">
                        <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand">
                            <Clock3 size={23} />
                        </span>
                        <h2 className="mb-2 font-display text-lg font-bold text-ink">Nothing on the list yet.</h2>
                        <p className="mb-5 max-w-md text-xs leading-relaxed text-ink-secondary">
                            {user.role === "provider"
                                ? "New booking requests will appear here automatically."
                                : "When you book a service, all status updates and payment actions will appear here."}
                        </p>
                        <Link to="/" className={buttonPrimary}>
                            Explore services <ArrowRight size={16} />
                        </Link>
                    </div>
                )}
            </Container>

            {reasonDialog && (
                <Modal
                    title={reasonDialog.status === "rejected" ? "Decline booking request" : "Cancel booking"}
                    eyebrow={reasonDialog.booking.bookingNumber}
                    onClose={() => !busyId && setReasonDialog(null)}
                >
                    <form
                        className="grid gap-4"
                        onSubmit={event => {
                            event.preventDefault();
                            if (!reasonText.trim()) return;
                            void executeStatusChange(reasonDialog.booking, reasonDialog.status, reasonText.trim());
                        }}
                    >
                        <label className={fieldLabel}>
                            Reason
                            <textarea
                                className={`${inputClass} min-h-24 py-3`}
                                value={reasonText}
                                onChange={event => setReasonText(event.target.value)}
                                maxLength={500}
                                required
                                placeholder="Provide a clear reason for the status history"
                            />
                        </label>
                        {reasonDialog.booking.paymentStatus === "paid" && (
                            <p className="m-0 rounded-xl border border-line bg-brand-soft/60 p-3 text-xs text-ink-secondary">
                                This booking was paid by wallet. Cancelling or declining will automatically refund{" "}
                                <strong className="text-ink">{formatMoney(reasonDialog.booking.amount)}</strong> to the customer’s wallet.
                            </p>
                        )}
                        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                            <button type="button" className={buttonQuiet} onClick={() => setReasonDialog(null)} disabled={Boolean(busyId)}>
                                Keep booking
                            </button>
                            <button type="submit" className={buttonDanger} disabled={Boolean(busyId) || !reasonText.trim()}>
                                {busyId ? "Updating…" : reasonDialog.status === "rejected" ? "Confirm decline" : "Confirm cancel"}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {reviewDialogBooking && (
                <Modal
                    title={t("writeReview")}
                    eyebrow={reviewDialogBooking.bookingNumber}
                    onClose={() => !submittingReview && setReviewDialogBooking(null)}
                >
                    <form className="grid gap-4" onSubmit={submitReview}>
                        <div className="grid gap-2">
                            <span className="text-xs font-semibold text-ink-secondary">{t("yourRating")}</span>
                            <div className="flex items-center gap-2">
                                {[1, 2, 3, 4, 5].map(stars => (
                                    <button
                                        type="button"
                                        key={stars}
                                        onClick={() => setReviewRating(stars)}
                                        aria-label={`${stars} stars`}
                                        className={`grid size-11 place-items-center rounded-xl border transition ${
                                            stars <= reviewRating
                                                ? "border-[#f59e0b] bg-[#fef7e2] text-[#b45309] dark:bg-[#2c220e] dark:text-[#fbbf24]"
                                                : "border-line bg-[var(--bg-surface)] text-ink-muted"
                                        }`}
                                    >
                                        <Star size={18} className={stars <= reviewRating ? "fill-current" : ""} />
                                    </button>
                                ))}
                            </div>
                        </div>

                        <label className={fieldLabel}>
                            {t("reviewComment")}
                            <textarea
                                className={`${inputClass} min-h-24 py-3`}
                                value={reviewComment}
                                onChange={event => setReviewComment(event.target.value)}
                                maxLength={1500}
                                placeholder="How was the service quality, punctuality, and professionalism?"
                            />
                        </label>

                        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                            <button
                                type="button"
                                className={buttonQuiet}
                                onClick={() => setReviewDialogBooking(null)}
                                disabled={submittingReview}
                            >
                                Cancel
                            </button>
                            <button type="submit" className={buttonPrimary} disabled={submittingReview}>
                                {submittingReview ? "Submitting…" : t("submitReview")}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {topUpOpen && (
                <WalletTopUpDialog
                    token={token}
                    onClose={() => setTopUpOpen(false)}
                    onSuccess={handleTopUpSuccess}
                />
            )}
            {activeChatBooking && (
                <BookingChatPanel
                    key={activeChatBooking._id}
                    booking={bookings.find(booking => booking._id === activeChatBooking._id) || activeChatBooking}
                    user={user}
                    token={token}
                    onClose={closeBookingChat}
                    onRead={clearBookingUnreadCount}
                />
            )}
        </>
    );
}
