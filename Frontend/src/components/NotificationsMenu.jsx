import { useCallback, useEffect, useState } from "react";
import { Check, CheckCheck, X } from "lucide-react";
import { apiRequest, formatDate } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import { useLanguage } from "../context/useLanguage.js";
import { subscribeToSocket } from "../lib/socket.js";

export default function NotificationsMenu({ onClose }) {
    const { user, token } = useAuth();
    const { t } = useLanguage();
    const [notifications, setNotifications] = useState([]);
    const [error, setError] = useState("");

    const loadNotifications = useCallback(async () => {
        try {
            const result = await apiRequest("/notifications", { token });
            setNotifications(result.data?.notifications || []);
            setError("");
        } catch (loadError) {
            setError(loadError.message);
        }
    }, [token]);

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
            setNotifications(current => [notification, ...current.filter(item => item._id !== notification._id)].slice(0, 50));
        });
    }, [token, user]);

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

    return (
        <div className="fixed inset-x-2 top-[calc(var(--site-header-height)+.5rem)] z-40 mx-auto w-[min(355px,calc(100dvw-1rem))] overflow-hidden rounded-xl border border-[#e7e9e3] bg-white shadow-[0_20px_55px_rgba(27,45,35,.16)] md:absolute md:inset-x-auto md:[inset-inline-end:0] md:top-[calc(100%+.75rem)] md:mx-0 md:w-[355px]">
            <div className="flex items-start justify-between border-b border-[#eff0ec] px-4 py-4">
                <div className="grid min-w-0 gap-1"><strong className="font-display text-sm text-[#2e4035]">{t("notifications")}</strong><span className="break-words text-xs text-[#8d9990]">{t("notificationSubtitle")}</span></div>
                <button type="button" className="grid size-11 flex-none place-items-center rounded-full border border-[#e6e9e2] text-[#42534a] hover:bg-[#f4f8f2]" onClick={onClose} aria-label={t("closeNotifications")}><X size={16} /></button>
            </div>
            {error && <p className="break-words px-4 py-2 text-xs text-[#a5473d]">{error}</p>}
            {!error && notifications.length === 0 && <div className="p-6 text-center text-xs text-[#919b94]">{t("allCaughtUp")}</div>}
            <div className="max-h-[min(55dvh,24rem)] overflow-y-auto overscroll-contain">
                {notifications.slice(0, 6).map(notification => (
                    <article className={`flex items-start gap-2.5 border-b border-[#f1f2ee] px-4 py-3 ${notification.isRead ? "" : "bg-[#f9fbf6]"}`} key={notification._id}>
                        <span className={`mt-1 h-[7px] w-[7px] flex-none rounded-full ${notification.isRead ? "bg-[#e3e7e1]" : "bg-[#9bb197]"}`} />
                        <div className="min-w-0 flex-1">
                            <strong className="break-words text-xs text-[#38493e]">{notification.title}</strong>
                            <p className="my-1 break-words text-xs leading-relaxed text-[#7b877f]">{notification.message}</p>
                            <time className="text-xs text-[#a0aaa2]">{formatDate(notification.createdAt, { dateStyle: "medium" })}</time>
                        </div>
                        {!notification.isRead && (
                            <button type="button" className="grid size-11 flex-none place-items-center rounded-full border border-[#e6e9e2] text-[#42534a] hover:bg-[#f4f8f2]" aria-label={t("markAsRead")} onClick={() => markRead(notification._id)}>
                                <Check size={15} />
                            </button>
                        )}
                    </article>
                ))}
            </div>
            {notifications.some(item => !item.isRead) && (
                <button type="button" className="flex min-h-11 w-full items-center justify-center gap-2 p-3 text-xs font-bold text-[#41674e] hover:bg-[#f7faf4]" onClick={markAllRead}><CheckCheck size={15} /> {t("markAllAsRead")}</button>
            )}
        </div>
    );
}
