import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, CalendarDays, Check, Clock3, CreditCard, FileText, History, MapPin, RotateCw, Truck, Wallet, X } from "lucide-react";
import { Link } from "react-router-dom";
import { apiRequest, formatDate, formatMoney } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import { buttonOutline, buttonPrimary, buttonQuiet, eyebrow } from "../lib/ui.js";
import useScrollReveal from "../hooks/useScrollReveal.js";
import { subscribeToSocket } from "../lib/socket.js";
import WalletTopUpDialog from "../components/WalletTopUpDialog.jsx";

const statusNames = {
    pending: "Requested",
    confirmed: "Accepted",
    on_the_way: "On the way",
    in_progress: "In progress",
    completed: "Completed",
    cancelled: "Cancelled",
    rejected: "Declined"
};
const statusStyles = {
    pending: "border-[#f1e3ba] bg-[#fbf5e4] text-[#906a23]",
    confirmed: "border-[#d7e8d6] bg-[#edf6e9] text-[#42774f]",
    on_the_way: "border-[#f4dfc6] bg-[#fbf2e7] text-[#9a6a37]",
    in_progress: "border-[#d7e3ed] bg-[#eef4f8] text-[#4d718b]",
    completed: "border-[#d8e6df] bg-[#eaf4ef] text-[#3d7158]",
    cancelled: "border-[#efdbd5] bg-[#fbefeb] text-[#a05c4c]",
    rejected: "border-[#efdbd5] bg-[#fbefeb] text-[#a05c4c]"
};

