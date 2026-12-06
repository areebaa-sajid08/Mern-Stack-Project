import { useCallback, useEffect, useRef, useState } from "react";
import { BadgeCheck, Banknote, CalendarDays, Check, ClipboardList, CreditCard, FolderPlus, RotateCw, Users, X } from "lucide-react";
import { useForm } from "react-hook-form";
import { apiRequest, formatMoney } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import { buttonPrimary, buttonQuiet, eyebrow, fieldLabel, inputClass, inputWrap } from "../lib/ui.js";
import useScrollReveal from "../hooks/useScrollReveal.js";

const adminTabs = [
    { id: "overview", label: "Overview", icon: ClipboardList },
    { id: "providers", label: "Provider review", icon: BadgeCheck },
    { id: "bookings", label: "Bookings", icon: CalendarDays },
    { id: "catalog", label: "Categories & wallet", icon: FolderPlus }
];
const statusStyles = {
    pending: "border-[#f1e3ba] bg-[#fbf5e4] text-[#906a23]",
    confirmed: "border-[#d7e8d6] bg-[#edf6e9] text-[#42774f]",
    on_the_way: "border-[#f4dfc6] bg-[#fbf2e7] text-[#9a6a37]",
    in_progress: "border-[#d7e3ed] bg-[#eef4f8] text-[#4d718b]",
    completed: "border-[#d8e6df] bg-[#eaf4ef] text-[#3d7158]",
    cancelled: "border-[#efdbd5] bg-[#fbefeb] text-[#a05c4c]",
    rejected: "border-[#efdbd5] bg-[#fbefeb] text-[#a05c4c]"
};
const bookingStatusNames = {
    pending: "Requested",
    confirmed: "Accepted",
    on_the_way: "On the way",
    in_progress: "In progress",
    completed: "Completed",
    cancelled: "Cancelled",
    rejected: "Declined"
};

function createCreditIdempotencyKey() {
    return `admin-credit-${globalThis.crypto?.randomUUID?.() || Date.now()}`;
}

