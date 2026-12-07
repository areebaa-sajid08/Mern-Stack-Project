import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, Send } from "lucide-react";
import { apiRequest, formatDate } from "../lib/api.js";
import { subscribeToSocket } from "../lib/socket.js";
import Modal from "./Modal.jsx";

const openStatuses = new Set(["confirmed", "on_the_way", "in_progress"]);

function mergeMessages(...groups) {
    const byId = new Map();
    for (const message of groups.flat()) {
        byId.set(String(message._id), message);
    }
    return [...byId.values()].sort((first, second) => {
        const timeDifference = new Date(first.createdAt).getTime() - new Date(second.createdAt).getTime();
        return timeDifference || String(first._id).localeCompare(String(second._id));
    });
}

function messageTime(value) {
    return formatDate(value, { hour: "numeric", minute: "2-digit" });
}

export default function BookingChatPanel({ booking, user, token, onClose, onRead }) {
    const [messages, setMessages] = useState([]);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [sending, setSending] = useState(false);
    const [text, setText] = useState("");
    const [error, setError] = useState("");
    const messageListRef = useRef(null);
    const previousScrollHeight = useRef(0);
    const preserveScroll = useRef(false);
    const chatOpen = openStatuses.has(booking.status);
    const canSend = chatOpen && ["customer", "provider"].includes(user.role);

    useEffect(() => {
        let active = true;
        apiRequest(`/bookings/${booking._id}/messages?page=1&limit=50`, { token })
            .then(async result => {
                if (!active) return;
                setMessages(current => mergeMessages(current, result.data?.messages || []));
                setPage(1);
                setTotalPages(result.data?.pagination?.totalPages || 1);
                if (user.role !== "admin") {
                    try {
                        await apiRequest(`/bookings/${booking._id}/messages/read`, { method: "PATCH", token });
                        onRead(booking._id);
                    } catch (readError) {
                        if (active) setError(readError.message);
                    }
                }
            })
            .catch(requestError => {
                if (active) setError(requestError.message);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [booking._id, onRead, token, user.role]);

    useEffect(() => subscribeToSocket(token, "chat:message", message => {
        if (String(message.booking) !== String(booking._id)) return;
        setMessages(current => mergeMessages(current, [message]));
        if (user.role !== "admin") {
            apiRequest(`/bookings/${booking._id}/messages/read`, { method: "PATCH", token })
                .then(() => onRead(booking._id))
                .catch(readError => setError(readError.message));
        }
    }), [booking._id, onRead, token, user.role]);

    useEffect(() => {
        const container = messageListRef.current;
        if (!container) return;
        if (preserveScroll.current) {
            container.scrollTop = container.scrollHeight - previousScrollHeight.current;
            preserveScroll.current = false;
        } else {
            container.scrollTop = container.scrollHeight;
        }
    }, [messages]);

    const loadOlderMessages = useCallback(async () => {
        if (loadingOlder || page >= totalPages) return;
        setLoadingOlder(true);
        setError("");
        try {
            const nextPage = page + 1;
            const result = await apiRequest(
                `/bookings/${booking._id}/messages?page=${nextPage}&limit=50`,
                { token }
            );
            previousScrollHeight.current = messageListRef.current?.scrollHeight || 0;
            preserveScroll.current = true;
            setMessages(current => mergeMessages(result.data?.messages || [], current));
            setPage(nextPage);
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setLoadingOlder(false);
        }
    }, [booking._id, loadingOlder, page, token, totalPages]);

    async function sendMessage(event) {
        event.preventDefault();
        const messageText = text.trim();
        if (!messageText || sending || !canSend) return;
        setSending(true);
        setError("");
        try {
            const result = await apiRequest(`/bookings/${booking._id}/messages`, {
                method: "POST",
                token,
                body: JSON.stringify({ text: messageText })
            });
            setMessages(current => mergeMessages(current, [result.data]));
            setText("");
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSending(false);
        }
    }

    return (
        <Modal
            title="Booking chat"
            eyebrow={booking.bookingNumber}
            onClose={onClose}
            size="modal-wide"
        >
            <div className="grid min-h-0 gap-3">
                <div className="flex items-center gap-2 rounded-xl border border-line bg-[var(--bg-muted)] px-3 py-2.5">
                    <MessageCircle size={16} className="flex-none text-brand" />
                    <p className="m-0 min-w-0 flex-1 truncate text-xs text-ink-secondary">
                        {booking.service?.title || "Service booking"}
                    </p>
                    {!chatOpen && user.role !== "admin" && (
                        <span className="flex-none text-[11px] font-semibold text-ink-muted">Read-only</span>
                    )}
                </div>

                {error && (
                    <p role="alert" className="m-0 break-words rounded-xl border border-[#f2c4bd] bg-[#fdf0ee] px-3 py-2 text-xs text-[#9e2c1f] dark:border-[#7f3028] dark:bg-[#2d1412] dark:text-[#fca5a5]">
                        {error}
                    </p>
                )}

                <div
                    ref={messageListRef}
                    className="flex max-h-[min(48dvh,26rem)] min-h-56 flex-col gap-3 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-[var(--bg-muted)] p-3 sm:p-4"
                    aria-live="polite"
                    aria-label="Booking messages"
                >
                    {totalPages > page && (
                        <button
                            type="button"
                            className="mx-auto min-h-9 rounded-lg px-3 text-xs font-semibold text-brand hover:bg-brand-soft disabled:opacity-60"
                            onClick={loadOlderMessages}
                            disabled={loadingOlder}
                        >
                            {loadingOlder ? "Loading…" : "Load older messages"}
                        </button>
                    )}
                    {loading ? (
                        <div className="flex flex-1 items-center justify-center gap-2 text-xs text-ink-muted">
                            <span className="size-4 animate-spin rounded-full border-2 border-line-strong border-t-brand" />
                            Loading messages…
                        </div>
                    ) : messages.length === 0 ? (
                        <div className="grid flex-1 place-content-center justify-items-center gap-2 text-center">
                            <MessageCircle size={21} className="text-ink-muted" />
                            <p className="m-0 text-xs text-ink-muted">No messages yet. Start the conversation.</p>
                        </div>
                    ) : messages.map(message => {
                        const mine = message.senderRole === user.role;
                        return (
                            <div
                                key={message._id}
                                className={`flex w-full ${mine ? "justify-end" : "justify-start"}`}
                            >
                                <article className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 sm:max-w-[78%] ${
                                    mine
                                        ? "rounded-br-md bg-brand text-white"
                                        : "rounded-bl-md border border-line bg-[var(--bg-surface)] text-ink"
                                }`}>
                                    {!mine && (
                                        <p className="mb-1 text-[10px] font-bold text-brand">
                                            {message.sender?.name || "Sahulat member"}
                                        </p>
                                    )}
                                    <p className="m-0 whitespace-pre-wrap break-words text-sm leading-relaxed">{message.text}</p>
                                    <time className={`mt-1 block text-end text-[10px] ${mine ? "text-white/75" : "text-ink-muted"}`}>
                                        {messageTime(message.createdAt)}
                                    </time>
                                </article>
                            </div>
                        );
                    })}
                    <div aria-hidden="true" />
                </div>

                {!chatOpen && (
                    <p className="m-0 text-xs text-ink-muted">
                        This booking chat is read-only because the booking is no longer active.
                    </p>
                )}
                {user.role === "admin" && (
                    <p className="m-0 text-xs text-ink-muted">Admin view is read-only.</p>
                )}

                <form className="grid gap-2" onSubmit={sendMessage}>
                    <label className="sr-only" htmlFor="booking-chat-message">Write a message</label>
                    <textarea
                        id="booking-chat-message"
                        className="min-h-20 w-full resize-y rounded-xl border border-line-strong bg-[var(--bg-surface)] px-3.5 py-3 text-sm text-ink outline-none transition placeholder:text-ink-muted focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:cursor-not-allowed disabled:opacity-60"
                        value={text}
                        onChange={event => setText(event.target.value)}
                        maxLength={500}
                        disabled={!canSend || sending}
                        placeholder={canSend ? "Write a message…" : "Messaging is unavailable"}
                    />
                    <div className="flex items-center justify-between gap-3">
                        <span className="text-[11px] tabular-nums text-ink-muted">{text.length}/500</span>
                        <button
                            type="submit"
                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-xs font-bold text-white transition hover:bg-brand-deep disabled:cursor-not-allowed disabled:opacity-55"
                            disabled={!canSend || sending || !text.trim()}
                        >
                            {sending
                                ? <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                                : <Send size={14} />}
                            {sending ? "Sending…" : "Send"}
                        </button>
                    </div>
                </form>
            </div>
        </Modal>
    );
}
