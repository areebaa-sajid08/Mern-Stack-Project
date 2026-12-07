import { useCallback, useEffect, useState } from "react";
import { Check, CheckCheck, BellOff, X } from "lucide-react";
import { apiRequest, formatDate } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import { useLanguage } from "../context/useLanguage.js";
import { subscribeToSocket } from "../lib/socket.js";

export default function NotificationsMenu({ onClose, onUnreadCountChange }) {
    const { user, token } = useAuth();
    const { t } = useLanguage();
    const [notifications, setNotifications] = useState([]);
    const [error, setError] = useState("");
    const [showAll, setShowAll] = useState(false);

    const loadNotifications = useCallback(async () => {
        try {
            const result = await apiRequest("/notifications", { token });
            const items = result.data?.notifications || [];
            setNotifications(items);
            onUnreadCountChange?.(result.data?.unreadCount ?? items.filter(item => !item.isRead).length);
            setError("");
        } catch (loadError) {
            setError(loadError.message);
        }
    }, [onUnreadCountChange, token]);

    useEffect(() => {
        const initialLoad = window.setTimeout(loadNotifications, 0);
        const timer = window.setInterval(loadNotifications, 45_000);
        return () => {
            window.clearTimeout(initialLoad);
            window.clearInterval(timer);
        };
    }, [loadNotifications]);

    useEffect(() => {
        if (!user) return undefined;
        return subscribeToSocket(token, "notification:new", notification => {
            setNotifications(current => {
                const updated = [notification, ...current.filter(item => item._id !== notification._id)].slice(0, 50);
                onUnreadCountChange?.(updated.filter(item => !item.isRead).length);
                return updated;
            });
        });
    }, [onUnreadCountChange, token, user]);

    async function markAllRead() {
        try {
            await apiRequest("/notifications/read-all", { method: "PATCH", token });
            await loadNotifications();
        } catch (loadError) {
            setError(loadError.message);
        }
    }

    async function markRead(id) {
        try {
            await apiRequest(`/notifications/${id}/read`, { method: "PATCH", token });
            await loadNotifications();
        } catch (loadError) {
            setError(loadError.message);
        }
    }

    const visibleNotifications = showAll ? notifications : notifications.slice(0, 8);

    return (
        <div className="fixed inset-x-2 top-[calc(var(--site-header-height)+.5rem)] z-40 mx-auto w-[min(370px,calc(100dvw-1rem))] overflow-hidden rounded-2xl border border-line bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)] md:absolute md:inset-x-auto md:[inset-inline-end:0] md:top-[calc(100%+.65rem)] md:mx-0 md:w-[375px]">
            <div className="flex items-start justify-between border-b border-line px-4 py-3.5">
                <div className="grid min-w-0 gap-0.5">
                    <strong className="font-display text-sm font-bold text-ink">{t("notifications")}</strong>
                    <span className="break-words text-xs text-ink-muted">{t("notificationSubtitle")}</span>
                </div>
                <button
                    type="button"
                    className="grid size-9 flex-none place-items-center rounded-xl border border-line bg-[var(--bg-muted)] text-ink-secondary transition hover:text-ink"
                    onClick={onClose}
                    aria-label={t("closeNotifications")}
                >
                    <X size={16} />
                </button>
            </div>
            {error && <p className="m-0 break-words bg-[#fdf0ee] px-4 py-2 text-xs text-[#9e2c1f] dark:bg-[#2d1412] dark:text-[#fca5a5]">{error}</p>}
            {!error && notifications.length === 0 && (
                <div className="grid justify-items-center gap-2 p-8 text-center">
                    <span className="grid size-10 place-items-center rounded-xl bg-[var(--bg-subtle)] text-ink-muted">
                        <BellOff size={18} />
                    </span>
                    <span className="text-xs font-medium text-ink-muted">{t("allCaughtUp")}</span>
                </div>
            )}
            <div className="scrollbar-hint max-h-[min(55dvh,25rem)] overflow-y-auto overscroll-contain">
                {visibleNotifications.map(notification => (
                    <article
                        className={`flex items-start gap-3 border-b border-line px-4 py-3 transition last:border-b-0 ${
                            notification.isRead ? "bg-[var(--bg-surface)]" : "bg-brand-soft/45"
                        }`}
                        key={notification._id}
                    >
                        <span
                            className={`mt-1.5 size-2 flex-none rounded-full ${
                                notification.isRead ? "bg-line-strong" : "bg-accent"
                            }`}
                        />
                        <div className="min-w-0 flex-1">
                            <strong className="block break-words text-xs font-semibold text-ink">{notification.title}</strong>
                            <p className="my-1 break-words text-xs leading-relaxed text-ink-secondary">{notification.message}</p>
                            <time className="text-[11px] text-ink-muted">{formatDate(notification.createdAt, { dateStyle: "medium", timeStyle: "short" })}</time>
                        </div>
                        {!notification.isRead && (
                            <button
                                type="button"
                                className="grid size-9 flex-none place-items-center rounded-xl border border-line bg-[var(--bg-surface)] text-brand transition hover:bg-brand-soft"
                                aria-label={t("markAsRead")}
                                title={t("markAsRead")}
                                onClick={() => markRead(notification._id)}
                            >
                                <Check size={15} />
                            </button>
                        )}
                    </article>
                ))}
            </div>
            {(notifications.length > 8 || notifications.some(item => !item.isRead)) && (
                <div className="flex items-center justify-between gap-2 border-t border-line bg-[var(--bg-muted)] px-3 py-2">
                    {notifications.length > 8 ? (
                        <button
                            type="button"
                            className="min-h-9 rounded-lg px-2.5 text-xs font-semibold text-ink-secondary transition hover:text-ink"
                            onClick={() => setShowAll(value => !value)}
                        >
                            {showAll ? "Show fewer" : `Show all (${notifications.length})`}
                        </button>
                    ) : <span />}
                    {notifications.some(item => !item.isRead) && (
                        <button
                            type="button"
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-brand transition hover:bg-brand-soft"
                            onClick={markAllRead}
                        >
                            <CheckCheck size={15} /> {t("markAllAsRead")}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
