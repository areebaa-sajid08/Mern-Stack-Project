import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Bell, Menu, Moon, Sun, X } from "lucide-react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import { useLanguage } from "../context/useLanguage.js";
import { useTheme } from "../context/useTheme.js";
import { subscribeToSocket } from "../lib/socket.js";
import NotificationsMenu from "./NotificationsMenu.jsx";

const workspacePaths = {
    customer: ["/bookings", "/wallet"],
    provider: ["/provider"],
    admin: ["/admin"]
};

export default function SiteHeader() {
    const { user, token, signOut } = useAuth();
    const { language, setLanguage, t } = useLanguage();
    const { theme, setTheme } = useTheme();
    const [menuOpen, setMenuOpen] = useState(false);
    const [notificationsOpen, setNotificationsOpen] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const [notificationError, setNotificationError] = useState("");
    const [liveNotification, setLiveNotification] = useState(null);
    const notificationToastTimer = useRef(null);
    const navigate = useNavigate();
    const location = useLocation();

    useEffect(() => {
        const frame = window.requestAnimationFrame(() => {
            setMenuOpen(false);
            setNotificationsOpen(false);
        });
        return () => window.cancelAnimationFrame(frame);
    }, [location.pathname]);

    useEffect(() => {
        if (!menuOpen && !notificationsOpen) return undefined;
        function closeOnEscape(event) {
            if (event.key === "Escape") {
                setMenuOpen(false);
                setNotificationsOpen(false);
            }
        }
        window.addEventListener("keydown", closeOnEscape);
        return () => window.removeEventListener("keydown", closeOnEscape);
    }, [menuOpen, notificationsOpen]);

    const loadUnreadCount = useCallback(async () => {
        if (!user) {
            setUnreadCount(0);
            return;
        }
        try {
            const result = await apiRequest("/notifications", { token });
            setUnreadCount(result.data?.unreadCount || 0);
            setNotificationError("");
        } catch (error) {
            setNotificationError(error.message);
        }
    }, [token, user]);

    useEffect(() => {
        if (!user) return undefined;
        const initial = window.setTimeout(loadUnreadCount, 0);
        const interval = window.setInterval(loadUnreadCount, 45_000);
        return () => {
            window.clearTimeout(initial);
            window.clearInterval(interval);
        };
    }, [loadUnreadCount, user]);

    useEffect(() => {
        if (!user) return undefined;

        const unsubscribe = subscribeToSocket(token, "notification:new", notification => {
            if (!notification) return;
            if (!notification.isRead) setUnreadCount(count => count + 1);
            setLiveNotification(notification);
            window.clearTimeout(notificationToastTimer.current);
            notificationToastTimer.current = window.setTimeout(() => setLiveNotification(null), 5000);
        });

        return () => {
            unsubscribe();
            window.clearTimeout(notificationToastTimer.current);
        };
    }, [token, user]);

    async function handleSignOut() {
        setMenuOpen(false);
        window.clearTimeout(notificationToastTimer.current);
        setLiveNotification(null);
        try {
            await signOut();
            navigate("/");
        } catch (error) {
            console.error(error);
        }
    }

    const workspaceLink = user ? workspacePaths[user.role]?.[0] : null;

    return (
        <>
        <header className="sticky top-0 z-30 min-h-16 border-b border-[#e6e9e1]/90 bg-[#fbfaf6]/95 backdrop-blur-xl lg:min-h-[4.5rem]">
            <div className="relative mx-auto flex min-h-16 w-full max-w-[1264px] items-center justify-between px-4 sm:px-6 lg:min-h-[4.5rem] lg:px-8">
                <Link to="/" className="flex min-w-0 items-center gap-1 font-display text-lg font-extrabold tracking-[-1px] text-brand-dark sm:gap-2 sm:text-[21px]" aria-label="Sahulat home">
                    <span className="grid size-7 flex-none place-items-center rounded-[10px_10px_10px_3px] bg-accent-soft font-display text-[22px] leading-none sm:size-8">s</span>
                    <span>Sahulat<span className="text-accent">.</span></span>
                </Link>

                <nav
                    id="primary-navigation"
                    className={`absolute inset-x-0 top-full z-40 grid overflow-y-auto overscroll-contain border-b border-[#e6e9e1] bg-[#fbfaf6] px-4 pb-4 shadow-lg transition-[max-height,opacity,visibility] duration-200 sm:px-6 lg:pointer-events-auto lg:visible lg:static lg:flex lg:max-h-none lg:items-center lg:gap-6 lg:overflow-visible lg:border-0 lg:bg-transparent lg:px-0 lg:pb-0 lg:opacity-100 lg:shadow-none xl:gap-9 ${menuOpen ? "visible max-h-[calc(100dvh-var(--site-header-height))] opacity-100" : "invisible pointer-events-none max-h-0 opacity-0 lg:pointer-events-auto lg:visible lg:opacity-100"}`}
                >
                    <NavLink to="/" onClick={() => setMenuOpen(false)} className={({ isActive }) => `inline-flex min-h-11 items-center py-2 text-sm font-semibold transition-colors lg:min-h-0 lg:py-0 ${isActive ? "text-brand" : "text-[#65716a] hover:text-brand"}`}>{t("explore")}</NavLink>
                    <a href="/#how-it-works" onClick={() => setMenuOpen(false)} className="inline-flex min-h-11 items-center py-2 text-sm font-semibold text-[#65716a] transition-colors hover:text-brand lg:min-h-0 lg:py-0">{t("howItWorks")}</a>
                    {user && workspaceLink && (
                        <NavLink to={workspaceLink} onClick={() => setMenuOpen(false)} className={({ isActive }) => `inline-flex min-h-11 items-center py-2 text-sm font-semibold transition-colors lg:min-h-0 lg:py-0 ${isActive ? "text-brand" : "text-[#65716a] hover:text-brand"}`}>
                            {user.role === "provider" ? t("myWorkspace") : user.role === "admin" ? t("admin") : t("myBookings")}
                        </NavLink>
                    )}
                    {user?.role === "customer" && <NavLink to="/wallet" onClick={() => setMenuOpen(false)} className={({ isActive }) => `inline-flex min-h-11 items-center py-2 text-sm font-semibold transition-colors lg:min-h-0 lg:py-0 ${isActive ? "text-brand" : "text-[#65716a] hover:text-brand"}`}>{t("wallet")}</NavLink>}
                    {!user && <Link to="/login" onClick={() => setMenuOpen(false)} className="inline-flex min-h-11 items-center py-2 text-sm font-semibold text-[#65716a] hover:text-brand lg:hidden">{t("signIn")}</Link>}
                    {!user && <Link to="/login?mode=register" onClick={() => setMenuOpen(false)} className="inline-flex min-h-11 items-center py-2 text-sm font-semibold text-brand hover:text-brand-hover lg:hidden">{t("getStarted")}</Link>}
                    <button
                        type="button"
                        className="inline-flex min-h-11 items-center gap-2 border-t border-[#e6e9e1] pt-3 text-left text-sm font-semibold text-brand lg:hidden"
                        onClick={() => setLanguage(language === "en" ? "ur" : "en")}
                        aria-label={t("switchLanguage")}
                    >
                        {language === "en" ? "اردو" : "English"}
                    </button>
                    {user && <button type="button" className="inline-flex min-h-11 items-center py-2 text-left text-sm font-bold text-[#a45b4b] lg:hidden" onClick={handleSignOut}>{t("signOut")}</button>}
                </nav>

                <div className="flex flex-none items-center gap-0 lg:gap-2 xl:gap-4">
                    <button
                        type="button"
                        className="grid size-11 flex-none place-items-center rounded-lg border border-[#e6e9e2] bg-white text-brand hover:bg-[#f4f8f2]"
                        onClick={() => setTheme(theme === "light" ? "dark" : "light")}
                        aria-label={t(theme === "light" ? "switchToDark" : "switchToLight")}
                        title={t(theme === "light" ? "switchToDark" : "switchToLight")}
                        aria-pressed={theme === "dark"}
                    >
                        {theme === "light" ? <Moon size={17} /> : <Sun size={17} />}
                    </button>
                    <button
                        type="button"
                        className="hidden min-h-11 flex-none rounded-lg border border-[#e6e9e2] bg-white px-2.5 text-xs font-bold text-brand hover:bg-[#f4f8f2] lg:inline-flex lg:items-center"
                        onClick={() => setLanguage(language === "en" ? "ur" : "en")}
                        aria-label={t("switchLanguage")}
                        title={t("switchLanguage")}
                    >
                        {language === "en" ? "اردو" : "English"}
                    </button>
                    {user ? (
                        <>
                            <div className="relative">
                                <button
                                    className="relative grid size-11 flex-none place-items-center rounded-full border border-[#e6e9e2] bg-white text-[#42534a] hover:bg-[#f4f8f2]"
                                    aria-label={notificationError ? `${t("notifications")} unavailable` : t("notifications")}
                                    title={notificationError || t("notifications")}
                                    aria-expanded={notificationsOpen}
                                    onClick={() => setNotificationsOpen(open => !open)}
                                >
                                    <Bell size={19} />
                                    {unreadCount > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-h-[17px] min-w-[17px] place-items-center rounded-full border-2 border-[#fbfaf6] bg-accent-deep px-1 text-xs font-bold leading-none text-white">{unreadCount > 9 ? "9+" : unreadCount}</span>}
                                </button>
                                {notificationsOpen && <NotificationsMenu onClose={() => setNotificationsOpen(false)} />}
                            </div>
                            <Link to={workspaceLink || "/"} aria-label={user.name || t("myWorkspace")} className="flex size-11 flex-none items-center justify-center gap-2 rounded-full border border-[#e8eae4] bg-white sm:w-auto sm:justify-start sm:py-[3px] sm:pl-[3px] sm:pr-2">
                                <span className="grid size-[29px] place-items-center rounded-full bg-[#dcebcf] text-xs font-bold text-[#174537]">{user.name?.slice(0, 1).toUpperCase()}</span>
                                <span className="hidden max-w-[100px] truncate text-xs font-bold text-[#394840] lg:block">{user.name?.split(" ")[0]}</span>
                            </Link>
                            <button type="button" className="hidden min-h-11 text-sm font-bold text-brand hover:text-brand lg:block" onClick={handleSignOut}>{t("signOut")}</button>
                        </>
                    ) : (
                        <>
                            <Link to="/login" className="hidden min-h-11 items-center text-sm font-bold text-brand hover:text-brand lg:inline-flex">{t("signIn")}</Link>
                            <Link to="/login?mode=register" aria-label={t("getStarted")} className="hidden min-h-11 items-center justify-center gap-2 rounded-lg bg-brand-dark px-3 text-sm font-bold text-white transition hover:bg-brand-hover lg:inline-flex">
                                <span className="hidden sm:inline">{t("getStarted")}</span> <ArrowUpRight size={16} />
                            </Link>
                        </>
                    )}
                    <button type="button" className="grid size-11 flex-none place-items-center rounded-full border border-[#e6e9e2] bg-white text-[#42534a] lg:hidden" onClick={() => setMenuOpen(open => !open)} aria-label="Toggle navigation" aria-expanded={menuOpen} aria-controls="primary-navigation">
                        {menuOpen ? <X size={21} /> : <Menu size={21} />}
                    </button>
                </div>
            </div>
        </header>
        {liveNotification && (
            <div className="fixed inset-x-4 top-[calc(var(--site-header-height)+.75rem)] z-[70] mx-auto flex w-full max-w-[360px] items-start gap-3 rounded-xl border border-[#dce8d9] bg-white p-4 shadow-[0_16px_45px_rgba(27,45,35,.18)]" role="status" aria-live="polite">
                <span className="mt-1 size-2 flex-none rounded-full bg-accent" />
                <div className="min-w-0 flex-1">
                    <strong className="text-xs text-[#2e4035]">{liveNotification.title || t("newNotification")}</strong>
                    <p className="mb-0 mt-1 text-xs leading-relaxed text-[#7b877f]">{liveNotification.message}</p>
                </div>
                <button className="grid size-7 flex-none place-items-center rounded-full text-[#718078] hover:bg-[#f4f8f2]" onClick={() => setLiveNotification(null)} aria-label={t("closeNotifications")}>
                    <X size={15} />
                </button>
            </div>
        )}
        </>
    );
}
