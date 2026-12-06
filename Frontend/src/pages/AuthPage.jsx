import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, Mail, Moon, ShieldCheck, Sun, UserRound } from "lucide-react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useForm, useWatch } from "react-hook-form";
import { useAuth } from "../context/useAuth.js";
import { useTheme } from "../context/useTheme.js";
import { buttonPrimary, fieldLabel, formError, inputClass, inputWrap } from "../lib/ui.js";
import useScrollReveal from "../hooks/useScrollReveal.js";

export default function AuthPage() {
    const { user, signIn, signUp } = useAuth();
    const { theme, setTheme } = useTheme();
    const pageRef = useRef(null);
    const [searchParams] = useSearchParams();
    const location = useLocation();
    const navigate = useNavigate();
    const [mode, setMode] = useState(searchParams.get("mode") === "register" ? "register" : "login");
    const { register, handleSubmit, control, formState: { errors, isSubmitting } } = useForm({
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

    if (user) return <Navigate to={location.state?.from || (user.role === "provider" ? "/provider" : user.role === "admin" ? "/admin" : "/")} replace />;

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
                setSuccess("Your account is ready. Submit your documents to start offering services.");
            }
            const destination = signedInUser.role === "provider"
                ? "/provider"
                : signedInUser.role === "admin"
                    ? "/admin"
                    : location.state?.from || "/";
            window.setTimeout(() => navigate(destination, { replace: true }), mode === "register" && signedInUser.role === "provider" ? 800 : 0);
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
        <main ref={pageRef} className="grid min-h-dvh bg-[#fbfaf6] lg:grid-cols-[.87fr_1.13fr]">
            <section data-reveal="left" className="relative hidden min-h-dvh flex-col justify-between overflow-hidden bg-brand-dark px-8 py-8 text-white lg:flex xl:px-12">
                <Link to="/" className="relative z-10 flex items-center gap-2 font-display text-[21px] font-extrabold tracking-tight text-white"><span className="grid size-8 place-items-center rounded-[10px_10px_10px_3px] bg-accent-soft text-[22px] leading-none text-brand-dark">s</span><span>Sahulat<span className="text-accent">.</span></span></Link>
                <div className="relative z-10 my-auto max-w-[420px] py-12">
                    <span className="text-xs font-bold uppercase tracking-[1.65px] text-[#bad1b5]">Good help, right around the corner</span>
                    <h1 className="mb-5 mt-5 font-display text-[clamp(44px,5vw,65px)] font-bold leading-tight tracking-[-3px]">Make room<br />for <em className="not-italic text-accent-soft">living.</em></h1>
                    <p className="mb-7 max-w-[340px] text-[13px] leading-7 text-[#c3d4c9]">Trusted local professionals, a few taps away. Home feels better with a little help.</p>
                    <div className="flex items-center gap-3"><span className="grid size-[35px] place-items-center rounded-full border border-[#daedc3]/30 bg-white/10 text-[#d6e9b9]"><ShieldCheck size={17} /></span><span className="grid gap-1"><strong className="text-xs">Good people. Great work.</strong><small className="text-xs text-[#afc8b7]">Every provider is reviewed by our team.</small></span></div>
                </div>
                <div className="relative z-10 flex justify-between gap-4 text-xs text-[#aac3b2]"><span>Simple services. More peaceful days.</span><span>© {new Date().getFullYear()} Sahulat</span></div>
                <div className="pointer-events-none absolute -bottom-[10%] -right-[190px] size-[490px] rounded-full border border-[#dcefC8]/10" />
                <div className="pointer-events-none absolute bottom-[18%] -right-[100px] size-[310px] rounded-full border border-[#dcefC8]/10" />
            </section>
            <section className="flex min-h-dvh min-w-0 flex-col justify-between px-4 py-5 sm:px-6 md:px-8 lg:px-[8%] lg:py-8">
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#8c9790]">
                    <Link to="/" className="inline-flex items-center gap-2 text-xs font-semibold text-[#6f7d73] hover:text-brand"><ArrowLeft size={16} /> Back to explore</Link>
                    <div className="flex items-center gap-2 sm:gap-3">
                        <button
                            type="button"
                            className="grid size-11 place-items-center rounded-lg border border-[#e6e9e2] bg-white text-brand hover:bg-[#f4f8f2]"
                            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
                            aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
                            title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
                            aria-pressed={theme === "dark"}
                        >
                            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
                        </button>
                        <span className="flex items-center gap-1.5">Already a member? <button className="font-bold text-brand" onClick={() => switchMode("login")}>Sign in</button></span>
                    </div>
                </div>
                <div data-reveal="right" className="mx-auto my-auto w-full max-w-[420px] py-6 sm:py-8">
                    <span className="text-xs font-bold uppercase tracking-[1.65px] text-[#6d8d73]">{mode === "login" ? "Welcome back" : "A better day starts here"}</span>
                    <h2 className="mb-2 mt-2 font-display text-2xl font-bold tracking-[-1.4px] text-[#20342a] sm:text-3xl lg:text-4xl">{mode === "login" ? "Good to see you." : "Join Sahulat."}</h2>
                    <p className="mb-5 text-sm leading-relaxed text-[#849087]">{mode === "login" ? "Sign in to pick up where you left off." : "Create your account and get the help you need."}</p>
                    <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-[#f0f2ec] p-1">
                        <button className={`min-h-9 rounded-md text-xs font-semibold ${mode === "login" ? "bg-white text-[#244b38] shadow-sm" : "text-[#879188]"}`} onClick={() => switchMode("login")}>Sign in</button>
                        <button className={`min-h-9 rounded-md text-xs font-semibold ${mode === "register" ? "bg-white text-[#244b38] shadow-sm" : "text-[#879188]"}`} onClick={() => switchMode("register")}>Create account</button>
                    </div>
                    <form className="grid gap-4" onSubmit={handleSubmit(submit)} noValidate>
                        {mode === "register" && (
                            <>
                                <label className={fieldLabel}>I’m joining as
                                    <select className={inputClass} {...register("role")}>
                                        <option value="customer">A customer</option>
                                        <option value="provider">A service provider</option>
                                        <option value="admin">An administrator</option>
                                    </select>
                                </label>
                                <label className={fieldLabel}>Your name
                                    <span className={inputWrap}><UserRound size={17} className="flex-none" /><input className="min-w-0 w-full border-0 bg-transparent text-sm text-[#283a30] outline-none placeholder:text-[#a5aea7]" {...register("name", { required: "Enter your name.", maxLength: { value: 100, message: "Name must be 100 characters or fewer." } })} placeholder="e.g. Areeb Khan" maxLength={100} autoComplete="name" /></span>
                                </label>
                                {errors.name && <p className={formError}>{errors.name.message}</p>}
                                {role === "provider" && <div className="flex items-start gap-2 rounded-lg bg-[#edf4e9] p-3 text-xs leading-relaxed text-[#587261]"><ShieldCheck size={16} className="flex-none" /> Provider accounts are reviewed before services can be listed.</div>}
                                {role === "admin" && <label className={fieldLabel}>Admin invite code
                                    <span className={inputWrap}><KeyRound size={17} className="flex-none" /><input className="min-w-0 w-full border-0 bg-transparent text-sm text-[#283a30] outline-none" {...register("inviteCode", { required: "Enter the admin invite code." })} autoComplete="one-time-code" /></span>
                                </label>}
                                {role === "admin" && errors.inviteCode && <p className={formError}>{errors.inviteCode.message}</p>}
                            </>
                        )}
                        <label className={fieldLabel}>Email address
                            <span className={inputWrap}><Mail size={17} className="flex-none" /><input className="min-w-0 w-full border-0 bg-transparent text-sm text-[#283a30] outline-none placeholder:text-[#a5aea7]" type="email" {...register("email", { required: "Enter your email address.", pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Enter a valid email address." } })} placeholder="you@example.com" autoComplete="email" /></span>
                        </label>
                        {errors.email && <p className={formError}>{errors.email.message}</p>}
                        <label className={fieldLabel}>Password
                            <span className={inputWrap}><KeyRound size={17} className="flex-none" /><input className="min-w-0 w-full border-0 bg-transparent text-sm text-[#283a30] outline-none placeholder:text-[#a5aea7]" type={showPassword ? "text" : "password"} {...register("password", { required: "Enter your password.", minLength: { value: 8, message: "Password must be at least 8 characters." }, maxLength: { value: 128, message: "Password must be 128 characters or fewer." } })} placeholder={mode === "register" ? "At least 8 characters" : "Enter your password"} maxLength={128} autoComplete={mode === "register" ? "new-password" : "current-password"} /><button className="grid size-11 flex-none place-items-center text-[#89958d]" type="button" onClick={() => setShowPassword(show => !show)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>
                        </label>
                        {errors.password && <p className={formError}>{errors.password.message}</p>}
                        {error && <p className={formError}>{error}</p>}
                        {success && <p className="m-0 text-xs leading-relaxed text-[#3b7851]">{success}</p>}
                        <button className={`${buttonPrimary} mt-1 min-h-12 w-full`} disabled={isSubmitting}>{isSubmitting ? "One moment…" : mode === "login" ? "Sign in to Sahulat" : "Create my account"} <ArrowRight size={17} /></button>
                    </form>
                    <p className="mt-4 text-center text-xs leading-relaxed text-[#a3aca4]">By continuing, you agree to our Terms of Service and Privacy Policy.</p>
                </div>
                <div className="self-center pt-3 text-xs text-[#8c9790]">{mode === "login" ? "New to Sahulat?" : "Already have an account?"} <button className="font-bold text-brand" onClick={() => switchMode(mode === "login" ? "register" : "login")}>{mode === "login" ? "Create an account" : "Sign in"}</button></div>
            </section>
        </main>
    );
}
