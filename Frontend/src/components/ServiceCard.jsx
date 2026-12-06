import { ArrowUpRight, BadgeCheck, MapPin } from "lucide-react";
import { formatMoney } from "../lib/api.js";
import { useLanguage } from "../context/useLanguage.js";

const serviceImages = [
    "https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=900&q=85",
    "https://images.unsplash.com/photo-1621905251918-48416bd8575a?auto=format&fit=crop&w=900&q=85",
    "https://images.unsplash.com/photo-1620626011761-996317b8d101?auto=format&fit=crop&w=900&q=85",
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=85"
];

export default function ServiceCard({ service, index = 0, onSelect }) {


    const { t } = useLanguage();
    const categoryName = service.category?.name || t("homeServices");
    const image = service.image || service.provider?.profileImage || serviceImages[index % serviceImages.length];

    return (
        <article data-reveal="scale" className="min-w-0 overflow-hidden rounded-xl border border-[#e7e9e2] bg-white shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-xl">
            <button className="group relative block aspect-[4/3] w-full overflow-hidden bg-brand-soft text-left" onClick={() => onSelect(service)} aria-label={`${t("bookNow")}: ${service.title}`}>
                <img className="h-full w-full object-cover transition duration-500 group-hover:scale-105" src={image} alt="" loading="lazy" />
                <span className="absolute bottom-3 left-3 max-w-[calc(100%-56px)] truncate rounded-md border border-white/40 bg-[#162f22]/60 px-2 py-1.5 text-xs font-bold text-white backdrop-blur">{categoryName}</span>
                <span className="absolute right-3 top-3 grid size-8 place-items-center rounded-full border border-white/60 bg-white/90 text-[#32493b]"><ArrowUpRight size={17} /></span>
            </button>
            <div className="min-w-0 p-4">
                <div className="flex min-w-0 items-start justify-between gap-2">
                    <h3 className="min-w-0 break-words font-display text-sm font-bold tracking-tight text-[#26382e]">{service.title}</h3>
                    <span className="flex flex-none items-center gap-1 text-xs font-bold text-brand"><BadgeCheck size={13} /> {t("verified")}</span>
                </div>
                <p className="my-2.5 line-clamp-2 min-h-10 text-xs leading-relaxed text-[#839087]">{service.description}</p>
                <div className="flex items-center gap-2 border-b border-[#f0f1ed] pb-3.5">
                    <span className="grid size-[34px] flex-none place-items-center overflow-hidden rounded-full bg-brand-soft text-xs font-bold text-[#365342]">
                        {service.provider?.profileImage
                            ? <img className="h-full w-full object-cover" src={service.provider.profileImage} alt="" />
                            : service.provider?.name?.slice(0, 1).toUpperCase() || "S"}
                    </span>
                    <div className="min-w-0 grid gap-1">
                        <strong className="truncate text-xs font-bold text-[#516058]">{service.provider?.name || "Verified professional"}</strong>
                        <span className="flex min-w-0 items-center gap-1 text-xs text-[#9aa39c]"><MapPin size={12} /><span className="truncate">{service.location}</span></span>
                    </div>
                </div>
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 pt-3">
                    <span className="min-w-0 text-xs text-[#89938a]"><strong className="font-display text-[15px] text-[#1b3d30]">{formatMoney(service.price)}</strong> <small>/ service</small></span>
                    <button className="inline-flex min-h-8 flex-none items-center justify-center whitespace-nowrap rounded-lg border border-[#d9dfd8] px-3 text-xs font-bold text-brand transition hover:bg-[#f8fbf6]" onClick={() => onSelect(service)}>{t("bookNow")}</button>
                </div>
            </div>
        </article>
    );
}
