import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Bell, Globe, LogOut, Menu, Moon, Sun, X } from "lucide-react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import { useLanguage } from "../context/useLanguage.js";
import { useTheme } from "../context/useTheme.js";
import { subscribeToSocket } from "../lib/socket.js";
import BrandLogo from "./BrandLogo.jsx";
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
    const navLinkClass = ({ isActive }) =>
        `inline-flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-semibold transition lg:min-h-9 lg:py-1.5 ${
            isActive
                ? "bg-brand-soft text-brand"
                : "text-ink-secondary hover:bg-[var(--bg-subtle)] hover:text-ink"
        }`;

    return (
        <>
            <header className="sticky top-0 z-30 min-h-[var(--site-header-height)] border-b border-line bg-[var(--bg-canvas)]/90 backdrop-blur-xl">
                <div className="relative mx-auto flex min-h-[var(--site-header-height)] w-full max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
                    <Link to="/" className="flex min-w-0 items-center" aria-label="Sahulat home">
                        <BrandLogo />
                    </Link>

                    <nav
                        id="primary-navigation"
                        className={`absolute inset-x-0 top-full z-40 grid gap-1 overflow-y-auto overscroll-contain border-b border-line bg-[var(--bg-surface)] px-4 py-3 shadow-[var(--shadow-elevated)] transition-[max-height,opacity,visibility] duration-200 sm:px-6 lg:pointer-events-auto lg:visible lg:static lg:flex lg:max-h-none lg:items-center lg:gap-1 lg:overflow-visible lg:border-0 lg:bg-transparent lg:p-0 lg:opacity-100 lg:shadow-none ${
                            menuOpen
                                ? "visible max-h-[calc(100dvh-var(--site-header-height))] opacity-100"
                                : "invisible pointer-events-none max-h-0 opacity-0 lg:pointer-events-auto lg:visible lg:opacity-100"
                        }`}
                    >
                        <NavLink to="/" onClick={() => setMenuOpen(false)} className={navLinkClass}>
                            {t("explore")}
                        </NavLink>
                        <a
                            href="/#how-it-works"
                            onClick={() => setMenuOpen(false)}
                            className="inline-flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-semibold text-ink-secondary transition hover:bg-[var(--bg-subtle)] hover:text-ink lg:min-h-9 lg:py-1.5"
                        >
                            {t("howItWorks")}
                        </a>
                        {user && workspaceLink && (
                            <NavLink to={workspaceLink} onClick={() => setMenuOpen(false)} className={navLinkClass}>
                                {user.role === "provider" ? t("myWorkspace") : user.role === "admin" ? t("admin") : t("myBookings")}
                            </NavLink>
                        )}
                        {user?.role === "customer" && (
                            <NavLink to="/wallet" onClick={() => setMenuOpen(false)} className={navLinkClass}>
                                {t("wallet")}
                            </NavLink>
                        )}
                        {user?.role === "admin" && (
                            <NavLink to="/bookings" onClick={() => setMenuOpen(false)} className={navLinkClass}>
                                {t("myBookings")}
                            </NavLink>
                        )}
                        {!user && (
                            <Link
                                to="/login"
                                onClick={() => setMenuOpen(false)}
                                className="inline-flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-semibold text-ink-secondary hover:text-brand lg:hidden"
                            >
                                {t("signIn")}
                            </Link>
                        )}
                        {!user && (
                            <Link
                                to="/login?mode=register"
                                onClick={() => setMenuOpen(false)}
                                className="inline-flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-bold text-brand lg:hidden"
                            >
                                {t("getStarted")}
                            </Link>
                        )}
                        <div className="mt-1 flex items-center justify-between border-t border-line pt-2 lg:hidden">
                            <button
                                type="button"
                                className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-brand"
                                onClick={() => setLanguage(language === "en" ? "ur" : "en")}
                                aria-label={t("switchLanguage")}
                            >
                                <Globe size={16} />
                                {language === "en" ? "اردو" : "English"}
                            </button>
                            {user && (
                                <button
                                    type="button"
                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-[#b93829] dark:text-[#f38b7d]"
                                    onClick={handleSignOut}
                                >
                                    <LogOut size={16} />
                                    {t("signOut")}
                                </button>
                            )}
                        </div>
                    </nav>

                    <div className="flex flex-none items-center gap-2">
                        <button
                            type="button"
                            className="grid size-10 flex-none place-items-center rounded-xl border border-line bg-[var(--bg-surface)] text-ink-secondary transition hover:border-line-strong hover:text-ink"
                            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
                            aria-label={t(theme === "light" ? "switchToDark" : "switchToLight")}
                            title={t(theme === "light" ? "switchToDark" : "switchToLight")}
                            aria-pressed={theme === "dark"}
                        >
                            {theme === "light" ? <Moon size={17} /> : <Sun size={17} />}
                        </button>
                        <button
                            type="button"
                            className="hidden min-h-10 flex-none items-center gap-1.5 rounded-xl border border-line bg-[var(--bg-surface)] px-3 text-xs font-bold text-ink-secondary transition hover:border-line-strong hover:text-ink lg:inline-flex"
                            onClick={() => setLanguage(language === "en" ? "ur" : "en")}
                            aria-label={t("switchLanguage")}
                            title={t("switchLanguage")}
                        >
                            <Globe size={14} className="text-brand" />
                            {language === "en" ? "اردو" : "English"}
                        </button>

                        {user ? (
                            <>
                                <div className="relative">
                                    <button
                                        type="button"
                                        className="relative grid size-10 flex-none place-items-center rounded-xl border border-line bg-[var(--bg-surface)] text-ink-secondary transition hover:border-line-strong hover:text-ink"
                                        aria-label={notificationError ? `${t("notifications")} unavailable` : t("notifications")}
                                        title={notificationError || t("notifications")}
                                        aria-expanded={notificationsOpen}
                                        onClick={() => setNotificationsOpen(open => !open)}
                                    >
                                        <Bell size={18} />
                                        {unreadCount > 0 && (
                                            <span className="absolute -end-1 -top-1 grid min-h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-[var(--bg-canvas)] bg-accent px-1 text-[10px] font-bold leading-none text-white tabular-nums">
                                                {unreadCount > 9 ? "9+" : unreadCount}
                                            </span>
                                        )}
                                    </button>
                                    {notificationsOpen && (
                                        <NotificationsMenu
                                            onClose={() => setNotificationsOpen(false)}
                                            onUnreadCountChange={setUnreadCount}
                                        />
                                    )}
                                </div>

                                <Link
                                    to={workspaceLink || "/"}
                                    aria-label={user.name || t("myWorkspace")}
                                    className="flex h-10 flex-none items-center gap-2 rounded-xl border border-line bg-[var(--bg-surface)] p-1.5 transition hover:border-line-strong sm:pe-3"
                                >
                                    <span className="grid size-7 place-items-center rounded-lg bg-brand text-xs font-bold text-white">
                                        {user.name?.slice(0, 1).toUpperCase()}
                                    </span>
                                    <span className="hidden max-w-[100px] truncate text-xs font-semibold text-ink sm:block">
                                        {user.name?.split(" ")[0]}
                                    </span>
                                    <span className="hidden rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted xl:inline-block">
                                        {user.role}
                                    </span>
                                </Link>

                                <button
                                    type="button"
                                    className="hidden min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-ink-secondary transition hover:bg-[var(--bg-subtle)] hover:text-ink lg:inline-flex"
                                    onClick={handleSignOut}
                                >
                                    <LogOut size={15} />
                                    {t("signOut")}
                                </button>
                            </>
                        ) : (
                            <>
                                <Link
                                    to="/login"
                                    className="hidden min-h-10 items-center rounded-xl px-3.5 text-sm font-semibold text-ink-secondary transition hover:text-ink lg:inline-flex"
                                >
                                    {t("signIn")}
                                </Link>
                                <Link
                                    to="/login?mode=register"
                                    aria-label={t("getStarted")}
                                    className="hidden min-h-10 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-hover lg:inline-flex"
                                >
                                    <span>{t("getStarted")}</span>
                                    <ArrowUpRight size={16} />
                                </Link>
                            </>
                        )}

                        <button
                            type="button"
                            className="grid size-10 flex-none place-items-center rounded-xl border border-line bg-[var(--bg-surface)] text-ink-secondary lg:hidden"
                            onClick={() => setMenuOpen(open => !open)}
                            aria-label="Toggle navigation"
                            aria-expanded={menuOpen}
                            aria-controls="primary-navigation"
                        >
                            {menuOpen ? <X size={20} /> : <Menu size={20} />}
                        </button>
                    </div>
                </div>
            </header>

            {liveNotification && (
                <div
                    className="fixed inset-x-4 top-[calc(var(--site-header-height)+.75rem)] z-[70] mx-auto flex w-full max-w-[370px] items-start gap-3 rounded-2xl border border-line bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-elevated)]"
                    role="status"
                    aria-live="polite"
                >
                    <span className="mt-1.5 size-2.5 flex-none rounded-full bg-accent ring-4 ring-accent/20" />
                    <div className="min-w-0 flex-1">
                        <strong className="block text-xs font-bold text-ink">{liveNotification.title || t("newNotification")}</strong>
                        <p className="mb-0 mt-1 text-xs leading-relaxed text-ink-secondary">{liveNotification.message}</p>
                    </div>
                    <button
                        type="button"
                        className="grid size-7 flex-none place-items-center rounded-lg text-ink-muted hover:bg-[var(--bg-subtle)] hover:text-ink"
                        onClick={() => setLiveNotification(null)}
                        aria-label={t("closeNotifications")}
                    >
                        <X size={15} />
                    </button>
                </div>
            )}
        </>
    );
}