export default function AdminWorkspacePage() {
    const { token } = useAuth();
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
    const {
        register: registerCategory,
        handleSubmit: handleCategorySubmit,
        reset: resetCategory,
        formState: { errors: categoryErrors, isSubmitting: creatingCategory }
    } = useForm({ defaultValues: { name: "", description: "" } });
    const {
        register: registerCredit,
        handleSubmit: handleCreditSubmit,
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
            setBookingPagination(result.data?.pagination || { page: bookingPage, limit: bookingPagination.limit, total: 0, totalPages: 0 });
        } catch (requestError) {
            if (!signal?.aborted) setBookingsError(requestError.message);
        } finally {
            if (!signal?.aborted) setBookingsLoading(false);
        }
    }, [bookingStatusFilter, bookingCategoryFilter, bookingAreaFilter, bookingFromFilter, bookingToFilter, bookingPage, bookingPagination.limit, debouncedBookingSearch, token]);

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

    function updateBookingFilter(name, value) {
        setBookingFilters(current => ({ ...current, [name]: value }));
        if (name !== "q") setBookingPage(1);
    }

    function clearBookingFilters() {
        setBookingFilters({ status: "", category: "", area: "", q: "", from: "", to: "" });
        setDebouncedBookingSearch("");
        setBookingPage(1);
    }

    async function review(provider, status) {
        setBusyId(provider._id);
        setError("");
        setNotice("");
        try {
            await apiRequest(`/providers/${provider._id}/verify`, {
                method: "PATCH",
                token,
                body: JSON.stringify({
                    status,
                    ...(status === "rejected" ? { reason: "Please submit clear and valid verification documents." } : {})
                })
            });
            setNotice(`${provider.name} ${status === "verified" ? "is now verified" : "was returned for updated documents"}.`);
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
            setNotice("Wallet credit added.");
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

    return (
        <main ref={pageRef} className="mx-auto min-h-[calc(100dvh-var(--site-header-height))] w-full max-w-[1184px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-16">
            <div data-reveal="left" className="mb-7 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end"><div className="min-w-0"><span className={eyebrow}>Sahulat operations</span><h1 className="mb-1 mt-2 font-display text-2xl font-bold tracking-tight text-[#20342a] sm:text-3xl lg:text-4xl">Admin console<span className="text-accent">.</span></h1><p className="mb-0 text-sm text-[#879189]">A clear view of the people and services building trust.</p></div><span className="inline-flex items-center gap-2 rounded-full border border-[#dce8da] bg-[#f0f6ed] px-3 py-2 text-xs font-semibold text-[#54715a]"><span className="size-1.5 rounded-full bg-[#709c68]" /> Platform administrator</span></div>
            <div className="scrollbar-hint mb-5 flex max-w-full gap-1 overflow-x-auto border-b border-[#e7e9e2]">
                {adminTabs.map(item => { const Icon = item.icon; return <button key={item.id} className={`inline-flex flex-none items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-xs font-semibold ${tab === item.id ? "border-[#52785c] text-[#315840]" : "border-transparent text-[#89948c]"}`} onClick={() => setTab(item.id)}><Icon size={16} />{item.label}</button>; })}
            </div>
            {error && <div className="mb-3 flex items-center justify-between rounded-lg border border-[#f0d7d0] bg-[#fcf0ed] p-3 text-xs text-[#a44f42]">{error}<button onClick={loadData} aria-label="Retry"><RotateCw size={15} /></button></div>}
            {notice && <div className="mb-3 flex items-center gap-2 rounded-lg border border-[#dce9d9] bg-[#eff7eb] p-3 text-xs text-[#43724c]"><Check size={17} />{notice}<button type="button" className="ml-auto" onClick={() => setNotice("")} aria-label="Dismiss message"><X size={15} /></button></div>}
            {loading ? <div className="flex min-h-48 items-center justify-center gap-3 text-xs text-[#88948b]"><span className="size-[17px] animate-spin rounded-full border-2 border-[#dfe7dd] border-t-[#50785b]" />Loading platform data…</div> : (
                <>
                    {tab === "overview" && <>
                        <section className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <StatCard icon={Users} label="Customers" value={stats?.customers ?? 0} tone="mint" />
                            <StatCard icon={BadgeCheck} label="Verified providers" value={stats?.verifiedProviders ?? 0} tone="blue" />
                            <StatCard icon={ClipboardList} label="Pending review" value={stats?.pendingProviders ?? 0} tone="peach" />
                            <StatCard icon={CalendarDays} label="Total bookings" value={stats?.totalBookings ?? 0} tone="yellow" />
                        </section>
                        <section className="grid min-w-0 gap-3 md:grid-cols-[.8fr_1.2fr]">
                            <div data-reveal="left" className="min-w-0 rounded-xl bg-brand-dark p-4 text-white sm:p-5"><span className="text-xs font-bold uppercase tracking-[1.4px] text-[#b7cba9]">Completed booking payments</span><div className="mt-4 flex min-w-0 items-center gap-3"><Banknote size={22} className="flex-none text-accent-soft" /><strong className="break-words font-display text-2xl">{formatMoney(stats?.revenue)}</strong></div><p className="mb-0 mt-2 text-xs text-[#bed0c4]">{stats?.completedPayments || 0} settled payments</p></div>
                            <div data-reveal="right" className="rounded-xl border border-[#e7e9e2] bg-white p-5"><h2 className="mb-3 font-display text-[15px] font-bold text-[#34463a]">Bookings by status</h2><div className="grid gap-2 sm:grid-cols-2">{Object.entries(stats?.bookingsByStatus || {}).length ? Object.entries(stats.bookingsByStatus).map(([status, count]) => <div className="flex items-center justify-between border-b border-[#eff0ec] pb-2" key={status}><span className={`inline-flex rounded-full border px-2 py-1 text-xs font-bold ${statusStyles[status] || statusStyles.pending}`}>{bookingStatusNames[status] || status}</span><strong className="text-xs text-[#4e5e53]">{count}</strong></div>) : <p className="text-xs text-[#8b968e]">No booking activity yet.</p>}</div></div>
                        </section>
                        <section className="mt-4 grid min-w-0 gap-3 md:grid-cols-2">
                            <BreakdownCard
                                title="Bookings by category"
                                items={categoryBreakdown}
                                labelFor={item => item.categoryName || "Uncategorized"}
                                detailFor={item => `${formatMoney(item.revenue)} paid`}
                            />
                            <BreakdownCard
                                title="Bookings by area"
                                items={areaBreakdown}
                                labelFor={item => item.area || "Unknown area"}
                            />
                        </section>
                    </>}
                    {tab === "providers" && <section className="min-w-0 rounded-xl border border-[#e7e9e2] bg-white p-4 sm:p-5"><div className="mb-4 flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-end"><div className="min-w-0"><h2 className="mb-1 font-display text-lg font-bold text-[#34463a] sm:text-xl">Waiting for review</h2><p className="mb-0 text-sm text-[#879189]">Check the submitted documents before approving a professional.</p></div><span className="text-xs text-[#87918a]">{providers.length} pending</span></div>{providers.length ? <div className="grid gap-2">{providers.map(provider => <article className="grid min-w-0 gap-3 border-t border-[#eff0ec] py-4 sm:grid-cols-[36px_minmax(0,1fr)_auto] sm:items-center" key={provider._id}><span className="grid size-11 place-items-center rounded-full bg-[#e8f0e2] font-display text-sm font-bold text-[#4d7054]">{provider.name?.slice(0, 1).toUpperCase()}</span><div className="grid min-w-0 gap-1"><strong className="break-words text-sm text-[#3d4c42]">{provider.name}</strong><span className="break-words text-xs text-[#929c94]">{provider.email} · {provider.phone || "No phone added"}</span><div className="mt-1 flex flex-wrap gap-2">{(provider.providerProfile?.verificationDocuments || []).map((url, index) => <a className="inline-flex min-h-11 items-center gap-1 break-all text-xs font-semibold text-[#52785c] hover:underline" href={url} target="_blank" rel="noreferrer" key={url}>Document {index + 1} <BadgeCheck size={13} /></a>)}</div></div><div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap"><button className={`${buttonPrimary} w-full px-3 sm:w-auto`} disabled={busyId === provider._id} onClick={() => review(provider, "verified")}><Check size={15} /> Approve</button><button className={`${buttonQuiet} w-full px-3 sm:w-auto`} disabled={busyId === provider._id} onClick={() => review(provider, "rejected")}><X size={15} /> Request update</button></div></article>)}</div> : <EmptyState icon={BadgeCheck} title="All caught up." body="New provider applications will appear here." />}</section>}
                    {tab === "bookings" && <section className="rounded-xl border border-[#e7e9e2] bg-white p-4 sm:p-5">
                        <div className="mb-4 flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-end">
                            <div><h2 className="mb-1 font-display text-lg font-bold text-[#34463a] sm:text-xl">Bookings</h2><p className="mb-0 text-sm text-[#879189]">Filter and review booking activity.</p></div>
                            <span className="text-xs text-[#87918a]">{bookingPagination.total} records</span>
                        </div>
                        <div className="mb-5 grid min-w-0 grid-cols-1 gap-3 rounded-xl border border-[#edf0e9] bg-[#fafbf8] p-3 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-7">
                            <label className={fieldLabel}>Status
                                <select className={inputClass} value={bookingFilters.status} onChange={event => updateBookingFilter("status", event.target.value)}>
                                    <option value="">All statuses</option>
                                    {Object.entries(bookingStatusNames).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                                </select>
                            </label>
                            <label className={fieldLabel}>Category
                                <select className={inputClass} value={bookingFilters.category} onChange={event => updateBookingFilter("category", event.target.value)}>
                                    <option value="">All categories</option>
                                    {categories.map(category => <option value={category.slug} key={category._id}>{category.name}</option>)}
                                </select>
                            </label>
                            <label className={fieldLabel}>Area
                                <select className={inputClass} value={bookingFilters.area} onChange={event => updateBookingFilter("area", event.target.value)}>
                                    <option value="">All areas</option>
                                    {areaBreakdown.map(item => <option value={item.area} key={item.area}>{item.area}</option>)}
                                </select>
                            </label>
                            <label className={`${fieldLabel} md:col-span-2 lg:col-span-1 2xl:col-span-1`}>Search
                                <input className={inputClass} type="search" value={bookingFilters.q} onChange={event => updateBookingFilter("q", event.target.value)} placeholder="Booking #, customer or provider" />
                            </label>
                            <label className={fieldLabel}>Created from
                                <input className={inputClass} type="date" value={bookingFilters.from} onChange={event => updateBookingFilter("from", event.target.value)} />
                            </label>
                            <label className={fieldLabel}>Created to
                                <input className={inputClass} type="date" value={bookingFilters.to} onChange={event => updateBookingFilter("to", event.target.value)} />
                            </label>
                            <button type="button" className={`${buttonQuiet} w-full self-end md:w-auto`} onClick={clearBookingFilters}>Clear filters</button>
                        </div>
                        {bookingsError && <div className="mb-3 flex items-center justify-between rounded-lg border border-[#f0d7d0] bg-[#fcf0ed] p-3 text-xs text-[#a44f42]" role="alert">{bookingsError}<button onClick={() => loadAdminBookings()} aria-label="Retry booking search"><RotateCw size={15} /></button></div>}
                        {bookingsLoading ? (
                            <div className="flex min-h-48 items-center justify-center gap-3 text-xs text-[#88948b]"><span className="size-[17px] animate-spin rounded-full border-2 border-[#dfe7dd] border-t-[#50785b]" />Loading bookings…</div>
                        ) : bookings.length ? (
                            <div className="grid min-w-0">
                                {bookings.map(booking => <article className="grid min-w-0 gap-2 border-t border-[#eff0ec] py-4 sm:grid-cols-[minmax(0,1fr)_130px_100px] sm:items-center" key={booking._id}>
                                    <div className="grid min-w-0 gap-1">
                                        <strong className="break-words text-sm text-[#3d4c42]">{booking.service?.title || "Service booking"}</strong>
                                        <span className="break-all text-xs text-[#929c94]">{booking.bookingNumber} · {booking.customer?.name || "Customer"} with {booking.provider?.name || "Provider"}</span>
                                        <span className="break-words text-xs text-[#929c94]">{booking.categoryName || booking.service?.category?.name || "Uncategorized"} · {booking.area || "Unknown area"}</span>
                                    </div>
                                    <span className={`inline-flex min-h-11 w-max items-center rounded-full border px-3 py-1 text-xs font-bold ${statusStyles[booking.status] || statusStyles.pending}`}>{bookingStatusNames[booking.status] || booking.status}</span>
                                    <strong className="text-sm text-[#4e5e53] sm:text-right">{formatMoney(booking.amount)}</strong>
                                </article>)}
                            </div>
                        ) : (
                            <EmptyState icon={CalendarDays} title={Object.values(bookingFilters).some(Boolean) ? "No bookings match these filters." : "No bookings yet."} body="Try clearing a filter or changing your search." />
                        )}
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#eff0ec] pt-3">
                            <span className="text-xs text-[#87918a]">Showing {bookingPagination.total ? (bookingPage - 1) * bookingPagination.limit + 1 : 0}–{Math.min(bookingPage * bookingPagination.limit, bookingPagination.total)} of {bookingPagination.total}</span>
                            <div className="flex items-center gap-2">
                                <button className={`${buttonQuiet} min-h-8 px-3 text-xs`} disabled={bookingPage <= 1 || bookingsLoading} onClick={() => setBookingPage(page => Math.max(1, page - 1))}>Previous</button>
                                <span className="text-xs text-[#68776d]">Page {bookingPage} of {totalBookingPages || 1}</span>
                                <button className={`${buttonQuiet} min-h-8 px-3 text-xs`} disabled={bookingPage >= totalBookingPages || bookingsLoading} onClick={() => setBookingPage(page => page + 1)}>Next</button>
                            </div>
                        </div>
                    </section>}
                    {tab === "catalog" && (
                        <div className="grid gap-4 lg:grid-cols-2">
                            <section className="min-w-0 rounded-xl border border-[#e7e9e2] bg-white p-4 sm:p-5">
                                <div className="mb-4">
                                    <h2 className="mb-1 font-display text-[17px] font-bold text-[#34463a]">Service categories</h2>
                                    <p className="mb-0 text-xs text-[#879189]">Keep discovery organized for customers.</p>
                                </div>
                                <div className="mb-5 grid">
                                    {categories.map(category => (
                                        <div className="flex min-w-0 items-center justify-between gap-3 border-t border-[#eff0ec] py-2.5" key={category._id}>
                                            <span className="min-w-0 break-words text-xs font-semibold text-[#526258]">{category.name}</span>
                                            <small className="max-w-[45%] break-all text-right text-xs text-[#9aa39b]">{category.slug}</small>
                                        </div>
                                    ))}
                                </div>
                                <form className="grid gap-3 border-t border-[#e9ece6] pt-4" onSubmit={handleCategorySubmit(createCategory)} noValidate>
                                    <h3 className="mb-0 font-display text-[13px] font-bold text-[#34463a]">Add a category</h3>
                                    <label className={fieldLabel}>Category name
                                        <input className={inputClass} {...registerCategory("name", { required: "Enter a category name.", maxLength: { value: 100, message: "Category name must be 100 characters or fewer." } })} maxLength={100} placeholder="e.g. Moving help" />
                                    </label>
                                    {categoryErrors.name && <p className="m-0 text-xs text-[#a44f42]">{categoryErrors.name.message}</p>}
                                    <label className={fieldLabel}>Description
                                        <textarea className={`${inputClass} min-h-20 py-3`} {...registerCategory("description", { maxLength: { value: 500, message: "Description must be 500 characters or fewer." } })} rows={2} maxLength={500} placeholder="A short description" />
                                    </label>
                                    {categoryErrors.description && <p className="m-0 text-xs text-[#a44f42]">{categoryErrors.description.message}</p>}
                                    <button className={`${buttonPrimary} w-full sm:w-max`} disabled={creatingCategory}>{creatingCategory ? "Adding…" : <><FolderPlus size={16} /> Add category</>}</button>
                                </form>
                            </section>
                            <section className="min-w-0 rounded-xl border border-[#e7e9e2] bg-white p-4 sm:p-5">
                                <div className="mb-4">
                                    <h2 className="mb-1 font-display text-[17px] font-bold text-[#34463a]">Wallet support</h2>
                                    <p className="mb-0 text-xs text-[#879189]">Apply a wallet credit to an active customer.</p>
                                </div>
                                <form className="grid gap-3" onSubmit={handleCreditSubmit(creditWallet)} noValidate>
                                    <label className={fieldLabel}>Customer account ID
                                        <input className={inputClass} {...registerCredit("customerId", { required: "Enter a customer account ID.", validate: value => value.trim().length > 0 || "Enter a customer account ID." })} placeholder="Paste the customer’s account ID" />
                                    </label>
                                    {creditErrors.customerId && <p className="m-0 text-xs text-[#a44f42]">{creditErrors.customerId.message}</p>}
                                    <label className={fieldLabel}>Amount (PKR)
                                        <span className={inputWrap}><CreditCard size={16} /><input className="w-full border-0 bg-transparent text-xs text-[#283a30] outline-none placeholder:text-[#a5aea7]" type="number" {...registerCredit("amount", { setValueAs: value => value === "" ? "" : Number(value), required: "Enter an amount.", validate: value => Number.isFinite(value) && value >= 1 || "Amount must be at least PKR 1." })} min="1" step="0.01" placeholder="5000" /></span>
                                    </label>
                                    {creditErrors.amount && <p className="m-0 text-xs text-[#a44f42]">{creditErrors.amount.message}</p>}
                                    <p className="mb-0 text-xs leading-relaxed text-[#919c93]">Every credit is recorded and protected against duplicate submissions.</p>
                                    <button className={`${buttonPrimary} w-full sm:w-max`} disabled={creditingWallet}>{creditingWallet ? "Crediting…" : <><Banknote size={16} /> Credit wallet</>}</button>
                                </form>
                            </section>
                        </div>
                    )}
                </>
            )}
        </main>
    );
}

function StatCard({ icon: Icon, label, value, tone }) {
    const tones = {
        mint: "bg-[#eaf4e9] text-brand",
        blue: "bg-[#eef4f8] text-[#4d718b]",
        peach: "bg-[#fbefeb] text-[#a05c4c]",
        yellow: "bg-[#fbf5e4] text-[#906a23]"
    };
    return <article data-reveal="scale" className="grid gap-3 rounded-xl border border-[#e7e9e2] bg-white p-4"><span className={`grid size-9 place-items-center rounded-xl ${tones[tone]}`}><Icon size={20} /></span><span className="text-xs text-[#89948c]">{label}</span><strong className="font-display text-2xl font-bold text-[#2e4435]">{value}</strong></article>;
}

function BreakdownCard({ title, items, labelFor, detailFor }) {
    const maximum = Math.max(1, ...items.map(item => item.count));
    return (
        <section className="min-w-0 rounded-xl border border-[#e7e9e2] bg-white p-4 sm:p-5">
            <h2 className="mb-4 font-display text-base font-bold text-[#34463a] sm:text-lg">{title}</h2>
            {items.length ? <div className="grid gap-4">
                {items.map(item => {
                    const label = labelFor(item);
                    return <div key={`${label}-${item.categorySlug || ""}`}>
                        <div className="mb-1.5 flex flex-col items-start justify-between gap-1 sm:flex-row sm:items-center sm:gap-3">
                            <span className="min-w-0 truncate text-xs font-semibold text-[#526258]">{label}</span>
                            <span className="text-left text-xs text-[#87918a] sm:flex-none sm:text-right">{item.count} bookings{detailFor ? ` · ${detailFor(item)}` : ""}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-[#edf2e9]">
                            <span className="block h-full rounded-full bg-brand transition-all duration-500" style={{ width: `${Math.max(3, item.count / maximum * 100)}%` }} />
                        </div>
                    </div>;
                })}
            </div> : <p className="mb-0 py-5 text-center text-xs text-[#8b968e]">No booking activity yet.</p>}
        </section>
    );
}

function EmptyState({ icon: Icon, title, body }) {
    return <div className="grid min-h-[180px] justify-items-center content-center border-t border-[#eff0ec] p-6 text-center"><span className="mb-2 grid size-10 place-items-center rounded-xl bg-[#e9f0e2] text-[#4e745b]"><Icon size={21} /></span><h3 className="mb-1 font-display text-sm font-bold text-[#34463a]">{title}</h3><p className="mb-0 text-xs text-[#859087]">{body}</p></div>;
}
