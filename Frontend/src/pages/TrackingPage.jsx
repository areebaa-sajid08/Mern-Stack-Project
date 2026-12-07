import { useEffect, useState } from "react";
import { BadgeCheck, CalendarDays, MapPin, RefreshCw, RotateCw, ShieldCheck } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { apiRequest, formatDate } from "../lib/api.js";
import { useLanguage } from "../context/useLanguage.js";
import { buttonOutline, eyebrow } from "../lib/ui.js";

function statusStyle(status) {
    if (status === "Completed") return "border-[#b7e2c7] bg-[#e9f9ef] text-[#156936] dark:border-[#1f4d31] dark:bg-[#112a1b] dark:text-[#6ee79d]";
    if (status === "Cancelled" || status === "Rejected") {
        return "border-[#f0c6c0] bg-[#fdf0ee] text-[#9e2c1f] dark:border-[#5d2621] dark:bg-[#2d1412] dark:text-[#fca5a5]";
    }
    return "border-[#b9dfd6] bg-[#e6f4f1] text-[#0b5347] dark:border-[#1e5147] dark:bg-[#112e28] dark:text-[#6ee7c8]";
}

export default function TrackingPage() {
    const { token } = useParams();
    const { t } = useLanguage();
    const [tracking, setTracking] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notFound, setNotFound] = useState(false);
    const [retryKey, setRetryKey] = useState(0);

    useEffect(() => {
        let active = true;
        const timer = window.setTimeout(() => {
            setLoading(true);
            setError("");
            setNotFound(false);
            apiRequest(`/track/${encodeURIComponent(token)}`)
                .then(result => {
                    if (active) setTracking(result.data);
                })
                .catch(requestError => {
                    if (!active) return;
                    setTracking(null);
                    const status = requestError.cause?.response?.status;
                    if (status === 404) {
                        setNotFound(true);
                    } else {
                        setError(
                            status === 400
                                ? "This tracking link is invalid."
                                : "We couldn’t load this booking right now. Please try again."
                        );
                    }
                })
                .finally(() => {
                    if (active) setLoading(false);
                });
        }, 0);

        return () => {
            active = false;
            window.clearTimeout(timer);
        };
    }, [token, retryKey]);

    return (
        <main className="min-h-[calc(100dvh-var(--site-header-height))] bg-[var(--bg-canvas)] px-4 py-8 sm:px-6 sm:py-12">
            <div className="mx-auto w-full max-w-[680px]">
                <header className="mb-7 text-center">
                    <span className={eyebrow}>{t("publicTracker")}</span>
                    <h1 className="mb-2 mt-2 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                        {t("trackYourService")}<span className="text-accent">.</span>
                    </h1>
                    <p className="mb-0 text-sm text-ink-secondary">
                        Verified status progress and scheduled visit details.
                    </p>
                </header>

                {loading && (
                    <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-ink-muted" role="status" aria-live="polite">
                        <span className="size-5 animate-spin rounded-full border-2 border-line-strong border-t-brand" />
                        Loading booking updates…
                    </div>
                )}

                {!loading && (error || notFound) && (
                    <section className="surface-card rounded-2xl p-6 text-center sm:p-10" role={notFound ? "status" : "alert"}>
                        <span className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand">
                            <ShieldCheck size={22} />
                        </span>
                        <h2 className="mb-2 font-display text-xl font-bold text-ink">
                            {notFound ? "Tracking link not found" : "Unable to load updates"}
                        </h2>
                        <p className="mx-auto mb-6 max-w-md text-sm leading-relaxed text-ink-secondary">
                            {notFound ? "This tracking link may be incorrect or unavailable." : error}
                        </p>
                        <div className="flex flex-wrap justify-center gap-2">
                            {!notFound && (
                                <button
                                    className={`${buttonOutline} min-h-11`}
                                    type="button"
                                    onClick={() => setRetryKey(current => current + 1)}
                                >
                                    <RotateCw size={15} /> Try again
                                </button>
                            )}
                            <Link to="/" className={`${buttonOutline} min-h-11`}>
                                Back to Sahulat
                            </Link>
                        </div>
                    </section>
                )}

                {!loading && !error && !notFound && tracking && (
                    <article className="surface-card overflow-hidden rounded-2xl">
                        <div className="flex flex-col gap-4 border-b border-line bg-[var(--bg-muted)]/55 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-7">
                            <div className="min-w-0">
                                <span className="inline-block rounded-md bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-xs font-semibold text-brand">
                                    {tracking.bookingNumber}
                                </span>
                                <h2 className="mb-1 mt-3 break-words font-display text-xl font-extrabold text-ink sm:text-2xl">
                                    {tracking.serviceTitle}
                                </h2>
                                <p className="mb-0 text-sm text-ink-secondary">{tracking.categoryName}</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className={`inline-flex min-h-9 w-fit flex-none items-center rounded-full border px-3.5 py-1 text-xs font-bold ${statusStyle(tracking.status)}`}>
                                    {tracking.status}
                                </span>
                                <button
                                    type="button"
                                    className="grid size-9 place-items-center rounded-xl border border-line bg-[var(--bg-surface)] text-ink-secondary transition hover:text-ink"
                                    onClick={() => setRetryKey(current => current + 1)}
                                    aria-label="Refresh status"
                                    title="Refresh status"
                                >
                                    <RefreshCw size={15} />
                                </button>
                            </div>
                        </div>

                        <div className="grid gap-4 border-b border-line p-5 sm:grid-cols-2 sm:p-7">
                            <div className="flex min-w-0 items-start gap-3">
                                <span className="grid size-9 flex-none place-items-center rounded-xl bg-brand-soft text-brand">
                                    <CalendarDays size={17} />
                                </span>
                                <div className="min-w-0">
                                    <p className="mb-0.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">Scheduled visit</p>
                                    <p className="mb-0 break-words text-sm font-semibold text-ink">{formatDate(tracking.scheduledAt)}</p>
                                </div>
                            </div>
                            <div className="flex min-w-0 items-start gap-3">
                                <span className="grid size-9 flex-none place-items-center rounded-xl bg-accent-soft text-accent-deep">
                                    <MapPin size={17} />
                                </span>
                                <div className="min-w-0">
                                    <p className="mb-0.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">Service area</p>
                                    <p className="mb-0 break-words text-sm font-semibold text-ink">{tracking.area || "Area not provided"}</p>
                                </div>
                            </div>
                            <div className="flex min-w-0 items-start gap-3 sm:col-span-2">
                                <span className="grid size-9 flex-none place-items-center rounded-xl bg-brand-soft text-brand">
                                    <BadgeCheck size={17} />
                                </span>
                                <div className="min-w-0">
                                    <p className="mb-0.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">Assigned professional</p>
                                    <p className="mb-0 flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                                        {tracking.provider.firstName}
                                        {tracking.provider.verified && (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand">
                                                <BadgeCheck size={13} /> Verified
                                            </span>
                                        )}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <section className="p-5 sm:p-7" aria-labelledby="tracking-timeline-heading">
                            <h3 id="tracking-timeline-heading" className="mb-5 font-display text-base font-bold text-ink">
                                {t("statusTimeline")}
                            </h3>
                            {tracking.timeline.length > 0 ? (
                                <ol className="grid">
                                    {tracking.timeline.map((item, index) => (
                                        <li
                                            className="relative grid grid-cols-[20px_minmax(0,1fr)] gap-x-3.5 pb-5 last:pb-0"
                                            key={`${item.status}-${item.changedAt}-${index}`}
                                        >
                                            {index < tracking.timeline.length - 1 && (
                                                <span className="absolute start-[9px] top-5 h-[calc(100%-10px)] w-0.5 bg-line-strong" aria-hidden="true" />
                                            )}
                                            <span
                                                className={`relative z-10 mt-0.5 size-5 rounded-full border-4 border-[var(--bg-surface)] ${
                                                    index === tracking.timeline.length - 1 ? "bg-brand ring-2 ring-brand/25" : "bg-line-strong"
                                                }`}
                                                aria-hidden="true"
                                            />
                                            <div className="min-w-0">
                                                <p className="mb-0.5 text-sm font-bold text-ink">{item.status}</p>
                                                <time className="text-xs text-ink-muted" dateTime={item.changedAt}>
                                                    {formatDate(item.changedAt)}
                                                </time>
                                            </div>
                                        </li>
                                    ))}
                                </ol>
                            ) : (
                                <p className="mb-0 text-sm text-ink-secondary">No status updates are available yet.</p>
                            )}
                        </section>

                        <p className="mb-0 border-t border-line bg-[var(--bg-muted)] px-5 py-3.5 text-center text-xs text-ink-muted sm:px-7">
                            Limited public view. Sign in to your Sahulat account for full details and live Socket.IO alerts.
                        </p>
                    </article>
                )}
            </div>
        </main>
    );
}
