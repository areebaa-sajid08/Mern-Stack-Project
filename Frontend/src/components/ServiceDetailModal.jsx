import { useEffect, useState } from "react";
import { ArrowUpRight, BadgeCheck, MapPin, Star, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { apiRequest, formatDate, formatMoney } from "../lib/api.js";
import { useLanguage } from "../context/useLanguage.js";
import Modal from "./Modal.jsx";
import { buttonOutline, buttonPrimary } from "../lib/ui.js";

export default function ServiceDetailModal({ service, onClose, onBook }) {
    const { t } = useLanguage();
    const [reviews, setReviews] = useState([]);
    const [summary, setSummary] = useState(service.ratingSummary || { averageRating: 0, totalReviews: 0 });
    const [loadingReviews, setLoadingReviews] = useState(true);

    useEffect(() => {
        let active = true;
        apiRequest(`/services/${service._id}/reviews`)
            .then(result => {
                if (!active) return;
                setReviews(result.data?.reviews || []);
                if (result.data?.summary) setSummary(result.data.summary);
            })
            .catch(() => {
                if (active) setReviews([]);
            })
            .finally(() => {
                if (active) setLoadingReviews(false);
            });
        return () => {
            active = false;
        };
    }, [service._id]);

    const providerId = service.provider?._id;

    return (
        <Modal
            title={service.title}
            eyebrow={service.category?.name || t("serviceDetailsEyebrow")}
            onClose={onClose}
            size="modal-wide"
        >
            <div className="grid gap-5">
                {service.image && (
                    <div className="aspect-[16/9] w-full overflow-hidden rounded-xl border border-line bg-brand-soft">
                        <img src={service.image} alt={service.title} className="h-full w-full object-cover" />
                    </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-[var(--bg-muted)] p-4">
                    <div>
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                            {t("fixedRate")}
                        </span>
                        <strong className="font-display text-2xl font-extrabold text-brand tabular-nums">
                            {formatMoney(service.price)}
                        </strong>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-ink-secondary">
                            <MapPin size={14} className="text-accent" />
                            {service.location}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-brand-soft px-3 py-1.5 text-xs font-bold text-brand tabular-nums">
                            <Star size={14} className="fill-current" />
                            {summary.totalReviews > 0
                                ? `${summary.averageRating.toFixed(1)} (${summary.totalReviews})`
                                : t("noReviewsYet")}
                        </span>
                    </div>
                </div>

                <div>
                    <h3 className="mb-1.5 font-display text-sm font-bold text-ink">{t("serviceDetailsEyebrow")}</h3>
                    <p className="m-0 text-sm leading-relaxed text-ink-secondary">{service.description}</p>
                </div>

                {service.provider && (
                    <div className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center">
                        <div className="flex min-w-0 items-center gap-3">
                            <span className="grid size-11 flex-none place-items-center overflow-hidden rounded-xl bg-brand-soft font-display text-sm font-extrabold text-brand">
                                {service.provider.profileImage
                                    ? <img className="h-full w-full object-cover" src={service.provider.profileImage} alt="" />
                                    : service.provider.name?.slice(0, 1).toUpperCase() || "P"}
                            </span>
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                    <strong className="truncate text-sm font-bold text-ink">{service.provider.name}</strong>
                                    <BadgeCheck size={15} className="flex-none text-brand" />
                                </div>
                                <p className="m-0 line-clamp-2 text-xs text-ink-muted">
                                    {service.provider.providerProfile?.bio || t("everyProfessionalReviewed")}
                                </p>
                            </div>
                        </div>
                        {providerId && (
                            <Link
                                to={`/providers/${providerId}`}
                                onClick={onClose}
                                className={`${buttonOutline} min-h-9 flex-none px-3 text-xs`}
                            >
                                <UserRound size={14} /> {t("viewProviderProfile")}
                            </Link>
                        )}
                    </div>
                )}

                <div>
                    <h3 className="mb-2.5 font-display text-sm font-bold text-ink">
                        {t("customerReviews")} ({summary.totalReviews})
                    </h3>
                    {loadingReviews ? (
                        <p className="m-0 text-xs text-ink-muted">Loading reviews…</p>
                    ) : reviews.length ? (
                        <div className="scrollbar-hint grid max-h-52 gap-2.5 overflow-y-auto pe-1">
                            {reviews.map(review => (
                                <article
                                    key={review._id}
                                    className="rounded-xl border border-line bg-[var(--bg-muted)]/60 p-3"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <strong className="text-xs font-bold text-ink">
                                            {review.customer?.name || "Customer"}
                                        </strong>
                                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#b45309] dark:text-[#fbbf24]">
                                            <Star size={12} className="fill-current" />
                                            {review.rating}.0
                                        </span>
                                    </div>
                                    {review.comment && (
                                        <p className="mb-1 mt-1.5 text-xs leading-relaxed text-ink-secondary">
                                            {review.comment}
                                        </p>
                                    )}
                                    <time className="text-[11px] text-ink-muted">
                                        {formatDate(review.createdAt, { dateStyle: "medium" })}
                                    </time>
                                </article>
                            ))}
                        </div>
                    ) : (
                        <p className="m-0 rounded-xl border border-dashed border-line p-4 text-center text-xs text-ink-muted">
                            No customer reviews for this service yet.
                        </p>
                    )}
                </div>

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    {providerId && (
                        <Link
                            to={`/providers/${providerId}`}
                            onClick={onClose}
                            className={`${buttonOutline} w-full sm:w-auto`}
                        >
                            {t("providerProfile")}
                        </Link>
                    )}
                    <button
                        type="button"
                        className={`${buttonPrimary} w-full sm:w-auto`}
                        onClick={() => {
                            onClose();
                            onBook(service);
                        }}
                    >
                        {t("bookNow")}
                        <ArrowUpRight size={16} />
                    </button>
                </div>
            </div>
        </Modal>
    );
}
