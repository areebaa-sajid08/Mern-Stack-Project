import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, BadgeCheck, CalendarDays, MapPin, Phone, Star } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { apiRequest, formatDate, formatMoney } from "../lib/api.js";
import { useLanguage } from "../context/useLanguage.js";
import BookingDialog from "../components/BookingDialog.jsx";
import { buttonOutline, buttonPrimary, eyebrow } from "../lib/ui.js";

export default function ProviderProfilePage() {
    const { id } = useParams();
    const { t } = useLanguage();
    const [provider, setProvider] = useState(null);
    const [reviews, setReviews] = useState([]);
    const [summary, setSummary] = useState({ averageRating: 0, totalReviews: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });
    const [availability, setAvailability] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [selectedService, setSelectedService] = useState(null);

    useEffect(() => {
        let active = true;
        const timer = window.setTimeout(() => {
            setLoading(true);
            Promise.all([
                apiRequest(`/providers/${id}`),
                apiRequest(`/providers/${id}/reviews`),
                apiRequest(`/providers/${id}/availability`)
            ])
                .then(([providerRes, reviewsRes, availRes]) => {
                    if (!active) return;
                    setProvider(providerRes.data);
                    setReviews(reviewsRes.data?.reviews || []);
                    if (reviewsRes.data?.summary) setSummary(reviewsRes.data.summary);
                    setAvailability(availRes.data?.availability || []);
                    setError("");
                })
                .catch(requestError => {
                    if (active) setError(requestError.message);
                })
                .finally(() => {
                    if (active) setLoading(false);
                });
        }, 0);
        return () => {
            active = false;
            window.clearTimeout(timer);
        };
    }, [id]);

    return (
        <>
            <main className="mx-auto min-h-[calc(100dvh-var(--site-header-height))] w-full max-w-[1160px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-14">
                <div className="mb-6">
                    <Link to="/" className={`${buttonOutline} min-h-10 px-3.5 text-xs`}>
                        <ArrowLeft size={15} className="rtl:rotate-180" /> {t("backToMarketplace")}
                    </Link>
                </div>

                {loading ? (
                    <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-ink-muted">
                        <span className="size-5 animate-spin rounded-full border-2 border-line-strong border-t-brand" />
                        Loading provider profile…
                    </div>
                ) : error || !provider ? (
                    <section className="surface-card rounded-2xl p-8 text-center">
                        <h1 className="mb-2 font-display text-xl font-bold text-ink">Provider not available</h1>
                        <p className="mb-5 text-sm text-ink-secondary">{error || "Could not load this provider profile."}</p>
                        <Link to="/" className={buttonPrimary}>{t("backToMarketplace")}</Link>
                    </section>
                ) : (
                    <div className="grid gap-6">
                        <section className="surface-card grid gap-6 rounded-3xl p-6 sm:p-8 lg:grid-cols-[1.35fr_.65fr] lg:items-center">
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                                <span className="grid size-16 flex-none place-items-center overflow-hidden rounded-2xl bg-brand text-2xl font-extrabold text-white shadow-sm">
                                    {provider.profileImage
                                        ? <img className="h-full w-full object-cover" src={provider.profileImage} alt="" />
                                        : provider.name?.slice(0, 1).toUpperCase()}
                                </span>
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className={eyebrow}>{t("providerProfile")}</span>
                                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-bold text-brand">
                                            <BadgeCheck size={13} /> {t("verified")}
                                        </span>
                                    </div>
                                    <h1 className="mb-2 mt-2 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                                        {provider.name}
                                    </h1>
                                    <p className="mb-3 text-sm leading-relaxed text-ink-secondary">
                                        {provider.providerProfile?.bio || t("everyProfessionalReviewed")}
                                    </p>
                                    <div className="flex flex-wrap gap-4 text-xs text-ink-muted">
                                        {provider.address && (
                                            <span className="inline-flex items-center gap-1.5">
                                                <MapPin size={14} className="text-accent" /> {provider.address}
                                            </span>
                                        )}
                                        {provider.phone && (
                                            <span className="inline-flex items-center gap-1.5">
                                                <Phone size={14} className="text-brand" /> {provider.phone}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="rounded-2xl border border-line bg-[var(--bg-muted)] p-4">
                                <div className="mb-3 flex items-baseline justify-between">
                                    <span className="inline-flex items-center gap-1.5 font-display text-2xl font-extrabold text-ink tabular-nums">
                                        <Star size={20} className="fill-[#f59e0b] text-[#f59e0b]" />
                                        {summary.totalReviews > 0 ? summary.averageRating.toFixed(1) : "—"}
                                    </span>
                                    <span className="text-xs font-semibold text-ink-muted">
                                        {summary.totalReviews} {t("reviewsCount")}
                                    </span>
                                </div>
                                <div className="grid gap-1.5">
                                    {[5, 4, 3, 2, 1].map(stars => {
                                        const count = summary.distribution?.[stars] || 0;
                                        const pct = summary.totalReviews ? (count / summary.totalReviews) * 100 : 0;
                                        return (
                                            <div key={stars} className="grid grid-cols-[24px_1fr_24px] items-center gap-2 text-[11px]">
                                                <span className="font-semibold text-ink-secondary">{stars}★</span>
                                                <div className="h-1.5 overflow-hidden rounded-full bg-line">
                                                    <span className="block h-full rounded-full bg-[#f59e0b]" style={{ width: `${pct}%` }} />
                                                </div>
                                                <span className="text-end text-ink-muted tabular-nums">{count}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </section>

                        <section>
                            <h2 className="mb-4 font-display text-xl font-extrabold text-ink">
                                {t("offeredServices")} ({provider.services?.length || 0})
                            </h2>
                            <div className="grid gap-4 md:grid-cols-2">
                                {(provider.services || []).map(service => (
                                    <article key={service._id} className="surface-card flex flex-col justify-between gap-4 overflow-hidden rounded-2xl p-5">
                                        <div>
                                            {service.image && (
                                                <div className="mb-4 aspect-[16/9] w-full overflow-hidden rounded-xl border border-line bg-brand-soft">
                                                    <img src={service.image} alt={service.title} className="h-full w-full object-cover" />
                                                </div>
                                            )}
                                            <span className="inline-block rounded-md bg-brand-soft px-2.5 py-0.5 text-[11px] font-bold text-brand">
                                                {service.category?.name || t("homeServices")}
                                            </span>
                                            <h3 className="mb-1.5 mt-2.5 font-display text-lg font-bold text-ink">{service.title}</h3>
                                            <p className="mb-3 text-xs leading-relaxed text-ink-secondary">{service.description}</p>
                                            <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                                                <MapPin size={13} className="text-accent" /> {service.location}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between border-t border-line pt-3.5">
                                            <strong className="font-display text-lg font-extrabold text-ink tabular-nums">
                                                {formatMoney(service.price)}
                                            </strong>
                                            <button
                                                type="button"
                                                className={`${buttonPrimary} min-h-10 px-4 text-xs`}
                                                onClick={() => setSelectedService({ ...service, provider })}
                                            >
                                                {t("bookNow")} <ArrowUpRight size={14} />
                                            </button>
                                        </div>
                                    </article>
                                ))}
                            </div>
                        </section>

                        <div className="grid gap-6 lg:grid-cols-[.9fr_1.1fr]">
                            <section className="surface-card rounded-2xl p-5 sm:p-6">
                                <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold text-ink">
                                    <CalendarDays size={18} className="text-brand" /> {t("upcomingSlots")}
                                </h2>
                                {availability.length ? (
                                    <div className="grid gap-3">
                                        {availability.slice(0, 5).map(day => (
                                            <div key={day.date} className="rounded-xl border border-line bg-[var(--bg-muted)]/60 p-3">
                                                <strong className="mb-2 block font-mono text-xs font-bold text-ink">{day.date}</strong>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {day.slots.length ? day.slots.map(slot => (
                                                        <span
                                                            key={slot}
                                                            className="rounded-lg border border-line bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] font-semibold text-brand"
                                                        >
                                                            {slot}
                                                        </span>
                                                    )) : <span className="text-xs text-ink-muted">Unavailable</span>}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="m-0 text-xs leading-relaxed text-ink-secondary">
                                        Open schedule — choose any future date and time when booking.
                                    </p>
                                )}
                            </section>

                            <section className="surface-card rounded-2xl p-5 sm:p-6">
                                <h2 className="mb-4 font-display text-lg font-bold text-ink">
                                    {t("customerReviews")} ({summary.totalReviews})
                                </h2>
                                {reviews.length ? (
                                    <div className="grid gap-3">
                                        {reviews.map(review => (
                                            <article key={review._id} className="rounded-xl border border-line bg-[var(--bg-muted)]/50 p-4">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div>
                                                        <strong className="block text-xs font-bold text-ink">
                                                            {review.customer?.name || "Customer"}
                                                        </strong>
                                                        {review.service?.title && (
                                                            <span className="text-[11px] text-ink-muted">{review.service.title}</span>
                                                        )}
                                                    </div>
                                                    <span className="inline-flex items-center gap-1 rounded-md bg-[#fef7e2] px-2 py-0.5 text-xs font-bold text-[#8a5508] dark:bg-[#2c220e] dark:text-[#fbbf24]">
                                                        <Star size={12} className="fill-current" /> {review.rating}.0
                                                    </span>
                                                </div>
                                                {review.comment && (
                                                    <p className="mb-1.5 mt-2 text-xs leading-relaxed text-ink-secondary">{review.comment}</p>
                                                )}
                                                <time className="text-[11px] text-ink-muted">
                                                    {formatDate(review.createdAt, { dateStyle: "medium" })}
                                                </time>
                                            </article>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="m-0 text-xs text-ink-muted">No reviews yet for this provider.</p>
                                )}
                            </section>
                        </div>
                    </div>
                )}
            </main>

            {selectedService && <BookingDialog service={selectedService} onClose={() => setSelectedService(null)} />}
        </>
    );
}
