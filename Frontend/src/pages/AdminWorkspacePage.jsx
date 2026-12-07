import { useCallback, useEffect, useRef, useState } from "react";
import {
    BadgeCheck,
    Banknote,
    CalendarDays,
    Check,
    ClipboardList,
    CreditCard,
    Download,
    ExternalLink,
    FileText,
    FolderPlus,
    Printer,
    RotateCw,
    Search,
    Users,
    X
} from "lucide-react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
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
    inputWrap,
    statusBadgeStyles,
    statusLabels
} from "../lib/ui.js";
import useScrollReveal from "../hooks/useScrollReveal.js";
import Modal from "../components/Modal.jsx";

const adminTabs = [
    { id: "overview", label: "Overview", icon: ClipboardList },
    { id: "providers", label: "Provider review", icon: BadgeCheck },
    { id: "bookings", label: "Bookings", icon: CalendarDays },
    { id: "catalog", label: "Categories & wallet", icon: FolderPlus }
];

function createCreditIdempotencyKey() {
    return `admin-credit-${globalThis.crypto?.randomUUID?.() || Date.now()}`;
}

function escapeCsvCell(value) {
    const raw = String(value ?? "");
    const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
}

function downloadCsv(filename, headers, rows) {
    const lines = [
        headers.map(escapeCsvCell).join(","),
        ...rows.map(row => row.map(escapeCsvCell).join(","))
    ];
    const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

export default function AdminWorkspacePage() {
    const { token } = useAuth();
    const { t } = useLanguage();
    const pageRef = useRef(null);
    const [tab, setTab] = useState("overview");
    const [stats, setStats] = useState(null);
    const [providers, setProviders] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [bookingFilters, setBookingFilters] = useState({
        status: "",
        category: "",
        area: "",
        q: "",
        from: "",
        to: ""
    });
    const [debouncedBookingSearch, setDebouncedBookingSearch] = useState("");
    const [bookingPage, setBookingPage] = useState(1);
    const [bookingPagination, setBookingPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
    const [bookingsLoading, setBookingsLoading] = useState(false);
    const [bookingsError, setBookingsError] = useState("");
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busyId, setBusyId] = useState("");
    const [rejectModalProvider, setRejectModalProvider] = useState(null);
    const [rejectReason, setRejectReason] = useState("Please submit clear and valid verification documents.");

    // Customer lookup for Admin Wallet Credit
    const [customerQuery, setCustomerQuery] = useState("");
    const [customerResults, setCustomerResults] = useState([]);
    const [searchingCustomers, setSearchingCustomers] = useState(false);

    const {
        register: registerCategory,
        handleSubmit: handleCategorySubmit,
        reset: resetCategory,
        formState: { errors: categoryErrors, isSubmitting: creatingCategory }
    } = useForm({ defaultValues: { name: "", description: "" } });
    const {
        register: registerCredit,
        handleSubmit: handleCreditSubmit,
        setValue: setCreditValue,
        reset: resetCredit,
        formState: { errors: creditErrors, isSubmitting: creditingWallet }
    } = useForm({ defaultValues: { customerId: "", amount: "" } });

    useScrollReveal(pageRef, `${tab}:${providers.map(provider => provider._id).join(",")}:${bookings.map(booking => booking._id).join(",")}`);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [statsResult, providerResult, categoryResult] = await Promise.all([
                apiRequest("/admin/stats", { token }),
                apiRequest("/providers/pending", { token }),
                apiRequest("/categories")
            ]);
            setStats(statsResult.data);
            setProviders(providerResult.data || []);
            setCategories(categoryResult.data || []);
            setError("");
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        const timer = window.setTimeout(loadData, 0);
        return () => window.clearTimeout(timer);
    }, [loadData]);

    const {
        status: bookingStatusFilter,
        category: bookingCategoryFilter,
        area: bookingAreaFilter,
        from: bookingFromFilter,
        to: bookingToFilter
    } = bookingFilters;

    const loadAdminBookings = useCallback(async signal => {
        const params = new URLSearchParams({ page: String(bookingPage), limit: String(bookingPagination.limit) });
        if (bookingStatusFilter) params.set("status", bookingStatusFilter);
        if (bookingCategoryFilter) params.set("category", bookingCategoryFilter);
        if (bookingAreaFilter) params.set("area", bookingAreaFilter);
        if (debouncedBookingSearch) params.set("q", debouncedBookingSearch);
        if (bookingFromFilter) params.set("from", bookingFromFilter);
        if (bookingToFilter) params.set("to", bookingToFilter);
        setBookingsLoading(true);
        setBookingsError("");
        try {
            const result = await apiRequest(`/bookings/admin/all?${params.toString()}`, { token, signal });
            if (signal?.aborted) return;
            setBookings(result.data?.bookings || []);
            setBookingPagination(
                result.data?.pagination || { page: bookingPage, limit: bookingPagination.limit, total: 0, totalPages: 0 }
            );
        } catch (requestError) {
            if (!signal?.aborted) setBookingsError(requestError.message);
        } finally {
            if (!signal?.aborted) setBookingsLoading(false);
        }
    }, [
        bookingStatusFilter,
        bookingCategoryFilter,
        bookingAreaFilter,
        bookingFromFilter,
        bookingToFilter,
        bookingPage,
        bookingPagination.limit,
        debouncedBookingSearch,
        token
    ]);

    useEffect(() => {
        const controller = new AbortController();
        const timer = window.setTimeout(() => loadAdminBookings(controller.signal), 0);
        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [loadAdminBookings]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedBookingSearch(bookingFilters.q.trim());
            setBookingPage(1);
        }, 300);
        return () => window.clearTimeout(timer);
    }, [bookingFilters.q]);

    useEffect(() => {
        if (tab !== "catalog") return undefined;
        let active = true;
        const timer = window.setTimeout(async () => {
            setSearchingCustomers(true);
            try {
                const params = new URLSearchParams();
                if (customerQuery.trim()) params.set("q", customerQuery.trim());
                const result = await apiRequest(`/admin/customers${params.size ? `?${params}` : ""}`, { token });
                if (active) setCustomerResults(result.data || []);
            } catch {
                if (active) setCustomerResults([]);
            } finally {
                if (active) setSearchingCustomers(false);
            }
        }, 250);
        return () => {
            active = false;
            window.clearTimeout(timer);
        };
    }, [customerQuery, tab, token]);

    function updateBookingFilter(name, value) {
        setBookingFilters(current => ({ ...current, [name]: value }));
        if (name !== "q") setBookingPage(1);
    }

    function clearBookingFilters() {
        setBookingFilters({ status: "", category: "", area: "", q: "", from: "", to: "" });
        setDebouncedBookingSearch("");
        setBookingPage(1);
    }

    async function review(provider, status, reason) {
        setBusyId(provider._id);
        setError("");
        setNotice("");
        try {
            await apiRequest(`/providers/${provider._id}/verify`, {
                method: "PATCH",
                token,
                body: JSON.stringify({
                    status,
                    ...(status === "rejected" ? { reason: reason || "Please submit clear and valid verification documents." } : {})
                })
            });
            setNotice(`${provider.name} ${status === "verified" ? "is now verified." : "was returned for updated documents."}`);
            setRejectModalProvider(null);
            await loadData();
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusyId("");
        }
    }

    async function createCategory(values) {
        setError("");
        try {
            await apiRequest("/categories", {
                method: "POST",
                token,
                body: JSON.stringify(values)
            });
            resetCategory();
            setNotice("New category added.");
            await loadData();
        } catch (requestError) {
            setError(requestError.message);
        }
    }

    async function creditWallet(values) {
        setError("");
        try {
            await apiRequest("/admin/wallets/credit", {
                method: "POST",
                token,
                headers: { "Idempotency-Key": createCreditIdempotencyKey() },
                body: JSON.stringify({ userId: values.customerId.trim(), amount: values.amount })
            });
            resetCredit();
            setNotice("Wallet credit added successfully.");
        } catch (requestError) {
            setError(requestError.message);
        }
    }

    const revenueByCategory = stats?.revenueByCategory || [];
    const categoryBreakdown = (stats?.bookingsByCategory || []).map(item => ({
        ...item,
        revenue: revenueByCategory.find(revenue => revenue.categorySlug === item.categorySlug)?.revenue || 0
    }));
    const areaBreakdown = stats?.bookingsByArea || [];
    const totalBookingPages = bookingPagination.totalPages || 0;
    const todayStamp = new Date().toISOString().slice(0, 10);

    function exportOverviewCsv() {
        const rows = [
            ["Summary", "Customers", stats?.customers ?? 0, ""],
            ["Summary", "Verified providers", stats?.verifiedProviders ?? 0, ""],
            ["Summary", "Pending providers", stats?.pendingProviders ?? 0, ""],
            ["Summary", "Active services", stats?.activeServices ?? 0, ""],
            ["Summary", "Total bookings", stats?.totalBookings ?? 0, ""],
            ["Summary", "Net revenue (PKR)", stats?.revenue ?? 0, `${stats?.completedPayments || 0} settled payments`],
            ["Summary", "Refunded (PKR)", stats?.refundedAmount ?? 0, `${stats?.refundedPayments || 0} refunds`],
            ...Object.entries(stats?.bookingsByStatus || {}).map(([status, count]) => [
                "By Status",
                statusLabels[status] || status,
                count,
                ""
            ]),
            ...categoryBreakdown.map(item => [
                "By Category",
                item.categoryName || "Uncategorized",
                item.count,
                `Revenue PKR ${item.revenue}`
            ]),
            ...areaBreakdown.map(item => [
                "By Area",
                item.area || "Unknown area",
                item.count,
                ""
            ])
        ];
        downloadCsv(`sahulat-platform-report-${todayStamp}.csv`, ["Section", "Metric", "Value", "Notes"], rows);
    }

    function exportBookingsCsv() {
        const rows = bookings.map(booking => [
            booking.bookingNumber,
            booking.service?.title || "Service booking",
            booking.customer?.name || "Customer",
            booking.provider?.name || "Provider",
            booking.categoryName || booking.service?.category?.name || "Uncategorized",
            booking.area || "Unknown area",
            statusLabels[booking.status] || booking.status,
            booking.paymentStatus,
            booking.amount,
            booking.scheduledAt ? new Date(booking.scheduledAt).toISOString() : ""
        ]);
        downloadCsv(
            `sahulat-bookings-export-${todayStamp}.csv`,
            ["Booking #", "Service", "Customer", "Provider", "Category", "Area", "Status", "Payment Status", "Amount (PKR)", "Scheduled At"],
            rows
        );
    }

    const localizedTabs = {
        overview: t("tabOverview"),
        providers: t("tabProviders"),
        bookings: t("tabBookings"),
        catalog: t("tabCatalog")
    };

    return (
        <>
            <main ref={pageRef} className="mx-auto min-h-[calc(100dvh-var(--site-header-height))] w-full max-w-[1240px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-14">
                <div data-reveal="left" className="mb-7 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
                    <div className="min-w-0">
                        <span className={eyebrow}>{t("adminOperations")}</span>
                        <h1 className="mb-1 mt-2 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl lg:text-4xl">
                            {t("adminConsole")}<span className="text-accent">.</span>
                        </h1>
                        <p className="mb-0 text-sm text-ink-secondary">
                            {t("adminSubtitle")}
                        </p>
                    </div>
                    <div className="admin-no-print flex flex-wrap items-center gap-2">
                        {tab === "overview" && stats && (
                            <button type="button" className={`${buttonOutline} min-h-10 px-3 text-xs`} onClick={exportOverviewCsv}>
                                <Download size={14} /> {t("exportCsv")}
                            </button>
                        )}
                        {tab === "bookings" && bookings.length > 0 && (
                            <button type="button" className={`${buttonOutline} min-h-10 px-3 text-xs`} onClick={exportBookingsCsv}>
                                <Download size={14} /> {t("exportCsv")}
                            </button>
                        )}
                        {(tab === "overview" || tab === "bookings") && (
                            <button type="button" className={`${buttonOutline} min-h-10 px-3 text-xs`} onClick={() => window.print()}>
                                <Printer size={14} /> {t("exportPdf")}
                            </button>
                        )}
                    </div>
                </div>

                <div className="admin-no-print scrollbar-hint mb-6 flex max-w-full gap-1.5 overflow-x-auto border-b border-line pb-px">
                    {adminTabs.map(item => {
                        const Icon = item.icon;
                        const badge = item.id === "providers" && providers.length > 0 ? providers.length : null;
                        return (
                            <button
                                type="button"
                                key={item.id}
                                className={`inline-flex min-h-11 flex-none items-center gap-2 whitespace-nowrap border-b-2 px-4 text-xs font-bold transition ${
                                    tab === item.id ? "border-brand text-brand" : "border-transparent text-ink-muted hover:text-ink"
                                }`}
                                onClick={() => setTab(item.id)}
                            >
                                <Icon size={16} />
                                {localizedTabs[item.id] || item.label}
                                {badge !== null && (
                                    <span className="grid min-w-5 place-items-center rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-white">
                                        {badge}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                {error && (
                    <div className="mb-4 flex items-center justify-between rounded-xl border border-[#f0c6c0] bg-[#fdf0ee] p-3.5 text-xs font-medium text-[#9e2c1f] dark:border-[#5d2621] dark:bg-[#2d1412] dark:text-[#fca5a5]">
                        <span>{error}</span>
                        <button onClick={loadData} aria-label="Retry">
                            <RotateCw size={15} />
                        </button>
                    </div>
                )}

                {notice && (
                    <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-[#b7e2c7] bg-[#e9f9ef] p-3.5 text-xs font-medium text-[#156936] dark:border-[#1f4d31] dark:bg-[#112a1b] dark:text-[#6ee79d]">
                        <Check size={16} />
                        <span className="flex-1">{notice}</span>
                        <button type="button" onClick={() => setNotice("")} aria-label="Dismiss message">
                            <X size={15} />
                        </button>
                    </div>
                )}

                {loading ? (
                    <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-ink-muted">
                        <span className="size-5 animate-spin rounded-full border-2 border-line-strong border-t-brand" />
                        Loading platform metrics…
                    </div>
                ) : (
                    <>
                        {tab === "overview" && (
                            <>
                                <section className="mb-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                                    <StatCard icon={Users} label="Customers" value={stats?.customers ?? 0} tone="emerald" />
                                    <StatCard icon={BadgeCheck} label="Verified providers" value={stats?.verifiedProviders ?? 0} tone="cobalt" />
                                    <StatCard icon={ClipboardList} label="Pending verification" value={stats?.pendingProviders ?? 0} tone="amber" />
                                    <StatCard icon={CalendarDays} label="Total bookings" value={stats?.totalBookings ?? 0} tone="terracotta" />
                                </section>

                                <section className="grid min-w-0 gap-4 lg:grid-cols-[.85fr_1.15fr]">
                                    <div data-reveal="left" className="min-w-0 rounded-2xl bg-brand-dark p-6 text-white shadow-[var(--shadow-card)]">
                                        <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/70">
                                            Simulated net revenue
                                        </span>
                                        <div className="mt-4 flex min-w-0 items-center gap-3">
                                            <span className="grid size-11 flex-none place-items-center rounded-xl bg-white/10 text-[#6ee7c8]">
                                                <Banknote size={22} />
                                            </span>
                                            <strong className="break-words font-display text-3xl font-extrabold tabular-nums">
                                                {formatMoney(stats?.revenue)}
                                            </strong>
                                        </div>
                                        <div className="mt-4 flex flex-wrap gap-4 border-t border-white/15 pt-4 text-xs text-white/80">
                                            <span>{stats?.completedPayments || 0} settled payments</span>
                                            {Number(stats?.refundedAmount || 0) > 0 && (
                                                <span className="text-[#f0955e]">
                                                    {formatMoney(stats.refundedAmount)} refunded ({stats.refundedPayments})
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div data-reveal="right" className="surface-card rounded-2xl p-5 sm:p-6">
                                        <h2 className="mb-4 font-display text-base font-bold text-ink">Bookings by status</h2>
                                        <div className="grid gap-2.5 sm:grid-cols-2">
                                            {Object.entries(stats?.bookingsByStatus || {}).length ? (
                                                Object.entries(stats.bookingsByStatus).map(([status, count]) => (
                                                    <div
                                                        className="flex items-center justify-between rounded-xl border border-line bg-[var(--bg-muted)]/60 px-3.5 py-2.5"
                                                        key={status}
                                                    >
                                                        <span
                                                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                                                statusBadgeStyles[status] || statusBadgeStyles.pending
                                                            }`}
                                                        >
                                                            {statusLabels[status] || status}
                                                        </span>
                                                        <strong className="font-display text-sm font-extrabold text-ink tabular-nums">
                                                            {count}
                                                        </strong>
                                                    </div>
                                                ))
                                            ) : (
                                                <p className="text-xs text-ink-muted">No booking activity yet.</p>
                                            )}
                                        </div>
                                    </div>
                                </section>

                                <section className="mt-5 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                                    <BreakdownCard
                                        title="Bookings & revenue by category"
                                        items={categoryBreakdown}
                                        labelFor={item => item.categoryName || "Uncategorized"}
                                        detailFor={item => `${formatMoney(item.revenue)}`}
                                    />
                                    <BreakdownCard
                                        title="Bookings by area"
                                        items={areaBreakdown}
                                        labelFor={item => item.area || "Unknown area"}
                                    />
                                </section>
                            </>
                        )}

                        {tab === "providers" && (
                            <section className="surface-card min-w-0 rounded-2xl p-5 sm:p-6">
                                <div className="mb-5 flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-end">
                                    <div className="min-w-0">
                                        <h2 className="mb-1 font-display text-xl font-bold text-ink">Pending provider applications</h2>
                                        <p className="mb-0 text-xs text-ink-secondary">
                                            Inspect uploaded documents before approving or requesting updates.
                                        </p>
                                    </div>
                                    <span className="rounded-lg bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-bold text-ink-secondary tabular-nums">
                                        {providers.length} pending
                                    </span>
                                </div>

                                {providers.length ? (
                                    <div className="grid gap-3">
                                        {providers.map(provider => (
                                            <article
                                                className="grid min-w-0 gap-4 rounded-xl border border-line bg-[var(--bg-muted)]/40 p-4 sm:grid-cols-[44px_minmax(0,1fr)_auto] sm:items-center"
                                                key={provider._id}
                                            >
                                                <span className="grid size-11 place-items-center rounded-xl bg-brand-soft font-display text-sm font-extrabold text-brand">
                                                    {provider.name?.slice(0, 1).toUpperCase()}
                                                </span>
                                                <div className="grid min-w-0 gap-1">
                                                    <strong className="break-words text-sm font-bold text-ink">{provider.name}</strong>
                                                    <span className="break-words text-xs text-ink-secondary">
                                                        {provider.email} · {provider.phone || "No phone added"}
                                                    </span>
                                                    <div className="mt-1 flex flex-wrap gap-2">
                                                        {(provider.providerProfile?.verificationDocuments || []).map((url, index) => (
                                                            <a
                                                                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-brand transition hover:border-brand/40"
                                                                href={url}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                key={url}
                                                            >
                                                                Document {index + 1} <ExternalLink size={12} />
                                                            </a>
                                                        ))}
                                                    </div>
                                                </div>
                                                <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
                                                    <button
                                                        type="button"
                                                        className={`${buttonPrimary} w-full px-4 text-xs sm:w-auto`}
                                                        disabled={busyId === provider._id}
                                                        onClick={() => review(provider, "verified")}
                                                    >
                                                        <Check size={15} /> Approve
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className={`${buttonDanger} w-full px-4 sm:w-auto`}
                                                        disabled={busyId === provider._id}
                                                        onClick={() => {
                                                            setRejectReason("Please submit clear and valid verification documents.");
                                                            setRejectModalProvider(provider);
                                                        }}
                                                    >
                                                        <X size={15} /> Reject
                                                    </button>
                                                </div>
                                            </article>
                                        ))}
                                    </div>
                                ) : (
                                    <EmptyState
                                        icon={BadgeCheck}
                                        title="All caught up."
                                        body="New provider verification applications will appear here."
                                    />
                                )}
                            </section>
                        )}

                        {tab === "bookings" && (
                            <section className="surface-card rounded-2xl p-5 sm:p-6">
                                <div className="mb-5 flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-end">
                                    <div>
                                        <h2 className="mb-1 font-display text-xl font-bold text-ink">Bookings explorer</h2>
                                        <p className="mb-0 text-xs text-ink-secondary">
                                            Filter bookings by status, category, area, date range, or tracking ID.
                                        </p>
                                    </div>
                                    <span className="rounded-lg bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-bold text-ink-secondary tabular-nums">
                                        {bookingPagination.total} records
                                    </span>
                                </div>

                                <div className="admin-no-print mb-5 grid min-w-0 grid-cols-1 gap-3 rounded-2xl border border-line bg-[var(--bg-muted)] p-4 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-7">
                                    <label className={fieldLabel}>
                                        Status
                                        <select
                                            className={inputClass}
                                            value={bookingFilters.status}
                                            onChange={event => updateBookingFilter("status", event.target.value)}
                                        >
                                            <option value="">All statuses</option>
                                            {Object.entries(statusLabels).map(([value, label]) => (
                                                <option value={value} key={value}>
                                                    {label}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    <label className={fieldLabel}>
                                        Category
                                        <select
                                            className={inputClass}
                                            value={bookingFilters.category}
                                            onChange={event => updateBookingFilter("category", event.target.value)}
                                        >
                                            <option value="">All categories</option>
                                            {categories.map(category => (
                                                <option value={category.slug} key={category._id}>
                                                    {category.name}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    <label className={fieldLabel}>
                                        Area
                                        <select
                                            className={inputClass}
                                            value={bookingFilters.area}
                                            onChange={event => updateBookingFilter("area", event.target.value)}
                                        >
                                            <option value="">All areas</option>
                                            {areaBreakdown.map(item => (
                                                <option value={item.area} key={item.area}>
                                                    {item.area}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    <label className={`${fieldLabel} md:col-span-2 lg:col-span-1`}>
                                        Search
                                        <input
                                            className={inputClass}
                                            type="search"
                                            value={bookingFilters.q}
                                            onChange={event => updateBookingFilter("q", event.target.value)}
                                            placeholder="Booking #, customer, pro"
                                        />
                                    </label>
                                    <label className={fieldLabel}>
                                        From
                                        <input
                                            className={inputClass}
                                            type="date"
                                            value={bookingFilters.from}
                                            onChange={event => updateBookingFilter("from", event.target.value)}
                                        />
                                    </label>
                                    <label className={fieldLabel}>
                                        To
                                        <input
                                            className={inputClass}
                                            type="date"
                                            value={bookingFilters.to}
                                            onChange={event => updateBookingFilter("to", event.target.value)}
                                        />
                                    </label>
                                    <button type="button" className={`${buttonQuiet} w-full self-end`} onClick={clearBookingFilters}>
                                        Clear filters
                                    </button>
                                </div>

                                {bookingsError && (
                                    <div
                                        className="mb-4 flex items-center justify-between rounded-xl border border-[#f0c6c0] bg-[#fdf0ee] p-3.5 text-xs text-[#9e2c1f] dark:border-[#5d2621] dark:bg-[#2d1412] dark:text-[#fca5a5]"
                                        role="alert"
                                    >
                                        <span>{bookingsError}</span>
                                        <button onClick={() => loadAdminBookings()} aria-label="Retry booking search">
                                            <RotateCw size={15} />
                                        </button>
                                    </div>
                                )}

                                {bookingsLoading ? (
                                    <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-ink-muted">
                                        <span className="size-5 animate-spin rounded-full border-2 border-line-strong border-t-brand" />
                                        Loading bookings…
                                    </div>
                                ) : bookings.length ? (
                                    <div className="grid min-w-0 divide-y divide-line">
                                        {bookings.map(booking => (
                                            <article
                                                className="grid min-w-0 gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-center sm:gap-4"
                                                key={booking._id}
                                            >
                                                <div className="grid min-w-0 gap-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-secondary">
                                                            {booking.bookingNumber}
                                                        </span>
                                                        <strong className="break-words text-sm font-bold text-ink">
                                                            {booking.service?.title || "Service booking"}
                                                        </strong>
                                                    </div>
                                                    <span className="break-words text-xs text-ink-secondary">
                                                        {booking.customer?.name || "Customer"} → {booking.provider?.name || "Provider"}
                                                    </span>
                                                    <span className="break-words text-[11px] text-ink-muted">
                                                        {booking.categoryName || booking.service?.category?.name || "Uncategorized"} ·{" "}
                                                        {booking.area || "Unknown area"} · {formatDate(booking.scheduledAt)}
                                                    </span>
                                                </div>

                                                <span
                                                    className={`inline-flex w-max items-center rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                                                        statusBadgeStyles[booking.status] || statusBadgeStyles.pending
                                                    }`}
                                                >
                                                    {statusLabels[booking.status] || booking.status}
                                                </span>

                                                <div className="sm:text-end">
                                                    <strong className="block font-display text-sm font-extrabold text-ink tabular-nums">
                                                        {formatMoney(booking.amount)}
                                                    </strong>
                                                    <span className="text-[11px] font-medium text-ink-muted">
                                                        {booking.paymentStatus}
                                                    </span>
                                                </div>

                                                {["paid", "refunded"].includes(booking.paymentStatus) ? (
                                                    <Link
                                                        to={`/bookings/${booking._id}/receipt`}
                                                        className={`${buttonOutline} min-h-9 px-3 text-xs`}
                                                    >
                                                        <FileText size={13} /> Receipt
                                                    </Link>
                                                ) : (
                                                    <span className="hidden text-xs text-ink-muted sm:inline">—</span>
                                                )}
                                            </article>
                                        ))}
                                    </div>
                                ) : (
                                    <EmptyState
                                        icon={CalendarDays}
                                        title={Object.values(bookingFilters).some(Boolean) ? "No bookings match these filters." : "No bookings yet."}
                                        body="Try clearing a filter or changing your search."
                                    />
                                )}

                                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                                    <span className="text-xs text-ink-muted tabular-nums">
                                        Showing {bookingPagination.total ? (bookingPage - 1) * bookingPagination.limit + 1 : 0}–
                                        {Math.min(bookingPage * bookingPagination.limit, bookingPagination.total)} of {bookingPagination.total}
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            className={`${buttonQuiet} min-h-9 px-3 text-xs`}
                                            disabled={bookingPage <= 1 || bookingsLoading}
                                            onClick={() => setBookingPage(page => Math.max(1, page - 1))}
                                        >
                                            Previous
                                        </button>
                                        <span className="text-xs font-semibold text-ink-secondary tabular-nums">
                                            Page {bookingPage} of {totalBookingPages || 1}
                                        </span>
                                        <button
                                            type="button"
                                            className={`${buttonQuiet} min-h-9 px-3 text-xs`}
                                            disabled={bookingPage >= totalBookingPages || bookingsLoading}
                                            onClick={() => setBookingPage(page => page + 1)}
                                        >
                                            Next
                                        </button>
                                    </div>
                                </div>
                            </section>
                        )}

                        {tab === "catalog" && (
                            <div className="grid gap-5 lg:grid-cols-2">
                                <section className="surface-card min-w-0 rounded-2xl p-5 sm:p-6">
                                    <div className="mb-4">
                                        <h2 className="mb-1 font-display text-lg font-bold text-ink">Service categories</h2>
                                        <p className="mb-0 text-xs text-ink-secondary">Organize marketplace browsing.</p>
                                    </div>
                                    <div className="mb-5 grid divide-y divide-line">
                                        {categories.map(category => (
                                            <div className="flex min-w-0 items-center justify-between gap-3 py-2.5" key={category._id}>
                                                <span className="min-w-0 break-words text-xs font-bold text-ink">{category.name}</span>
                                                <small className="max-w-[45%] break-all text-end font-mono text-[11px] text-ink-muted">
                                                    {category.slug}
                                                </small>
                                            </div>
                                        ))}
                                    </div>
                                    <form className="grid gap-3 border-t border-line pt-4" onSubmit={handleCategorySubmit(createCategory)} noValidate>
                                        <h3 className="mb-0 font-display text-sm font-bold text-ink">Add a category</h3>
                                        <label className={fieldLabel}>
                                            Category name
                                            <input
                                                className={inputClass}
                                                {...registerCategory("name", {
                                                    required: "Enter a category name.",
                                                    maxLength: { value: 100, message: "Category name must be 100 characters or fewer." }
                                                })}
                                                maxLength={100}
                                                placeholder="e.g. Tutoring"
                                            />
                                        </label>
                                        {categoryErrors.name && <p className="m-0 text-xs text-[#b93829]">{categoryErrors.name.message}</p>}
                                        <label className={fieldLabel}>
                                            Description
                                            <textarea
                                                className={`${inputClass} min-h-20 py-3`}
                                                {...registerCategory("description", {
                                                    maxLength: { value: 500, message: "Description must be 500 characters or fewer." }
                                                })}
                                                rows={2}
                                                maxLength={500}
                                                placeholder="Short summary of services in this category"
                                            />
                                        </label>
                                        {categoryErrors.description && (
                                            <p className="m-0 text-xs text-[#b93829]">{categoryErrors.description.message}</p>
                                        )}
                                        <button className={`${buttonPrimary} w-full sm:w-max`} disabled={creatingCategory}>
                                            {creatingCategory ? "Adding…" : (
                                                <>
                                                    <FolderPlus size={16} /> Add category
                                                </>
                                            )}
                                        </button>
                                    </form>
                                </section>

                                <section className="surface-card min-w-0 rounded-2xl p-5 sm:p-6">
                                    <div className="mb-4">
                                        <h2 className="mb-1 font-display text-lg font-bold text-ink">Customer wallet credit</h2>
                                        <p className="mb-0 text-xs text-ink-secondary">
                                            Find a customer by name or email, or paste their account ID directly.
                                        </p>
                                    </div>

                                    <div className="mb-4 grid gap-2 rounded-xl border border-line bg-[var(--bg-muted)] p-3">
                                        <label className={fieldLabel}>
                                            Quick customer lookup
                                            <span className={inputWrap}>
                                                <Search size={15} />
                                                <input
                                                    className="w-full border-0 bg-transparent text-xs text-ink outline-none placeholder:text-ink-muted/70"
                                                    value={customerQuery}
                                                    onChange={event => setCustomerQuery(event.target.value)}
                                                    placeholder="Search customer name or email…"
                                                />
                                            </span>
                                        </label>
                                        <div className="scrollbar-hint max-h-36 overflow-y-auto rounded-lg border border-line bg-[var(--bg-surface)]">
                                            {searchingCustomers ? (
                                                <p className="m-0 p-2.5 text-xs text-ink-muted">Searching…</p>
                                            ) : customerResults.length ? (
                                                customerResults.map(customer => (
                                                    <button
                                                        type="button"
                                                        key={customer._id}
                                                        onClick={() => setCreditValue("customerId", customer._id, { shouldValidate: true })}
                                                        className="flex min-h-9 w-full items-center justify-between gap-2 border-b border-line px-3 py-2 text-start text-xs transition last:border-b-0 hover:bg-brand-soft/50"
                                                    >
                                                        <span className="min-w-0 truncate font-semibold text-ink">{customer.name}</span>
                                                        <span className="truncate text-[11px] text-ink-muted">{customer.email}</span>
                                                    </button>
                                                ))
                                            ) : (
                                                <p className="m-0 p-2.5 text-xs text-ink-muted">No matching active customers.</p>
                                            )}
                                        </div>
                                    </div>

                                    <form className="grid gap-3" onSubmit={handleCreditSubmit(creditWallet)} noValidate>
                                        <label className={fieldLabel}>
                                            Customer account ID
                                            <input
                                                className={`${inputClass} font-mono text-xs`}
                                                {...registerCredit("customerId", {
                                                    required: "Enter or select a customer account ID.",
                                                    validate: value => value.trim().length > 0 || "Enter a customer account ID."
                                                })}
                                                placeholder="Select above or paste ObjectId"
                                            />
                                        </label>
                                        {creditErrors.customerId && (
                                            <p className="m-0 text-xs text-[#b93829]">{creditErrors.customerId.message}</p>
                                        )}
                                        <label className={fieldLabel}>
                                            Amount (PKR)
                                            <span className={inputWrap}>
                                                <CreditCard size={16} />
                                                <input
                                                    className="w-full border-0 bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted/70 tabular-nums"
                                                    type="number"
                                                    {...registerCredit("amount", {
                                                        setValueAs: value => (value === "" ? "" : Number(value)),
                                                        required: "Enter an amount.",
                                                        validate: value => (Number.isFinite(value) && value >= 1) || "Amount must be at least PKR 1."
                                                    })}
                                                    min="1"
                                                    step="0.01"
                                                    placeholder="5000"
                                                />
                                            </span>
                                        </label>
                                        {creditErrors.amount && <p className="m-0 text-xs text-[#b93829]">{creditErrors.amount.message}</p>}
                                        <p className="mb-0 text-xs leading-relaxed text-ink-muted">
                                            Credits run inside a MongoDB transaction with an idempotency key.
                                        </p>
                                        <button className={`${buttonPrimary} w-full sm:w-max`} disabled={creditingWallet}>
                                            {creditingWallet ? "Crediting…" : (
                                                <>
                                                    <Banknote size={16} /> Credit wallet
                                                </>
                                            )}
                                        </button>
                                    </form>
                                </section>
                            </div>
                        )}
                    </>
                )}
            </main>

            {rejectModalProvider && (
                <Modal
                    title={`Reject ${rejectModalProvider.name}`}
                    eyebrow="Provider verification"
                    onClose={() => !busyId && setRejectModalProvider(null)}
                >
                    <form
                        className="grid gap-4"
                        onSubmit={event => {
                            event.preventDefault();
                            if (!rejectReason.trim()) return;
                            void review(rejectModalProvider, "rejected", rejectReason.trim());
                        }}
                    >
                        <label className={fieldLabel}>
                            Rejection reason (shown to provider)
                            <textarea
                                className={`${inputClass} min-h-24 py-3`}
                                value={rejectReason}
                                onChange={event => setRejectReason(event.target.value)}
                                maxLength={500}
                                required
                                placeholder="Explain what documents are missing or unclear"
                            />
                        </label>
                        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                            <button
                                type="button"
                                className={buttonQuiet}
                                onClick={() => setRejectModalProvider(null)}
                                disabled={Boolean(busyId)}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className={buttonDanger}
                                disabled={Boolean(busyId) || !rejectReason.trim()}
                            >
                                {busyId ? "Sending…" : "Confirm rejection"}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}
        </>
    );
}

function StatCard({ icon: Icon, label, value, tone }) {
    const tones = {
        emerald: "bg-brand-soft text-brand",
        cobalt: "bg-[#edf4ff] text-[#1d4ed8] dark:bg-[#13203b] dark:text-[#93c5fd]",
        amber: "bg-[#fef7e2] text-[#8a5508] dark:bg-[#2c220e] dark:text-[#f6c465]",
        terracotta: "bg-accent-soft text-accent-deep"
    };
    return (
        <article data-reveal="scale" className="surface-card grid gap-3 rounded-2xl p-5">
            <span className={`grid size-10 place-items-center rounded-xl ${tones[tone]}`}>
                <Icon size={20} />
            </span>
            <span className="text-xs font-medium text-ink-muted">{label}</span>
            <strong className="font-display text-2xl font-extrabold text-ink tabular-nums">{value}</strong>
        </article>
    );
}

function BreakdownCard({ title, items, labelFor, detailFor }) {
    const maximum = Math.max(1, ...items.map(item => item.count));
    return (
        <section className="surface-card w-full min-w-0 max-w-full overflow-hidden rounded-2xl p-5 sm:p-6">
            <h2 className="mb-4 break-words font-display text-base font-bold text-ink">{title}</h2>
            {items.length ? (
                <div className="grid w-full min-w-0 max-w-full gap-4">
                    {items.map(item => {
                        const label = labelFor(item);
                        return (
                            <div className="min-w-0 max-w-full" key={`${label}-${item.categorySlug || ""}`}>
                                <div className="mb-1.5 flex w-full min-w-0 max-w-full flex-col items-start justify-between gap-1 sm:flex-row sm:items-center sm:gap-3">
                                    <span className="min-w-0 flex-1 truncate text-xs font-bold text-ink">{label}</span>
                                    <span className="min-w-0 break-words text-start text-xs text-ink-muted tabular-nums sm:flex-none sm:text-end">
                                        {item.count} bookings{detailFor ? ` · ${detailFor(item)}` : ""}
                                    </span>
                                </div>
                                <div className="h-2 w-full max-w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                                    <span
                                        className="block h-full rounded-full bg-brand transition-all duration-500"
                                        style={{ width: `${Math.min(100, Math.max(4, (item.count / maximum) * 100))}%` }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <p className="mb-0 py-6 text-center text-xs text-ink-muted">No booking activity yet.</p>
            )}
        </section>
    );
}

function EmptyState({ icon: Icon, title, body }) {
    return (
        <div className="grid min-h-[200px] content-center justify-items-center border-t border-line p-6 text-center">
            <span className="mb-3 grid size-11 place-items-center rounded-2xl bg-brand-soft text-brand">
                <Icon size={21} />
            </span>
            <h3 className="mb-1 font-display text-sm font-bold text-ink">{title}</h3>
            <p className="mb-0 text-xs text-ink-secondary">{body}</p>
        </div>
    );
}