function getIdempotencyKey() {
    return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function BookingsPage({ embedded = false }) {
    const { user, token } = useAuth();
    const pageRef = useRef(null);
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
        toastTimer.current = window.setTimeout(() => setLiveToast(""), 3800);
        highlightTimer.current = window.setTimeout(() => setHighlightedBookingId(""), 2600);
    }, []);

    const refreshBooking = useCallback(async bookingId => {
        try {
            const result = await apiRequest(`/bookings/${bookingId}`, { token });
            setBookings(current => current.some(booking => booking._id === bookingId)
                ? current.map(booking => booking._id === bookingId ? result.data : booking)
                : [result.data, ...current]);
        } catch (requestError) {
            setError(requestError.message);
        }
    }, [token]);

    const handleBookingStatus = useCallback(payload => {
        if (!payload?.bookingId) return;
        setBookings(current => current.map(booking => booking._id === payload.bookingId
            ? { ...booking, status: payload.status, paymentStatus: payload.paymentStatus }
            : booking));
        showLiveUpdate(
            `Booking ${payload.bookingNumber} is now ${statusNames[payload.status] || payload.status}.`,
            payload.bookingId
        );
        void refreshBooking(payload.bookingId);
    }, [refreshBooking, showLiveUpdate]);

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
        const unsubscribeConnect = subscribeToSocket(token, "connect", () => { void loadBookings(); });
        const unsubscribeStatus = subscribeToSocket(token, "booking:status", handleBookingStatus);
        const unsubscribeNew = subscribeToSocket(token, "booking:new", handleNewBooking);
        return () => {
            unsubscribeConnect();
            unsubscribeStatus();
            unsubscribeNew();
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

    async function changeStatus(booking, status) {
        setBusyId(booking._id);
        setNotice("");
        setShowAddMoney(false);
        try {
            await apiRequest(`/bookings/${booking._id}/status`, {
                method: "PATCH",
                token,
                body: JSON.stringify({
                    status,
                    ...(["cancelled", "rejected"].includes(status) ? { reason: status === "rejected" ? "Unable to accept this request" : "Cancelled by customer" } : {})
                })
            });
            setNotice(status === "cancelled" ? "Booking cancelled. Any completed wallet payment has been returned." : `Booking ${statusNames[status] || status}.`);
            await loadBookings();
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusyId("");
        }
    }

    async function pay(booking) {
        setBusyId(booking._id);
        setError("");
        setShowAddMoney(false);
        try {
            await apiRequest(`/bookings/${booking._id}/pay`, {
                method: "POST",
                token,
                headers: { "Idempotency-Key": getIdempotencyKey() }
            });
            setNotice("Payment complete. Your provider has been notified.");
            await loadBookings();
        } catch (requestError) {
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

    const heading = user.role === "provider" ? "Booking requests" : user.role === "admin" ? "All bookings" : "Your bookings";

    const Container = embedded ? "section" : "main";

    return (
        <>
        <Container ref={pageRef} className={embedded ? "min-w-0 space-y-4 pt-5" : "mx-auto min-h-[calc(100dvh-var(--site-header-height))] w-full max-w-[1184px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-16"}>
            {liveToast && <div className="fixed inset-x-4 bottom-4 z-50 mx-auto flex w-full max-w-[380px] items-start gap-2 rounded-xl border border-[#dce9d9] bg-white px-4 py-3 text-sm font-semibold text-brand-dark shadow-xl" role="status" aria-live="polite"><Check size={16} className="mt-1 flex-none text-brand" /><span className="min-w-0 break-words">{liveToast}</span><button type="button" className="ml-1 size-11 flex-none text-[#7b8980]" onClick={() => setLiveToast("")} aria-label="Dismiss update"><X size={14} /></button></div>}
            {!embedded && <div data-reveal="left" className="mb-8 flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-end">
                <div className="min-w-0"><span className={eyebrow}>Your Sahulat activity</span><h1 className="mb-1 mt-2 font-display text-2xl font-bold tracking-tight text-[#20342a] sm:text-3xl lg:text-4xl">{heading}<span className="text-accent">.</span></h1><p className="mb-0 text-sm text-[#879189]">Keep track of every little thing getting taken care of.</p></div>
                <Link to="/" className={buttonPrimary}><span>Explore services</span><ArrowRight size={16} /></Link>
            </div>}
            {notice && <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#dce9d9] bg-[#eff7eb] p-3 text-xs text-[#43724c]"><Check size={17} />{notice}<button type="button" className="ml-auto" onClick={() => setNotice("")} aria-label="Dismiss message"><X size={15} /></button></div>}
            {error && <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-[#f0d7d0] bg-[#fcf0ed] p-3 text-sm text-[#a44f42]"><span className="min-w-0 flex-1 break-words">{error}</span>{showAddMoney && <button className="inline-flex min-h-11 flex-none items-center gap-2 rounded-lg bg-brand px-4 text-sm font-bold text-white" type="button" onClick={() => setTopUpOpen(true)}>Add money</button>}<button onClick={loadBookings} aria-label="Retry" className="grid size-11 flex-none place-items-center"><RotateCw size={15} /></button></div>}
            <div className="mb-4 flex min-w-0 flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                <div className="scrollbar-hint flex max-w-full gap-1 overflow-x-auto rounded-lg border border-[#e8ebe4] bg-[#f3f4ef] p-1">
                    {[["all", "All bookings"], ["active", "In progress"], ["complete", "Past"]].map(([value, label]) => <button key={value} className={`flex-none whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold ${activeFilter === value ? "bg-white text-[#2f513c] shadow-sm" : "text-[#7d8981]"}`} onClick={() => setActiveFilter(value)}>{label}</button>)}
                </div>
                <span className="text-xs text-[#87918a]">{filtered.length} {filtered.length === 1 ? "booking" : "bookings"}</span>
            </div>
            {loading ? <div className="flex min-h-56 items-center justify-center gap-3 text-xs text-[#88948b]"><span className="size-[17px] animate-spin rounded-full border-2 border-[#dfe7dd] border-t-[#50785b]" />Loading your bookings…</div> : filtered.length ? (
                <div className="grid gap-3">
                    {filtered.map((booking, index) => {
                        const otherPerson = user.role === "provider" ? booking.customer : booking.provider;
                        const canRespond = user.role === "provider" && booking.status === "pending";
                        const providerNextStatus = user.role === "provider" && booking.status === "confirmed"
                            ? "on_the_way"
                            : user.role === "provider" && booking.status === "on_the_way"
                                ? "in_progress"
                                : user.role === "provider" && booking.status === "in_progress"
                                    ? "completed"
                                    : null;
                        const providerActionLabels = {
                            on_the_way: "On my way",
                            in_progress: "Start job",
                            completed: "Mark complete"
                        };
                        const canCancel = user.role === "customer" && ["pending", "confirmed"].includes(booking.status);
                        return (
                            <article data-reveal={index % 2 === 0 ? "left" : "right"} className={`grid min-w-0 gap-4 rounded-xl border border-[#e7e9e2] bg-white p-4 transition-all duration-500 sm:gap-5 sm:grid-cols-[minmax(0,1fr)_210px] sm:p-6 ${highlightedBookingId === booking._id ? "ring-2 ring-brand/40 shadow-lg shadow-brand/10" : ""}`} key={booking._id}>
                                <div className="min-w-0">
                                    <div className="flex min-w-0 flex-wrap items-center gap-2"><span className={`inline-flex w-max items-center rounded-full border px-2 py-1 text-xs font-bold ${statusStyles[booking.status] || statusStyles.pending}`}>{statusNames[booking.status] || booking.status}</span><span className="break-all text-xs text-[#a0aaa2]">{booking.bookingNumber}</span></div>
                                    <h2 className="mb-1 mt-3 break-words font-display text-[17px] font-bold text-[#2c4034]">{booking.service?.title || "Service booking"}</h2>
                                    <p className="mb-3 text-xs text-[#87928a]">{user.role === "provider" ? "Requested by" : "Your professional"} <strong className="text-[#53645a]">{otherPerson?.name || "Sahulat member"}</strong></p>
                                    <div className="flex min-w-0 flex-col gap-2 text-xs leading-relaxed text-[#7b8980] sm:flex-row sm:flex-wrap sm:gap-4"><span className="inline-flex min-w-0 items-start gap-1.5"><CalendarDays size={15} className="flex-none text-[#91a192]" />{formatDate(booking.scheduledAt)}</span><span className="inline-flex min-w-0 items-start gap-1.5 break-words [overflow-wrap:anywhere]"><MapPin size={15} className="flex-none text-[#91a192]" />{booking.address}</span></div>
                                    {booking.notes && <p className="mb-0 mt-3 break-words text-xs italic leading-relaxed text-[#859087] [overflow-wrap:anywhere]">“{booking.notes}”</p>}
                                    {booking.statusHistory?.length > 0 && <button className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#68816d] hover:text-[#2f5e3b]" onClick={() => setExpandedId(current => current === booking._id ? "" : booking._id)}><History size={14} /> {expandedId === booking._id ? "Hide activity" : "View activity"}</button>}
                                    {expandedId === booking._id && <ol className="mt-3 grid gap-2 border-l border-[#e2e8de] pl-3">{booking.statusHistory.map((entry, index) => <li className="relative grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 text-xs" key={`${entry.to}-${entry.changedAt || index}`}><span className="absolute -left-[17px] top-1 size-2 rounded-full border-2 border-[#82a17c] bg-white" /><strong className="break-words text-[#566a5c]">{statusNames[entry.to] || entry.to}</strong><time className="whitespace-nowrap text-xs text-[#a2aaa3]">{formatDate(entry.changedAt)}</time>{entry.reason && <small className="col-span-2 break-words text-xs text-[#8c978e]">{entry.reason}</small>}</li>)}</ol>}
                                </div>
                                <div className="flex flex-col items-start border-t border-[#eef0eb] pt-3 sm:items-end sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
                                    <span className="font-display text-[19px] font-bold text-[#244632]">{formatMoney(booking.amount)}</span>
                                    <span className={`mt-1 text-xs ${booking.paymentStatus === "paid" ? "text-brand" : booking.paymentStatus === "refunded" ? "text-[#5c7e88]" : "text-[#9a8b64]"}`}>{booking.paymentStatus === "paid" ? "Paid" : booking.paymentStatus === "refunded" ? "Refunded" : "Not paid"}</span>
                                    <div className="mt-4 grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:justify-end">
                                        {canRespond && <>
                                            <button className={`${buttonPrimary} w-full px-3 sm:w-auto`} disabled={busyId === booking._id} onClick={() => changeStatus(booking, "confirmed")}><Check size={15} /> Accept</button>
                                            <button className={`${buttonQuiet} w-full px-3 sm:w-auto`} disabled={busyId === booking._id} onClick={() => changeStatus(booking, "rejected")}><X size={15} /> Decline</button>
                                        </>}
                                        {providerNextStatus && <button className={`${buttonPrimary} w-full px-3 sm:w-auto`} disabled={busyId === booking._id} onClick={() => changeStatus(booking, providerNextStatus)}>{providerNextStatus === "on_the_way" ? <Truck size={15} /> : <Check size={15} />}{providerActionLabels[providerNextStatus]}</button>}
                                        {canCancel && <button className={`${buttonQuiet} w-full px-3 sm:w-auto`} disabled={busyId === booking._id} onClick={() => changeStatus(booking, "cancelled")}>Cancel booking</button>}
                                        {user.role === "customer" && booking.paymentStatus === "unpaid" && !["cancelled", "rejected", "completed"].includes(booking.status) && (
                                            <button className={`${buttonOutline} w-full px-3 sm:w-auto`} disabled={busyId === booking._id} onClick={() => pay(booking)}><CreditCard size={15} /> Pay with wallet</button>
                                        )}
                                        {booking.paymentStatus === "unpaid" && user.role === "customer" && (
                                            <Link to="/wallet" className="mt-1 inline-flex items-center gap-1 text-xs text-[#7c8c80] hover:text-brand"><Wallet size={14} /> Check wallet balance</Link>
                                        )}
                                        {["paid", "refunded"].includes(booking.paymentStatus) && (
                                            <Link to={`/bookings/${booking._id}/receipt`} className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-[#d9dfd8] px-3 text-xs font-bold text-brand hover:bg-brand-soft sm:w-auto"><FileText size={14} /> View receipt</Link>
                                        )}
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>
            ) : (
                <div data-reveal="scale" className="grid min-h-[290px] justify-items-center content-center rounded-2xl border border-dashed border-[#dce2d8] bg-white/50 p-8 text-center"><span className="mb-3 grid size-12 place-items-center rounded-2xl bg-[#e9f0e2] text-[#4e745b]"><Clock3 size={24} /></span><h2 className="mb-2 font-display text-[17px] font-bold text-[#2a3d32]">Nothing on the list yet.</h2><p className="mb-4 max-w-md text-xs leading-relaxed text-[#859087]">{user.role === "provider" ? "New booking requests will show up here." : "When you book a service, all the details will be waiting here."}</p><Link to="/" className={buttonPrimary}>Find your first service <ArrowRight size={16} /></Link></div>
            )}
        </Container>
        {topUpOpen && <WalletTopUpDialog token={token} onClose={() => setTopUpOpen(false)} onSuccess={handleTopUpSuccess} />}
        </>
    );
}
