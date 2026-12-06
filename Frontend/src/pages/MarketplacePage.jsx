import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, BadgeCheck, Check, ChevronRight, Search, ShieldCheck, Sparkles, Wrench } from "lucide-react";
import { Link } from "react-router-dom";
import { apiRequest } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import { useLanguage } from "../context/useLanguage.js";
import BookingDialog from "../components/BookingDialog.jsx";
import ServiceCard from "../components/ServiceCard.jsx";
import useScrollReveal from "../hooks/useScrollReveal.js";
import { loadGsap } from "../lib/gsap.js";

const categoryVisuals = {
    "Home Cleaning": { icon: "✦", tone: "bg-brand-soft text-brand-dark" },
    Plumbing: { icon: "⌁", tone: "bg-[#e9eef1] text-[#466477]" },
    Electrical: { icon: "ϟ", tone: "bg-[#f5f0df] text-[#796b38]" },
    "Appliance Repair": { icon: "◈", tone: "bg-[#f7e9df] text-[#8c634b]" },
    "Beauty and Wellness": { icon: "✿", tone: "bg-[#f4e9ec] text-[#855c69]" }
};

const quickCategories = [
    { name: "Home Cleaning", icon: "✦", tone: "bg-brand-soft text-brand-dark" },
    { name: "Plumbing", icon: "⌁", tone: "bg-[#e9eef1] text-[#466477]" },
    { name: "Electrical", icon: "ϟ", tone: "bg-[#f5f0df] text-[#796b38]" },
    { name: "Appliance Repair", icon: "◈", tone: "bg-[#f7e9df] text-[#8c634b]" },
    { name: "Beauty and Wellness", icon: "✿", tone: "bg-[#f4e9ec] text-[#855c69]" }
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
    const [search, setSearch] = useState("");
    const [searchInput, setSearchInput] = useState("");
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [retryKey, setRetryKey] = useState(0);
    const [selectedService, setSelectedService] = useState(null);

    useEffect(() => {
        let current = true;
        apiRequest("/categories")
            .then(result => { if (current)
                console.log('result',result.data)
                 setCategories(result.data); })
            .catch(error => { if (current) setLoadError(error.message); });
        return () => { current = false; };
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
                setServices(activeCategory && !selectedCategory
                    ? fetchedServices.filter(service => service.category?.name?.toLowerCase() === activeCategory.toLowerCase())
                    : fetchedServices);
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

    const title = activeCategory || t("popularServices");
    const steps = [
        { number: "01", title: t("stepOneTitle"), body: t("stepOneBody") },
        { number: "02", title: t("stepTwoTitle"), body: t("stepTwoBody") },
        { number: "03", title: t("stepThreeTitle"), body: t("stepThreeBody") }
    ];
    const visibleCategories = useMemo(() => categories.length ? categories : quickCategories.map(category => ({ ...category, _id: category.name })), [categories]);
    const revealKey = `${visibleCategories.map(category => category._id).join(",")}:${services.map(service => service._id).join(",")}`;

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
                intro.fromTo("[data-hero-title]", { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.65 }, "-=0.16");
                if (typewriter && phrase) {
                    typewriter.textContent = "";
                    intro.to(progress, {
                        characters: phrase.length,
                        duration: 1.05,
                        ease: "none",
                        onUpdate: () => {
                            typewriter.textContent = phrase.slice(0, Math.floor(progress.characters));
                        }
                    }, "-=0.08");
                }
                intro.fromTo("[data-hero-description]", { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.48 }, "-=0.25");
                intro.fromTo("[data-hero-search]", { autoAlpha: 0, y: 16, scale: 0.98 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.5 }, "-=0.22");
                intro.fromTo("[data-hero-proof]", { autoAlpha: 0, x: -12 }, { autoAlpha: 1, x: 0, duration: 0.4 }, "-=0.18");
                intro.fromTo("[data-hero-media]", { autoAlpha: 0, scale: 0.94, y: 18 }, { autoAlpha: 1, scale: 1, y: 0, duration: 0.85, ease: "power3.out" }, 0.12);
                intro.fromTo("[data-hero-badge]", { autoAlpha: 0, y: 14, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.45, stagger: 0.12 }, "-=0.38");
                if (cursor) {
                    gsap.to(cursor, { autoAlpha: 0, duration: 0.42, repeat: -1, yoyo: true, ease: "none", delay: 0.8 });
                }
                gsap.to("[data-hero-float]", { y: -8, duration: 2.2, repeat: -1, yoyo: true, ease: "sine.inOut", delay: 0.8 });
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
        setActiveCategory(current => current === name ? "" : name);
    }

    function submitSearch(event) {
        event.preventDefault();
        setSearch(searchInput);
        document.querySelector("#services")?.scrollIntoView({ behavior: "smooth" });
    }

    return (
        <>
            <main ref={pageRef} className="text-[#17241f]">
                <section className="relative overflow-hidden bg-brand-soft py-8 sm:py-12 md:py-[70px]">
                    <div className="relative mx-auto grid min-h-0 w-full max-w-[1264px] grid-cols-1 items-center gap-8 px-4 sm:px-6 md:min-h-[445px] md:grid-cols-2 md:gap-12 lg:px-8">
                        <div className="relative z-10 min-w-0 pb-3">
                            <span data-hero-kicker className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[1.65px] text-brand"><span className="size-[7px] rounded-full bg-accent ring-4 ring-accent/15" /> {t("heroKicker")}</span>
                            <h1 data-hero-title aria-label={t("heroTitleFull")} className={`mb-4 mt-5 font-display text-[clamp(42px,8vw,72px)] font-bold text-[#1b2b24] ${language === "ur" ? "leading-[1.4] tracking-normal" : "leading-[.99] tracking-[-4px]"}`}>{t("heroTitleStart")}<br /><span className="text-brand"><span ref={typewriterRef} data-typewriter={t("heroTitleEnd")}>{t("heroTitleEnd")}</span><span ref={cursorRef} data-type-cursor aria-hidden="true" className="ml-1 inline-block h-[.78em] w-[2px] translate-y-1 bg-brand" /></span></h1>
                            <p data-hero-description className="mb-7 max-w-[430px] text-sm leading-7 text-[#718078]">{t("heroDescription")}</p>
                            <form data-hero-search className="grid w-full max-w-[490px] grid-cols-[24px_minmax(0,1fr)] items-center gap-2 rounded-xl border border-[#e7e9e0] bg-white p-2 shadow-lg shadow-[#20362a]/5 sm:flex sm:h-[58px] sm:gap-3 sm:pl-4 sm:pr-1.5" onSubmit={submitSearch}>
                                <Search size={20} className="flex-none text-[#84918a]" />
                                <input className="min-w-0 w-full bg-transparent text-sm text-[#26372e] outline-none placeholder:text-[#a0aaa3]" aria-label={t("searchServices")} value={searchInput} onChange={event => setSearchInput(event.target.value)} placeholder={t("searchPlaceholder")} />
                                <button className="col-span-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand px-3 text-sm font-bold text-white transition hover:bg-brand-hover sm:col-span-1 sm:w-auto sm:flex-none" type="submit">{t("findPro")} <ArrowUpRight size={16} /></button>
                            </form>
                            <div data-hero-proof className="mt-7 flex items-center gap-3">
                                <span className="grid size-[31px] place-items-center rounded-full border border-[#dfe7d9] bg-white text-brand"><ShieldCheck size={17} /></span>
                                <p className="m-0 grid gap-0.5"><strong className="text-xs text-[#415149]">{t("trustTitle")}</strong><span className="text-xs text-[#89938c]">{t("everyProfessionalReviewed")}</span></p>
                            </div>
                        </div>
                        <div data-hero-media className="relative mx-auto h-[300px] w-full max-w-[535px] justify-self-end sm:h-[345px] md:h-[445px]">
                            <div className="absolute right-[5%] top-2 h-[270px] w-[80%] overflow-hidden rounded-[135px_135px_17px_17px] bg-[#d6dfd0] shadow-2xl shadow-[#1a2f24]/10 sm:h-[315px] sm:rounded-[155px_155px_17px_17px] md:top-4 md:h-[395px] md:w-[80%] md:rounded-[190px_190px_17px_17px]">
                                <img className="h-full w-full object-cover" src="https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=1200&q=90" alt="A professional cleaning a bright, welcoming home" />
                                <div className="absolute inset-x-0 bottom-0 top-[45%] bg-gradient-to-b from-transparent to-[#0c261c]/60" />
                                <div className="absolute bottom-6 left-5 flex items-center gap-3 text-white">
                                    <span className="grid size-[34px] place-items-center rounded-full border border-white/30 bg-white/15"><Sparkles size={16} /></span>
                                    <span className="grid gap-1"><strong className="font-display text-[13px]">{t("smallJobsBigRelief")}</strong><small className="text-xs text-white/80">{t("theresAPro")}</small></span>
                                </div>
                            </div>
                            <div data-hero-badge data-hero-float className="absolute left-0 top-12 grid min-w-[153px] gap-1.5 rounded-xl border border-[#e7eae0] bg-white px-4 py-3 shadow-xl shadow-[#183027]/10 md:left-[-4px] md:top-[61px]">
                                <span className="flex items-center text-[#5e8565]"><BadgeCheck size={15} /></span><strong className="font-display text-[15px] text-[#34443b]">{t("verifiedProfessionals")}</strong><span className="text-xs text-[#879189]">{t("everyProfessionalReviewed")}</span>
                            </div>
                            <div data-hero-badge className="absolute bottom-10 right-0 flex items-center gap-2 rounded-lg border border-white/80 bg-white px-3 py-2.5 text-xs font-bold text-[#375341] shadow-xl shadow-[#183027]/10 md:bottom-[58px] md:right-[-5px]"><span className="grid size-[23px] place-items-center rounded-full bg-[#e3f2d5] text-[#2d754d]"><Check size={16} /></span> {t("verifiedProfessionals")}</div>
                            <span className="absolute -right-1 top-10 -z-10 size-16 rounded-full bg-[#dce8c8]" />
                            <span className="absolute bottom-0 right-[13%] -z-10 size-10 rounded-full bg-[#f2d7c7]" />
                        </div>
                    </div>
                    <a className="mx-auto mt-5 flex min-h-11 max-w-full w-max items-center gap-2 text-xs font-semibold text-[#89928b] hover:text-brand md:mt-8" href="#services"><ArrowDown size={16} /> {t("scrollExplore")}</a>
                </section>

                <section className="mx-auto w-full max-w-[1264px] px-4 py-10 sm:px-6 sm:py-14 md:py-[78px] lg:px-8">
                    <div data-reveal="left" className="mb-6 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end sm:gap-5">
                        <div className="min-w-0"><span className="text-xs font-bold uppercase tracking-[1.65px] text-brand">{t("categoryKicker")}</span><h2 className="mb-0 mt-2 font-display text-[26px] font-bold tracking-tight text-[#1b2b24] md:text-[31px]">{t("categoryHeading")}</h2></div>
                        <button className={`inline-flex min-h-9 flex-none items-center gap-1.5 self-end rounded-lg px-3 text-xs font-bold transition sm:self-auto ${activeCategory ? "border border-[#d9dfd8] bg-white text-brand hover:bg-[#f8fbf6]" : "bg-brand text-white hover:bg-brand-hover"}`} onClick={() => setActiveCategory("")} aria-pressed={!activeCategory}>{t("allCategories")} <ArrowRight size={14} /></button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                        {visibleCategories.map((category, index) => {
                            const visual = categoryVisuals[category.name] || quickCategories[index % quickCategories.length];
                            return (
                                <button data-reveal="tilt" key={category._id} className={`group relative flex min-h-[105px] min-w-0 flex-col items-start justify-between rounded-xl p-3.5 text-left transition hover:-translate-y-1 hover:shadow-lg md:min-h-[137px] md:p-[18px] ${visual.tone} ${activeCategory === category.name ? "ring-2 ring-[#42664a]" : ""}`} onClick={() => chooseCategory(category.name)} aria-pressed={activeCategory === category.name}>
                                    <span className="grid size-9 place-items-center rounded-[10px] bg-white/60 font-display text-[22px] font-bold">{visual.icon}</span>
                                    <strong className="max-w-[calc(100%-20px)] break-words font-display text-xs font-bold">{category.name}</strong>
                                    <span className="absolute bottom-3.5 right-3.5 opacity-70"><ArrowUpRight size={16} /></span>
                                </button>
                            );
                        })}
                    </div>
                </section>

                <section className="bg-[#f3f4ee] py-10 sm:py-12 md:py-[77px]" id="services">
                    <div className="mx-auto w-full max-w-[1264px] px-4 sm:px-6 lg:px-8">
                        <div data-reveal="left" className="mb-6 flex items-end justify-between gap-5">
                            <div><span className="text-xs font-bold uppercase tracking-[1.65px] text-brand">{t("servicesKicker")}</span><h2 className="mb-0 mt-2 font-display text-[26px] font-bold tracking-tight text-[#1b2b24] md:text-[31px]">{title}<span className="text-accent">.</span></h2></div>
                            {services.length > 0 && <span className="text-xs text-[#87918a]">{services.length} {t(services.length === 1 ? "service" : "services")}</span>}
                        </div>
                        {loading ? (
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 sm:gap-5">{[1, 2, 3, 4].map(item => <div className="min-w-0 overflow-hidden rounded-xl border border-[#e7e9e2] bg-white" key={item}><span className="block aspect-[4/3] animate-pulse bg-[#e8ebe4]" /><span className="m-4 block h-3 rounded bg-[#eff0ec]" /><span className="mx-4 mb-4 block h-3 w-3/5 rounded bg-[#eff0ec]" /></div>)}</div>
                        ) : services.length ? (
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 sm:gap-5">{services.map((service, index) => <ServiceCard key={service._id} service={service} index={index} onSelect={setSelectedService} />)}</div>
                        ) : (
                            <div className="grid min-h-[250px] justify-items-center content-center rounded-2xl border border-dashed border-[#dbe1d8] p-8 text-center">
                                <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-[#e9f0e2] text-[#4e745b]"><Wrench size={24} /></span>
                                <h3 className="mb-2 font-display text-[17px] font-bold text-[#2a3d32]">{loadError ? t("loadServicesError") : t("emptyServicesTitle")}</h3>
                                <p className="mb-4 max-w-md text-xs leading-relaxed text-[#859087]">{loadError ? `${loadError}. ${t("checkApiAndRetry")}` : t("emptyServicesDescription")}</p>
                                {loadError && <button className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#d9dfd8] px-4 text-xs font-bold text-brand hover:bg-white" onClick={() => setRetryKey(value => value + 1)}>{t("tryAgain")} <ArrowRight size={16} /></button>}
                                {activeCategory && <button className="mt-3 text-xs font-bold text-brand" onClick={() => setActiveCategory("")}>{t("viewAllCategories")}</button>}
                            </div>
                        )}
                        {services.length > 0 && <div className="mt-5 flex flex-col justify-between gap-2 text-xs text-[#9aa39c] sm:flex-row"><span>{t("everyProVerified")}</span><span className="inline-flex items-center gap-1.5 text-[#60806a]"><ShieldCheck size={16} /> {t("peaceOfMind")}</span></div>}
                    </div>
                </section>

                <section className="mx-auto grid w-full max-w-[1264px] gap-8 px-4 py-12 sm:px-6 sm:py-16 md:grid-cols-[.86fr_1.14fr] md:gap-20 md:py-[105px] lg:px-8" id="how-it-works">
                    <div data-reveal="left" className="min-w-0">
                        <span className="text-xs font-bold uppercase tracking-[1.65px] text-brand">{t("simpleByDesign")}</span>
                        <h2 className="mb-4 mt-3 font-display text-[31px] font-bold leading-tight tracking-[-1.5px] text-[#1e3026] md:text-4xl">{t("moreLiving")}<br /><span className="text-[#7c9975]">{t("lessFiguring")}</span></h2>
                        <p className="mb-5 max-w-sm text-sm leading-7 text-[#7b877f]">Getting help should feel easy. We bring the right people and the right tools together, so you can get on with your day.</p>
                        <Link className="inline-flex min-h-11 max-w-full items-center gap-2 text-sm font-bold text-brand hover:gap-3" to={user ? "/bookings" : "/login?mode=register"}>{t("makeLifeEasier")} <ArrowRight size={16} /></Link>
                    </div>
                    <div className="self-center">
                        {steps.map((step, index) => <article data-reveal={index % 2 === 0 ? "right" : "scale"} className={`grid grid-cols-[36px_1fr_20px] items-center gap-3 py-5 ${index === 0 ? "border-y" : "border-b"} border-[#e9ebe5] md:grid-cols-[44px_1fr_20px] md:gap-4`} key={step.number}><span className="font-display text-[13px] font-bold text-[#95a78f]">{step.number}</span><div><h3 className="mb-1 font-display text-[13px] font-bold text-[#34443a]">{step.title}</h3><p className="mb-0 text-xs leading-relaxed text-[#89948c]">{step.body}</p></div><ChevronRight size={20} className="text-[#a2ada4]" /></article>)}
                    </div>
                </section>

                <section data-reveal="scale" className="mx-auto mb-8 grid w-[calc(100%-2rem)] max-w-[1200px] gap-5 overflow-hidden rounded-2xl bg-brand-dark p-5 text-white sm:mb-10 sm:w-[calc(100%-3rem)] sm:p-6 md:mb-16 md:grid-cols-[165px_minmax(0,1fr)_auto] md:items-center md:gap-9 md:p-12 lg:w-[calc(100%-4rem)]">
                    <div className="relative grid size-[78px] place-items-center rounded-full border border-[#d3e9b2]/20 bg-white/10 text-[#d7e9b5] md:size-[164px]">
                        <span className="absolute inset-2 rounded-full border border-dashed border-[#d7e9b5]/40 md:inset-4" /><span className="absolute right-4 top-2 text-lg text-[#dfedbd] md:right-8 md:top-5 md:text-2xl">✳</span><span className="absolute bottom-2 left-3 text-sm text-[#d9eba9] md:bottom-6 md:left-6 md:text-lg">✦</span><Wrench size={34} strokeWidth={1.2} className="md:size-12" />
                    </div>
                    <div className="min-w-0"><span className="text-xs font-bold uppercase tracking-[1.65px] text-[#b7cba9]">{t("forProviders")}</span><h2 className="mb-2 mt-2 font-display text-xl font-bold leading-snug tracking-tight sm:text-2xl md:text-[27px]">{t("providerCtaTitle")}<br /><span className="text-accent-soft">{t("providerCtaEmphasis")}</span></h2><p className="mb-0 text-sm text-[#bed0c4]">{t("providerCtaDescription")}</p></div>
                    <Link to={user?.role === "provider" ? "/provider" : "/login?mode=register&role=provider"} className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg bg-[#e0f0b4] px-4 text-sm font-bold text-[#1a3e32] transition hover:bg-[#eaf7c8]">{t("becomeProvider")} <ArrowUpRight size={17} /></Link>
                </section>

                <footer data-reveal="up" className="mx-auto flex min-h-20 w-full max-w-[1264px] flex-wrap items-center justify-between gap-3 border-t border-[#e7e9e2] px-4 py-4 sm:px-6 lg:px-8">
                    <Link to="/" className="flex items-center gap-2 font-display text-[17px] font-extrabold tracking-tight text-brand-dark"><span className="grid size-7 place-items-center rounded-[9px_9px_9px_3px] bg-accent-soft text-lg">s</span><span>Sahulat<span className="text-accent">.</span></span></Link>
                    <p className="m-0 hidden text-xs text-[#9aa39b] sm:block">{t("footerTagline")}</p>
                    <span className="text-xs text-[#9aa39b]">© {new Date().getFullYear()} Sahulat Services</span>
                </footer>
            </main>
            {selectedService && <BookingDialog service={selectedService} onClose={() => setSelectedService(null)} />}
        </>
    );
}
