import { ArrowUpRight, BadgeCheck, Info, MapPin, Star } from "lucide-react";
import { Link } from "react-router-dom";
import { formatMoney } from "../lib/api.js";
import { useLanguage } from "../context/useLanguage.js";

const serviceImages = [
    "https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=900&q=85",
    "https://images.unsplash.com/photo-1621905251918-48416bd8575a?auto=format&fit=crop&w=900&q=85",
    "https://images.unsplash.com/photo-1620626011761-996317b8d101?auto=format&fit=crop&w=900&q=85",
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=85"
];

export default function ServiceCard({ service, index = 0, onSelect, onInspect }) {
    const { t } = useLanguage();
    const categoryName = service.category?.name || t("homeServices");
    const image = service.image || service.provider?.profileImage || serviceImages[index % serviceImages.length];
    const rating = service.ratingSummary;
    const providerId = service.provider?._id;

    return (
        <article
            data-reveal="scale"
            className="surface-card group flex min-w-0 flex-col overflow-hidden rounded-2xl transition duration-200 hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[var(--shadow-elevated)]"
        >
            <button
                type="button"
                className="relative block aspect-[16/10] w-full overflow-hidden bg-brand-soft text-start"
                onClick={() => (onInspect ? onInspect(service) : onSelect(service))}
                aria-label={`${t("viewDetails")}: ${service.title}`}
            >
                <img
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    src={image}
                    alt=""
                    loading="lazy"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                <span className="absolute bottom-3 start-3 max-w-[calc(100%-84px)] truncate rounded-lg bg-[#0c1c17]/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
                    {categoryName}
                </span>
                <span className="absolute bottom-3 end-3 inline-flex items-center gap-1 rounded-lg bg-white/95 px-2 py-1 text-[11px] font-bold text-[#141f1b] shadow-sm">
                    <Star size={11} className="fill-[#f59e0b] text-[#f59e0b]" />
                    {rating?.totalReviews > 0 ? rating.averageRating.toFixed(1) : t("noReviewsYet")}
                </span>
            </button>

            <div className="flex min-w-0 flex-1 flex-col p-4">
                <div className="flex min-w-0 items-start justify-between gap-2">
                    <h3 className="min-w-0 break-words font-display text-[15px] font-bold leading-snug tracking-tight text-ink">
                        <button
                            type="button"
                            className="min-h-0 text-start hover:text-brand"
                            onClick={() => (onInspect ? onInspect(service) : onSelect(service))}
                        >
                            {service.title}
                        </button>
                    </h3>
                    <span className="inline-flex flex-none items-center gap-1 rounded-md bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand">
                        <BadgeCheck size={12} />
                        {t("verified")}
                    </span>
                </div>

                <p className="mb-4 mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-ink-secondary">
                    {service.description}
                </p>

                <div className="flex items-center gap-2.5 border-y border-line py-3">
                    <span className="grid size-8 flex-none place-items-center overflow-hidden rounded-lg bg-brand-soft text-xs font-bold text-brand">
                        {service.provider?.profileImage
                            ? <img className="h-full w-full object-cover" src={service.provider.profileImage} alt="" />
                            : service.provider?.name?.slice(0, 1).toUpperCase() || "S"}
                    </span>
                    <div className="grid min-w-0 gap-0.5">
                        {providerId ? (
                            <Link
                                to={`/providers/${providerId}`}
                                className="truncate text-xs font-semibold text-ink hover:text-brand hover:underline"
                            >
                                {service.provider?.name || "Verified professional"}
                            </Link>
                        ) : (
                            <strong className="truncate text-xs font-semibold text-ink">
                                {service.provider?.name || "Verified professional"}
                            </strong>
                        )}
                        <span className="flex min-w-0 items-center gap-1 text-[11px] text-ink-muted">
                            <MapPin size={11} className="flex-none text-accent" />
                            <span className="truncate">{service.location}</span>
                        </span>
                    </div>
                </div>

                <div className="flex min-w-0 items-center justify-between gap-2 pt-3">
                    <div className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                            {t("fixedRate")}
                        </span>
                        <strong className="font-display text-base font-extrabold text-ink tabular-nums">
                            {formatMoney(service.price)}
                        </strong>
                    </div>
                    <div className="flex items-center gap-1.5">
                        {onInspect && (
                            <button
                                type="button"
                                className="grid size-10 place-items-center rounded-xl border border-line bg-[var(--bg-surface)] text-ink-secondary transition hover:border-brand/40 hover:text-brand"
                                onClick={() => onInspect(service)}
                                aria-label={`${t("viewDetails")}: ${service.title}`}
                                title={t("viewDetails")}
                            >
                                <Info size={16} />
                            </button>
                        )}
                        <button
                            type="button"
                            className="inline-flex min-h-10 flex-none items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-brand px-3.5 text-xs font-semibold text-white transition hover:bg-brand-hover"
                            onClick={() => onSelect(service)}
                        >
                            {t("bookNow")}
                            <ArrowUpRight size={14} />
                        </button>
                    </div>
                </div>
            </div>
        </article>
    );
}
