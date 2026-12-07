import { useEffect, useMemo, useRef, useState } from "react";
import {
    ArrowDown,
    ArrowRight,
    ArrowUpRight,
    BadgeCheck,
    Check,
    ChevronRight,
    Droplets,
    HeartHandshake,
    MapPin,
    Search,
    ShieldCheck,
    SlidersHorizontal,
    Sparkles,
    Wrench,
    Zap
} from "lucide-react";
import { Link } from "react-router-dom";
import { apiRequest } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import { useLanguage } from "../context/useLanguage.js";
import BookingDialog from "../components/BookingDialog.jsx";
import BrandLogo from "../components/BrandLogo.jsx";
import ServiceCard from "../components/ServiceCard.jsx";
import ServiceDetailModal from "../components/ServiceDetailModal.jsx";
import useScrollReveal from "../hooks/useScrollReveal.js";
import { loadGsap } from "../lib/gsap.js";

const categoryIcons = {
    "home-cleaning": Sparkles,
    plumbing: Droplets,
    electrical: Zap,
    "appliance-repair": Wrench,
    "beauty-wellness": HeartHandshake
};

const fallbackCategories = [
    { name: "Home Cleaning", slug: "home-cleaning" },
    { name: "Plumbing", slug: "plumbing" },
    { name: "Electrical", slug: "electrical" },
    { name: "Appliance Repair", slug: "appliance-repair" },
    { name: "Beauty and Wellness", slug: "beauty-wellness" }
];

