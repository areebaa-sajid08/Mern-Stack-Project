import { useRef, useState } from "react";
import {
    ArrowLeft,
    ArrowRight,
    BriefcaseBusiness,
    Eye,
    EyeOff,
    KeyRound,
    Mail,
    Moon,
    Shield,
    ShieldCheck,
    Sun,
    UserRound
} from "lucide-react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useForm, useWatch } from "react-hook-form";
import { useAuth } from "../context/useAuth.js";
import { useLanguage } from "../context/useLanguage.js";
import { useTheme } from "../context/useTheme.js";
import BrandLogo from "../components/BrandLogo.jsx";
import { buttonPrimary, fieldLabel, formError, inputWrap } from "../lib/ui.js";
import useScrollReveal from "../hooks/useScrollReveal.js";

const roles = [
    { id: "customer", label: "Customer", description: "Book services", icon: UserRound },
    { id: "provider", label: "Provider", description: "Offer services", icon: BriefcaseBusiness },
    { id: "admin", label: "Admin", description: "Invite required", icon: Shield }
];

export default function AuthPage() {
    const { user, signIn, signUp } = useAuth();
    const { t } = useLanguage();
    const { theme, setTheme } = useTheme();
    const pageRef = useRef(null);
    const [searchParams] = useSearchParams();
    const location = useLocation();
    const navigate = useNavigate();
    const [mode, setMode] = useState(searchParams.get("mode") === "register" ? "register" : "login");
    const { register, handleSubmit, control, setValue, formState: { errors, isSubmitting } } = useForm({
        defaultValues: {
            name: "",
            email: "",
            password: "",
            role: searchParams.get("role") === "provider" ? "provider" : "customer",
            inviteCode: ""
        }
    });
    const role = useWatch({ control, name: "role" });
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    useScrollReveal(pageRef, mode);

    if (user) {
        return (
            <Navigate
                to={location.state?.from || (user.role === "provider" ? "/provider" : user.role === "admin" ? "/admin" : "/")}
                replace
            />
        );
    }

    async function submit(values) {
        setError("");
        setSuccess("");
        try {
            const signedInUser = mode === "login"
                ? await signIn({ email: values.email, password: values.password })
                : await signUp({
                    name: values.name,
                    email: values.email,
                    password: values.password,
                    role: values.role,
                    ...(values.role === "admin" ? { inviteCode: values.inviteCode } : {})
                });
            if (mode === "register" && signedInUser.role === "provider") {
                setSuccess("Your provider account is ready. Submit your verification documents next.");
            }
            const destination = signedInUser.role === "provider"
                ? "/provider"
                : signedInUser.role === "admin"
                    ? "/admin"
                    : location.state?.from || "/";
            window.setTimeout(
                () => navigate(destination, { replace: true }),
                mode === "register" && signedInUser.role === "provider" ? 800 : 0
            );
        } catch (requestError) {
            setError(requestError.message);
        }
    }

    function switchMode(nextMode) {
        setMode(nextMode);
        setError("");
        setSuccess("");
        navigate(nextMode === "register" ? "/login?mode=register" : "/login", { replace: true });
    }

    return (
        <main ref={pageRef} className="grid min-h-dvh bg-[var(--bg-canvas)] lg:grid-cols-[.9fr_1.1fr]">
            {/* Left Architectural Panel */}
            <section
                data-reveal="left"
                className="relative hidden min-h-dvh flex-col justify-between overflow-hidden bg-brand-dark px-10 py-10 text-white lg:flex xl:px-14"
            >
                <div
                    className="pointer-events-none absolute inset-0 opacity-15"
                    style={{
                        backgroundImage:
                            "linear-gradient(to right, rgba(255,255,255,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.2) 1px, transparent 1px)",
                        backgroundSize: "48px 48px"
                    }}
                />
                <Link to="/" className="relative z-10 inline-flex w-max items-center">
                    <BrandLogo inverted />
                </Link>

                <div className="relative z-10 my-auto max-w-[430px] py-12">
                    <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#f0955e]">
                        Sahulat Marketplace
                    </span>
                    <h1 className="mb-5 mt-5 font-display text-[clamp(40px,4.5vw,58px)] font-extrabold leading-[1.06] tracking-[-0.04em]">
                        Trusted help,
                        <br />
                        <span className="text-[#6ee7c8]">every single day.</span>
                    </h1>
                    <p className="mb-8 max-w-[360px] text-sm leading-relaxed text-white/75">
                        Book verified professionals for home maintenance, plumbing, electrical, and personal services — with real-time updates and protected wallet payments.
                    </p>
                    <div className="grid gap-3 rounded-2xl border border-white/15 bg-white/5 p-4 backdrop-blur-sm">
                        <div className="flex items-center gap-3">
                            <span className="grid size-9 flex-none place-items-center rounded-xl bg-white/10 text-[#6ee7c8]">
                                <ShieldCheck size={18} />
                            </span>
                            <div>
                                <strong className="block text-xs font-bold">Verified providers only</strong>
                                <span className="text-xs text-white/70">Documents reviewed by Sahulat admins before listing.</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="relative z-10 flex items-center justify-between gap-4 border-t border-white/10 pt-5 text-xs text-white/60">
                    <span>Real-time updates · Sahulat Wallet</span>
                    <span>© {new Date().getFullYear()} Sahulat</span>
                </div>
            </section>

            {/* Right Auth Form */}
            <section className="flex min-h-dvh min-w-0 flex-col justify-between px-4 py-5 sm:px-8 lg:px-14 lg:py-8">
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-muted">
                    <Link to="/" className="inline-flex items-center gap-2 font-semibold text-ink-secondary transition hover:text-brand">
                        <ArrowLeft size={16} className="rtl:rotate-180" /> {t("backToExplore")}
                    </Link>
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            className="grid size-10 place-items-center rounded-xl border border-line bg-[var(--bg-surface)] text-ink-secondary transition hover:border-line-strong hover:text-ink"
                            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
                            aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
                            aria-pressed={theme === "dark"}
                        >
                            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
                        </button>
                        <span className="hidden sm:inline">
                            {mode === "login" ? "New to Sahulat? " : "Already a member? "}
                            <button
                                type="button"
                                className="font-bold text-brand hover:underline"
                                onClick={() => switchMode(mode === "login" ? "register" : "login")}
                            >
                                {mode === "login" ? "Create account" : "Sign in"}
                            </button>
                        </span>
                    </div>
                </div>

                <div data-reveal="right" className="mx-auto my-auto w-full max-w-[440px] py-6 sm:py-8">
                    <div className="mb-5 lg:hidden">
                        <BrandLogo size="sm" />
                    </div>

                    <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand">
                        {mode === "login" ? t("welcomeBack") : t("authGetStarted")}
                    </span>
                    <h2 className="mb-2 mt-1.5 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                        {mode === "login" ? t("signInHeading") : t("createAccountHeading")}
                    </h2>
                    <p className="mb-6 text-sm text-ink-secondary">
                        {mode === "login" ? t("signInSub") : t("registerSub")}
                    </p>

                    <div className="mb-6 grid grid-cols-2 gap-1.5 rounded-xl border border-line bg-[var(--bg-subtle)] p-1">
                        <button
                            type="button"
                            className={`min-h-10 rounded-lg text-xs font-bold transition ${
                                mode === "login" ? "bg-[var(--bg-surface)] text-ink shadow-sm" : "text-ink-muted hover:text-ink"
                            }`}
                            onClick={() => switchMode("login")}
                        >
                            {t("signIn")}
                        </button>
                        <button
                            type="button"
                            className={`min-h-10 rounded-lg text-xs font-bold transition ${
                                mode === "register" ? "bg-[var(--bg-surface)] text-ink shadow-sm" : "text-ink-muted hover:text-ink"
                            }`}
                            onClick={() => switchMode("register")}
                        >
                            {t("createAccount")}
                        </button>
                    </div>

                    <form className="grid gap-4" onSubmit={handleSubmit(submit)} noValidate>
                        {mode === "register" && (
                            <>
                                <div className="grid gap-2">
                                    <span className="text-xs font-semibold text-ink-secondary">I am joining as</span>
                                    <input type="hidden" {...register("role")} />
                                    <div className="grid grid-cols-3 gap-2">
                                        {roles.map(option => {
                                            const Icon = option.icon;
                                            const selected = role === option.id;
                                            return (
                                                <button
                                                    type="button"
                                                    key={option.id}
                                                    onClick={() => setValue("role", option.id)}
                                                    aria-pressed={selected}
                                                    className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-start transition ${
                                                        selected
                                                            ? "border-brand bg-brand-soft text-brand ring-2 ring-brand/20"
                                                            : "border-line bg-[var(--bg-surface)] text-ink-secondary hover:border-line-strong"
                                                    }`}
                                                >
                                                    <Icon size={16} />
                                                    <strong className="text-xs font-bold text-ink">{option.label}</strong>
                                                    <span className="text-[10px] leading-tight text-ink-muted">{option.description}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <label className={fieldLabel}>
                                    Full name
                                    <span className={inputWrap}>
                                        <UserRound size={17} className="flex-none" />
                                        <input
                                            className="min-w-0 w-full border-0 bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted/70"
                                            {...register("name", {
                                                required: "Enter your name.",
                                                maxLength: { value: 100, message: "Name must be 100 characters or fewer." }
                                            })}
                                            placeholder="e.g. Areeb Khan"
                                            maxLength={100}
                                            autoComplete="name"
                                        />
                                    </span>
                                </label>
                                {errors.name && <p className={formError}>{errors.name.message}</p>}

                                {role === "provider" && (
                                    <div className="flex items-start gap-2.5 rounded-xl border border-line bg-brand-soft/60 p-3 text-xs leading-relaxed text-ink-secondary">
                                        <ShieldCheck size={16} className="mt-0.5 flex-none text-brand" />
                                        <span>Provider accounts submit verification documents before publishing services.</span>
                                    </div>
                                )}

                                {role === "admin" && (
                                    <label className={fieldLabel}>
                                        Admin invite code
                                        <span className={inputWrap}>
                                            <KeyRound size={17} className="flex-none text-accent" />
                                            <input
                                                className="min-w-0 w-full border-0 bg-transparent text-sm text-ink outline-none"
                                                {...register("inviteCode", { required: "Enter the admin invite code." })}
                                                placeholder="Private invite code"
                                                autoComplete="one-time-code"
                                            />
                                        </span>
                                    </label>
                                )}
                                {role === "admin" && errors.inviteCode && <p className={formError}>{errors.inviteCode.message}</p>}
                            </>
                        )}

                        <label className={fieldLabel}>
                            Email address
                            <span className={inputWrap}>
                                <Mail size={17} className="flex-none" />
                                <input
                                    className="min-w-0 w-full border-0 bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted/70"
                                    type="email"
                                    {...register("email", {
                                        required: "Enter your email address.",
                                        pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Enter a valid email address." }
                                    })}
                                    placeholder="you@example.com"
                                    autoComplete="email"
                                />
                            </span>
                        </label>
                        {errors.email && <p className={formError}>{errors.email.message}</p>}

                        <label className={fieldLabel}>
                            Password
                            <span className={inputWrap}>
                                <KeyRound size={17} className="flex-none" />
                                <input
                                    className="min-w-0 w-full border-0 bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted/70"
                                    type={showPassword ? "text" : "password"}
                                    {...register("password", {
                                        required: "Enter your password.",
                                        minLength: { value: 8, message: "Password must be at least 8 characters." },
                                        maxLength: { value: 128, message: "Password must be 128 characters or fewer." }
                                    })}
                                    placeholder={mode === "register" ? "At least 8 characters" : "Enter your password"}
                                    maxLength={128}
                                    autoComplete={mode === "register" ? "new-password" : "current-password"}
                                />
                                <button
                                    className="grid size-9 flex-none place-items-center rounded-lg text-ink-muted hover:text-ink"
                                    type="button"
                                    onClick={() => setShowPassword(show => !show)}
                                    aria-label={showPassword ? "Hide password" : "Show password"}
                                >
                                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                                </button>
                            </span>
                        </label>
                        {errors.password && <p className={formError}>{errors.password.message}</p>}

                        {error && (
                            <p className="m-0 rounded-xl border border-[#f0c6c0] bg-[#fdf0ee] p-3 text-xs font-medium text-[#9e2c1f] dark:border-[#5d2621] dark:bg-[#2d1412] dark:text-[#fca5a5]">
                                {error}
                            </p>
                        )}
                        {success && (
                            <p className="m-0 rounded-xl border border-[#b7e2c7] bg-[#e9f9ef] p-3 text-xs font-medium text-[#156936] dark:border-[#1f4d31] dark:bg-[#112a1b] dark:text-[#6ee79d]">
                                {success}
                            </p>
                        )}

                        <button className={`${buttonPrimary} mt-1 min-h-12 w-full`} disabled={isSubmitting}>
                            {isSubmitting ? "One moment…" : mode === "login" ? "Sign in to Sahulat" : "Create my account"}
                            <ArrowRight size={17} />
                        </button>
                    </form>

                    <p className="mt-5 text-center text-xs text-ink-muted">
                        By continuing, you agree to Sahulat’s Terms of Service and Privacy Policy.
                    </p>
                </div>

                <div className="self-center pt-3 text-xs text-ink-muted">
                    {mode === "login" ? "New to Sahulat? " : "Already have an account? "}
                    <button
                        type="button"
                        className="font-bold text-brand hover:underline"
                        onClick={() => switchMode(mode === "login" ? "register" : "login")}
                    >
                        {mode === "login" ? "Create an account" : "Sign in"}
                    </button>
                </div>
            </section>
        </main>
    );
}