export default function MarketplacePage() {
    const { user } = useAuth();
    const { language, t } = useLanguage();
    const pageRef = useRef(null);
    const typewriterRef = useRef(null);
    const cursorRef = useRef(null);
    const [categories, setCategories] = useState([]);
    const [services, setServices] = useState([]);
    const [activeCategory, setActiveCategory] = useState("");
    const [areaFilter, setAreaFilter] = useState("");
    const [sortBy, setSortBy] = useState("newest");
    const [search, setSearch] = useState("");
    const [searchInput, setSearchInput] = useState("");
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [retryKey, setRetryKey] = useState(0);
    const [selectedService, setSelectedService] = useState(null);
    const [inspectedService, setInspectedService] = useState(null);

    useEffect(() => {
        let current = true;
        apiRequest("/categories")
            .then(result => {
                if (current) setCategories(result.data || []);
            })
            .catch(error => {
                if (current) setLoadError(error.message);
            });
        return () => {
            current = false;
        };
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(async () => {
            setLoading(true);
            try {
                const params = new URLSearchParams();
                const selectedCategory = categories.find(category => category.name === activeCategory);
                if (selectedCategory) params.set("category", selectedCategory._id);
                if (search.trim()) params.set("search", search.trim());
                const result = await apiRequest(`/services${params.size ? `?${params}` : ""}`);
                const fetchedServices = result.data || [];
                setServices(
                    activeCategory && !selectedCategory
                        ? fetchedServices.filter(service => service.category?.name?.toLowerCase() === activeCategory.toLowerCase())
                        : fetchedServices
                );
                setLoadError("");
            } catch (error) {
                setServices([]);
                setLoadError(error.message);
            } finally {
                setLoading(false);
            }
        }, search ? 220 : 0);
        return () => window.clearTimeout(timer);
    }, [activeCategory, categories, retryKey, search]);

    const availableAreas = useMemo(() => {
        const areas = new Set();
        services.forEach(service => {
            if (service.location?.trim()) areas.add(service.location.trim());
        });
        return [...areas].sort((a, b) => a.localeCompare(b));
    }, [services]);

    const displayedServices = useMemo(() => {
        const filtered = areaFilter
            ? services.filter(service => service.location?.trim() === areaFilter)
            : services;
        if (sortBy === "price_asc") return [...filtered].sort((a, b) => Number(a.price) - Number(b.price));
        if (sortBy === "price_desc") return [...filtered].sort((a, b) => Number(b.price) - Number(a.price));
        return filtered;
    }, [areaFilter, services, sortBy]);

    const title = activeCategory || t("popularServices");
    const steps = [
        { number: "01", title: t("stepOneTitle"), body: t("stepOneBody") },
        { number: "02", title: t("stepTwoTitle"), body: t("stepTwoBody") },
        { number: "03", title: t("stepThreeTitle"), body: t("stepThreeBody") }
    ];
    const visibleCategories = useMemo(
        () => (categories.length ? categories : fallbackCategories.map(category => ({ ...category, _id: category.name }))),
        [categories]
    );
    const revealKey = `${visibleCategories.map(category => category._id).join(",")}:${displayedServices.map(service => service._id).join(",")}`;

    useScrollReveal(pageRef, revealKey);

    useEffect(() => {
        const root = pageRef.current;
        if (!root) return undefined;

        let cancelled = false;
        let media;
        loadGsap().then(gsap => {
            if (cancelled) return;
            media = gsap.matchMedia();
            media.add("(prefers-reduced-motion: no-preference)", () => {
                const typewriter = typewriterRef.current;
                const cursor = cursorRef.current;
                const phrase = typewriter?.dataset.typewriter || "";
                const progress = { characters: 0 };
                const context = gsap.context(() => {
                    const intro = gsap.timeline({ defaults: { ease: "power3.out" } });
                    intro.fromTo("[data-hero-kicker]", { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.45 });
                    intro.fromTo("[data-hero-title]", { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.6 }, "-=0.16");
                    if (typewriter && phrase) {
                        typewriter.textContent = "";
                        intro.to(progress, {
                            characters: phrase.length,
                            duration: 0.95,
                            ease: "none",
                            onUpdate: () => {
                                typewriter.textContent = phrase.slice(0, Math.floor(progress.characters));
                            }
                        }, "-=0.08");
                    }
                    intro.fromTo("[data-hero-description]", { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.45 }, "-=0.22");
                    intro.fromTo("[data-hero-search]", { autoAlpha: 0, y: 14, scale: 0.99 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.45 }, "-=0.2");
                    intro.fromTo("[data-hero-proof]", { autoAlpha: 0, x: -10 }, { autoAlpha: 1, x: 0, duration: 0.38 }, "-=0.16");
                    intro.fromTo("[data-hero-media]", { autoAlpha: 0, scale: 0.96, y: 16 }, { autoAlpha: 1, scale: 1, y: 0, duration: 0.75, ease: "power3.out" }, 0.12);
                    intro.fromTo("[data-hero-badge]", { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.4, stagger: 0.1 }, "-=0.35");
                    if (cursor) {
                        gsap.to(cursor, { autoAlpha: 0, duration: 0.45, repeat: -1, yoyo: true, ease: "none", delay: 0.8 });
                    }
                }, root);

                return () => {
                    context.revert();
                    if (typewriter && phrase) typewriter.textContent = phrase;
                };
            });
        }).catch(error => console.error("Could not load marketplace animations:", error));

        return () => {
            cancelled = true;
            media?.revert();
        };
    }, [language]);

    function chooseCategory(name) {
        setActiveCategory(current => (current === name ? "" : name));
        setAreaFilter("");
    }

    function submitSearch(event) {
        event.preventDefault();
        setSearch(searchInput);
        document.querySelector("#services")?.scrollIntoView({ behavior: "smooth" });
    }

    return (
        <>
            <main ref={pageRef} className="text-ink">
                {/* Architectural Hero */}
                <section className="relative overflow-hidden border-b border-line bg-[var(--bg-surface)] py-10 sm:py-14 lg:py-20">
                    <div
                        className="pointer-events-none absolute inset-0 opacity-[0.35] dark:opacity-[0.15]"
                        style={{
                            backgroundImage:
                                "radial-gradient(var(--border-strong) 1px, transparent 1px)",
                            backgroundSize: "24px 24px"
                        }}
                    />
                    <div className="relative mx-auto grid w-full max-w-[1280px] grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1.08fr_.92fr] lg:gap-14 lg:px-8">
                        <div className="min-w-0">
                            <span
                                data-hero-kicker
                                className="inline-flex items-center gap-2 rounded-full border border-line bg-[var(--bg-muted)] px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-brand"
                            >
                                <span className="size-2 rounded-full bg-accent" />
                                {t("heroKicker")}
                            </span>

                            <h1
                                data-hero-title
                                aria-label={t("heroTitleFull")}
                                className={`mb-5 mt-5 font-display text-[clamp(38px,6.5vw,66px)] font-extrabold text-ink ${
                                    language === "ur" ? "leading-[1.35] tracking-normal" : "leading-[1.03] tracking-[-0.04em]"
                                }`}
                            >
                                {t("heroTitleStart")}
                                <br />
                                <span className="text-brand">
                                    <span ref={typewriterRef} data-typewriter={t("heroTitleEnd")}>
                                        {t("heroTitleEnd")}
                                    </span>
                                    <span
                                        ref={cursorRef}
                                        data-type-cursor
                                        aria-hidden="true"
                                        className="ms-1 inline-block h-[0.76em] w-[3px] translate-y-1 rounded-full bg-accent"
                                    />
                                </span>
                            </h1>

                            <p data-hero-description className="mb-7 max-w-[490px] text-base leading-relaxed text-ink-secondary">
                                {t("heroDescription")}
                            </p>

                            <form
                                data-hero-search
                                className="surface-card grid w-full max-w-[540px] grid-cols-[20px_minmax(0,1fr)] items-center gap-2.5 rounded-2xl p-2 sm:flex sm:h-[60px] sm:gap-3 sm:ps-4 sm:pe-1.5"
                                onSubmit={submitSearch}
                            >
                                <Search size={19} className="flex-none text-ink-muted" />
                                <input
                                    className="min-w-0 w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted"
                                    aria-label={t("searchServices")}
                                    value={searchInput}
                                    onChange={event => setSearchInput(event.target.value)}
                                    placeholder={t("searchPlaceholder")}
                                />
                                <button
                                    className="col-span-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-hover sm:col-span-1 sm:w-auto sm:flex-none"
                                    type="submit"
                                >
                                    {t("findPro")}
                                    <ArrowUpRight size={16} />
                                </button>
                            </form>

                            <div data-hero-proof className="mt-7 flex flex-wrap items-center gap-6">
                                <div className="flex items-center gap-3">
                                    <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand">
                                        <ShieldCheck size={19} />
                                    </span>
                                    <div className="grid gap-0.5">
                                        <strong className="text-xs font-bold text-ink">{t("trustTitle")}</strong>
                                        <span className="text-xs text-ink-muted">{t("everyProfessionalReviewed")}</span>
                                    </div>
                                </div>
                                <div className="hidden h-8 w-px bg-line sm:block" />
                                <div className="flex items-center gap-4 text-xs text-ink-secondary">
                                    <span>
                                        <strong className="font-display text-sm font-extrabold text-ink tabular-nums">
                                            {visibleCategories.length}
                                        </strong>{" "}
                                        categories
                                    </span>
                                    <span>
                                        <strong className="font-display text-sm font-extrabold text-ink tabular-nums">
                                            {services.length}
                                        </strong>{" "}
                                        active services
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div data-hero-media className="relative mx-auto w-full max-w-[540px]">
                            <div className="overflow-hidden rounded-3xl border border-line bg-[var(--bg-subtle)] shadow-[var(--shadow-elevated)]">
                                <div className="relative aspect-[4/3] w-full overflow-hidden">
                                    <img
                                        className="h-full w-full object-cover"
                                        src="https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=1200&q=90"
                                        alt="A verified professional providing home service"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-[#071f1b]/80 via-[#071f1b]/15 to-transparent" />
                                    <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-4 text-white">
                                        <div>
                                            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md">
                                                <BadgeCheck size={13} className="text-[#5eead4]" />
                                                {t("verifiedProfessionals")}
                                            </span>
                                            <p className="mb-0 mt-2 font-display text-base font-bold">{t("smallJobsBigRelief")}</p>
                                            <p className="mb-0 text-xs text-white/80">{t("theresAPro")}</p>
                                        </div>
                                    </div>
                                </div>
                                <div data-hero-badge className="grid grid-cols-3 divide-x divide-line bg-[var(--bg-surface)] px-4 py-3.5 text-center">
                                    <div>
                                        <strong className="block font-display text-sm font-extrabold text-ink">Verified</strong>
                                        <span className="text-[11px] text-ink-muted">ID checked pros</span>
                                    </div>
                                    <div>
                                        <strong className="block font-display text-sm font-extrabold text-ink">Live</strong>
                                        <span className="text-[11px] text-ink-muted">Status tracking</span>
                                    </div>
                                    <div>
                                        <strong className="block font-display text-sm font-extrabold text-ink">Wallet</strong>
                                        <span className="text-[11px] text-ink-muted">Protected pay</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <a
                        className="relative mx-auto mt-8 flex min-h-10 w-max items-center gap-2 rounded-full border border-line bg-[var(--bg-surface)] px-4 text-xs font-semibold text-ink-secondary transition hover:border-brand/40 hover:text-brand"
                        href="#services"
                    >
                        <ArrowDown size={14} /> {t("scrollExplore")}
                    </a>
                </section>

                {/* Categories Strip */}
                <section className="mx-auto w-full max-w-[1280px] px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
                    <div data-reveal="left" className="mb-6 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
                        <div className="min-w-0">
                            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand">{t("categoryKicker")}</span>
                            <h2 className="mb-0 mt-1.5 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                                {t("categoryHeading")}
                            </h2>
                        </div>
                        <button
                            type="button"
                            className={`inline-flex min-h-10 flex-none items-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition ${
                                activeCategory
                                    ? "border border-line-strong bg-[var(--bg-surface)] text-ink hover:border-brand/40"
                                    : "bg-brand text-white hover:bg-brand-hover"
                            }`}
                            onClick={() => chooseCategory("")}
                            aria-pressed={!activeCategory}
                        >
                            {t("allCategories")}
                            <ArrowRight size={14} className="rtl:rotate-180" />
                        </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                        {visibleCategories.map(category => {
                            const slug = category.slug || category.name.toLowerCase().replace(/\s+/g, "-");
                            const Icon = categoryIcons[slug] || Wrench;
                            const isSelected = activeCategory === category.name;
                            return (
                                <button
                                    type="button"
                                    data-reveal="tilt"
                                    key={category._id}
                                    onClick={() => chooseCategory(category.name)}
                                    aria-pressed={isSelected}
                                    className={`surface-card group relative flex min-h-[118px] min-w-0 flex-col items-start justify-between rounded-2xl p-4 text-start transition duration-150 hover:-translate-y-0.5 ${
                                        isSelected
                                            ? "border-brand bg-brand-soft ring-2 ring-brand/25"
                                            : "hover:border-brand/40"
                                    }`}
                                >
                                    <span
                                        className={`grid size-10 place-items-center rounded-xl transition ${
                                            isSelected
                                                ? "bg-brand text-white"
                                                : "bg-[var(--bg-subtle)] text-brand group-hover:bg-brand group-hover:text-white"
                                        }`}
                                    >
                                        <Icon size={19} />
                                    </span>
                                    <div className="flex w-full items-end justify-between gap-2">
                                        <strong className="min-w-0 break-words font-display text-sm font-bold text-ink">
                                            {category.name}
                                        </strong>
                                        {isSelected && <Check size={16} className="flex-none text-brand" />}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </section>

                {/* Services Catalog */}
                <section className="border-y border-line bg-[var(--bg-subtle)]/55 py-12 sm:py-16" id="services">
                    <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8">
                        <div data-reveal="left" className="mb-6 flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-end">
                            <div>
                                <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand">{t("servicesKicker")}</span>
                                <h2 className="mb-0 mt-1.5 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                                    {title}
                                    <span className="text-accent">.</span>
                                </h2>
                            </div>

                            <div className="flex w-full flex-wrap items-center gap-2.5 lg:w-auto">
                                {availableAreas.length > 0 && (
                                    <label className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line-strong bg-[var(--bg-surface)] px-3 text-xs font-medium text-ink-secondary">
                                        <MapPin size={14} className="text-accent" />
                                        <select
                                            className="min-h-9 bg-transparent text-xs font-semibold text-ink outline-none"
                                            aria-label="Filter by area"
                                            value={areaFilter}
                                            onChange={event => setAreaFilter(event.target.value)}
                                        >
                                            <option value="">All areas</option>
                                            {availableAreas.map(area => (
                                                <option value={area} key={area}>{area}</option>
                                            ))}
                                        </select>
                                    </label>
                                )}

                                <label className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line-strong bg-[var(--bg-surface)] px-3 text-xs font-medium text-ink-secondary">
                                    <SlidersHorizontal size={14} className="text-brand" />
                                    <select
                                        className="min-h-9 bg-transparent text-xs font-semibold text-ink outline-none"
                                        aria-label="Sort services"
                                        value={sortBy}
                                        onChange={event => setSortBy(event.target.value)}
                                    >
                                        <option value="newest">Recommended</option>
                                        <option value="price_asc">Price: Low to High</option>
                                        <option value="price_desc">Price: High to Low</option>
                                    </select>
                                </label>

                                {displayedServices.length > 0 && (
                                    <span className="rounded-lg bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-ink-muted tabular-nums">
                                        {displayedServices.length} {t(displayedServices.length === 1 ? "service" : "services")}
                                    </span>
                                )}
                            </div>
                        </div>

                        {loading ? (
                            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                {[1, 2, 3, 4].map(item => (
                                    <div className="surface-card overflow-hidden rounded-2xl" key={item}>
                                        <span className="block aspect-[16/10] animate-pulse bg-[var(--bg-subtle)]" />
                                        <div className="space-y-3 p-4">
                                            <span className="block h-4 w-3/4 animate-pulse rounded bg-[var(--bg-subtle)]" />
                                            <span className="block h-3 w-full animate-pulse rounded bg-[var(--bg-subtle)]" />
                                            <span className="block h-3 w-1/2 animate-pulse rounded bg-[var(--bg-subtle)]" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : displayedServices.length ? (
                            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                {displayedServices.map((service, index) => (
                                    <ServiceCard
                                        key={service._id}
                                        service={service}
                                        index={index}
                                        onSelect={setSelectedService}
                                        onInspect={setInspectedService}
                                    />
                                ))}
                            </div>
                        ) : (
                            <div className="surface-card grid min-h-[260px] content-center justify-items-center rounded-2xl border-dashed p-8 text-center">
                                <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand">
                                    <Wrench size={22} />
                                </span>
                                <h3 className="mb-2 font-display text-lg font-bold text-ink">
                                    {loadError ? t("loadServicesError") : t("emptyServicesTitle")}
                                </h3>
                                <p className="mb-5 max-w-md text-xs leading-relaxed text-ink-secondary">
                                    {loadError ? `${loadError}. ${t("checkApiAndRetry")}` : t("emptyServicesDescription")}
                                </p>
                                <div className="flex flex-wrap justify-center gap-2">
                                    {loadError && (
                                        <button
                                            type="button"
                                            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line-strong bg-[var(--bg-surface)] px-4 text-xs font-bold text-brand hover:bg-brand-soft"
                                            onClick={() => setRetryKey(value => value + 1)}
                                        >
                                            {t("tryAgain")}
                                            <ArrowRight size={15} className="rtl:rotate-180" />
                                        </button>
                                    )}
                                    {(activeCategory || areaFilter || search) && (
                                        <button
                                            type="button"
                                            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-brand px-4 text-xs font-bold text-white hover:bg-brand-hover"
                                            onClick={() => {
                                                setActiveCategory("");
                                                setAreaFilter("");
                                                setSearch("");
                                                setSearchInput("");
                                            }}
                                        >
                                            {t("viewAllCategories")}
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}

                        {displayedServices.length > 0 && (
                            <div className="mt-6 flex flex-col justify-between gap-2 border-t border-line pt-4 text-xs text-ink-muted sm:flex-row">
                                <span>{t("everyProVerified")}</span>
                                <span className="inline-flex items-center gap-1.5 font-medium text-brand">
                                    <ShieldCheck size={15} /> {t("peaceOfMind")}
                                </span>
                            </div>
                        )}
                    </div>
                </section>

                {/* How It Works */}
                <section className="mx-auto grid w-full max-w-[1280px] gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[.85fr_1.15fr] lg:gap-20 lg:px-8 lg:py-24" id="how-it-works">
                    <div data-reveal="left" className="min-w-0">
                        <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand">{t("simpleByDesign")}</span>
                        <h2 className="mb-4 mt-2.5 font-display text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-4xl">
                            {t("moreLiving")}
                            <br />
                            <span className="text-brand">{t("lessFiguring")}</span>
                        </h2>
                        <p className="mb-6 max-w-sm text-sm leading-relaxed text-ink-secondary">
                            Getting reliable help should feel effortless. Browse verified local pros, track every step live, and pay safely from your wallet.
                        </p>
                        <Link
                            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-hover"
                            to={user ? "/bookings" : "/login?mode=register"}
                        >
                            {t("makeLifeEasier")}
                            <ArrowRight size={16} className="rtl:rotate-180" />
                        </Link>
                    </div>

                    <div className="grid gap-3 self-center">
                        {steps.map((step, index) => (
                            <article
                                data-reveal={index % 2 === 0 ? "right" : "scale"}
                                className="surface-card grid grid-cols-[44px_1fr_20px] items-center gap-4 rounded-2xl p-5"
                                key={step.number}
                            >
                                <span className="grid size-11 place-items-center rounded-xl bg-brand-soft font-mono text-xs font-bold text-brand">
                                    {step.number}
                                </span>
                                <div>
                                    <h3 className="mb-1 font-display text-sm font-bold text-ink">{step.title}</h3>
                                    <p className="mb-0 text-xs leading-relaxed text-ink-secondary">{step.body}</p>
                                </div>
                                <ChevronRight size={18} className="text-ink-muted rtl:rotate-180" />
                            </article>
                        ))}
                    </div>
                </section>

                {/* Provider Callout */}
                <section
                    data-reveal="scale"
                    className="mx-auto mb-12 grid w-[calc(100%-2rem)] max-w-[1216px] gap-6 overflow-hidden rounded-3xl bg-brand-dark p-6 text-white shadow-[var(--shadow-elevated)] sm:w-[calc(100%-3rem)] sm:p-8 lg:mb-16 lg:grid-cols-[120px_minmax(0,1fr)_auto] lg:items-center lg:gap-10 lg:p-12"
                >
                    <div className="grid size-20 place-items-center rounded-2xl border border-white/15 bg-white/10 text-[#f6c465] lg:size-28">
                        <Wrench size={36} strokeWidth={1.5} />
                    </div>
                    <div className="min-w-0">
                        <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/70">{t("forProviders")}</span>
                        <h2 className="mb-2 mt-2 font-display text-2xl font-extrabold leading-snug tracking-tight sm:text-3xl">
                            {t("providerCtaTitle")}{" "}
                            <span className="text-[#f0955e]">{t("providerCtaEmphasis")}</span>
                        </h2>
                        <p className="mb-0 max-w-xl text-sm text-white/80">{t("providerCtaDescription")}</p>
                    </div>
                    <Link
                        to={user?.role === "provider" ? "/provider" : "/login?mode=register&role=provider"}
                        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-[#073830] shadow-sm transition hover:bg-[#f0ece4]"
                    >
                        {t("becomeProvider")}
                        <ArrowUpRight size={17} />
                    </Link>
                </section>

                {/* Footer */}
                <footer
                    data-reveal="up"
                    className="mx-auto flex min-h-20 w-full max-w-[1280px] flex-wrap items-center justify-between gap-4 border-t border-line px-4 py-6 sm:px-6 lg:px-8"
                >
                    <Link to="/" className="inline-flex items-center">
                        <BrandLogo size="sm" />
                    </Link>
                    <p className="m-0 hidden text-xs text-ink-muted sm:block">{t("footerTagline")}</p>
                    <span className="text-xs text-ink-muted">© {new Date().getFullYear()} Sahulat Services</span>
                </footer>
            </main>

            {inspectedService && (
                <ServiceDetailModal
                    service={inspectedService}
                    onClose={() => setInspectedService(null)}
                    onBook={setSelectedService}
                />
            )}
            {selectedService && <BookingDialog service={selectedService} onClose={() => setSelectedService(null)} />}
        </>
    );
}
