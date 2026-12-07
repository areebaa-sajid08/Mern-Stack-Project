import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ArrowDownLeft,
    ArrowUpRight,
    CircleDollarSign,
    Clock3,
    Plus,
    RotateCw,
    ShieldCheck,
    Wallet as WalletIcon
} from "lucide-react";
import { apiRequest, formatDate, formatMoney } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import { useLanguage } from "../context/useLanguage.js";
import { buttonPrimary, eyebrow } from "../lib/ui.js";
import useScrollReveal from "../hooks/useScrollReveal.js";
import WalletTopUpDialog from "../components/WalletTopUpDialog.jsx";

export default function WalletPage() {
    const { token } = useAuth();
    const { t } = useLanguage();
    const pageRef = useRef(null);
    const [wallet, setWallet] = useState(null);
    const [transactions, setTransactions] = useState([]);
    const [filter, setFilter] = useState("all");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [topUpOpen, setTopUpOpen] = useState(false);
    const [toast, setToast] = useState("");
    const toastTimer = useRef(null);

    useScrollReveal(pageRef, transactions.map(transaction => transaction._id).join(","));

    const loadWallet = useCallback(async () => {
        setLoading(true);
        try {
            const result = await apiRequest("/wallet", { token });
            setWallet(result.data?.wallet || null);
            setTransactions(result.data?.transactions || []);
            setError("");
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        const timer = window.setTimeout(loadWallet, 0);
        return () => window.clearTimeout(timer);
    }, [loadWallet]);

    useEffect(() => () => window.clearTimeout(toastTimer.current), []);

    function handleTopUpSuccess({ payment, wallet: updatedWallet }) {
        setWallet(updatedWallet);
        setTransactions(current => [
            payment,
            ...current.filter(transaction => transaction._id !== payment._id)
        ].slice(0, 50));
        setTopUpOpen(false);
        setToast(`${formatMoney(payment.amount)} added to your wallet.`);
        window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(""), 4_000);
    }

    const summary = useMemo(() => {
        let totalIn = 0;
        let totalOut = 0;
        for (const item of transactions) {
            if (["wallet_credit", "wallet_topup", "booking_refund"].includes(item.type)) {
                totalIn += Number(item.amount) || 0;
            } else {
                totalOut += Number(item.amount) || 0;
            }
        }
        return { totalIn, totalOut };
    }, [transactions]);

    const filteredTransactions = useMemo(() => {
        if (filter === "credits") return transactions.filter(item => ["wallet_credit", "wallet_topup"].includes(item.type));
        if (filter === "payments") return transactions.filter(item => item.type === "booking_payment");
        if (filter === "refunds") return transactions.filter(item => item.type === "booking_refund");
        return transactions;
    }, [filter, transactions]);

    return (
        <>
            {toast && (
                <div
                    className="fixed inset-x-4 bottom-4 z-[70] mx-auto flex w-full max-w-[380px] items-center gap-2.5 rounded-2xl border border-line bg-[var(--bg-surface)] px-4 py-3 text-xs font-semibold text-ink shadow-[var(--shadow-elevated)]"
                    role="status"
                    aria-live="polite"
                >
                    <span className="size-2 rounded-full bg-brand" />
                    {toast}
                </div>
            )}

            <main ref={pageRef} className="mx-auto min-h-[calc(100dvh-var(--site-header-height))] w-full max-w-[1200px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-14">
                <div data-reveal="left" className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
                    <div className="min-w-0">
                        <span className={eyebrow}>{t("walletEyebrow")}</span>
                        <h1 className="mb-1 mt-2 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl lg:text-4xl">
                            {t("yourWallet")}<span className="text-accent">.</span>
                        </h1>
                        <p className="mb-0 text-sm text-ink-secondary">
                            {t("walletSubtitle")}
                        </p>
                    </div>
                    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-ink-secondary">
                        <ShieldCheck size={15} className="text-brand" />
                        Protected ledger
                    </span>
                </div>

                {error && (
                    <div className="mb-5 flex items-center justify-between rounded-xl border border-[#f0c6c0] bg-[#fdf0ee] p-3.5 text-xs font-medium text-[#9e2c1f] dark:border-[#5d2621] dark:bg-[#2d1412] dark:text-[#fca5a5]">
                        <span>{error}</span>
                        <button onClick={loadWallet} aria-label="Retry" className="grid size-8 place-items-center">
                            <RotateCw size={15} />
                        </button>
                    </div>
                )}

                <section className="mb-10 grid min-w-0 gap-4 lg:grid-cols-[1.45fr_.55fr]">
                    <div
                        data-reveal="left"
                        className="relative min-w-0 overflow-hidden rounded-3xl bg-brand-dark p-6 text-white shadow-[var(--shadow-elevated)] sm:p-8"
                    >
                        <div
                            className="pointer-events-none absolute inset-0 opacity-10"
                            style={{
                                backgroundImage: "radial-gradient(circle at 85% 20%, #ffffff 0%, transparent 48%)"
                            }}
                        />
                        <div className="relative flex items-center justify-between gap-3">
                            <span className="inline-flex items-center gap-2 text-xs font-semibold text-white/80">
                                <WalletIcon size={17} className="text-[#6ee7c8]" />
                                Available balance
                            </span>
                            <span className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-white/90">
                                PKR
                            </span>
                        </div>

                        <strong className="relative mt-5 block break-words font-display text-3xl font-extrabold tracking-tight tabular-nums sm:text-4xl md:text-5xl">
                            {loading ? "—" : formatMoney(wallet?.balance)}
                        </strong>
                        <p className="relative mb-6 mt-2 text-sm text-white/75">
                            Pay for services without cash and receive instant refunds on cancellations.
                        </p>

                        <div className="relative flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-4 text-xs text-white/80">
                            <div className="flex flex-wrap gap-5">
                                <span className="inline-flex items-center gap-1.5">
                                    <ShieldCheck size={15} className="text-[#6ee7c8]" />
                                    Idempotent transactions
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <CircleDollarSign size={15} className="text-[#f0955e]" />
                                    Simulated top-ups
                                </span>
                            </div>
                            <button
                                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-4.5 text-xs font-bold text-[#073830] shadow-sm transition hover:bg-[#efece4]"
                                type="button"
                                onClick={() => setTopUpOpen(true)}
                            >
                                <Plus size={16} />
                                {t("addFunds")}
                            </button>
                        </div>
                    </div>

                    <div data-reveal="right" className="grid gap-3">
                        <div className="surface-card flex flex-col justify-between rounded-2xl p-5">
                            <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink-muted">
                                <ArrowDownLeft size={15} className="text-brand" /> Total added & refunded
                            </span>
                            <strong className="mt-2 font-display text-2xl font-extrabold text-ink tabular-nums">
                                {formatMoney(summary.totalIn)}
                            </strong>
                        </div>
                        <div className="surface-card flex flex-col justify-between rounded-2xl p-5">
                            <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink-muted">
                                <ArrowUpRight size={15} className="text-accent" /> Total spent on bookings
                            </span>
                            <strong className="mt-2 font-display text-2xl font-extrabold text-ink tabular-nums">
                                {formatMoney(summary.totalOut)}
                            </strong>
                        </div>
                    </div>
                </section>

                <section>
                    <div className="mb-4 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
                        <div className="min-w-0">
                            <span className={eyebrow}>Transaction ledger</span>
                            <h2 className="mb-0 mt-1.5 font-display text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
                                Recent activity
                            </h2>
                        </div>
                        <div className="scrollbar-hint flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-[var(--bg-subtle)] p-1">
                            {[
                                ["all", "All"],
                                ["credits", "Top-ups & credits"],
                                ["payments", "Payments"],
                                ["refunds", "Refunds"]
                            ].map(([value, label]) => (
                                <button
                                    type="button"
                                    key={value}
                                    onClick={() => setFilter(value)}
                                    className={`min-h-9 flex-none whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition ${
                                        filter === value
                                            ? "bg-[var(--bg-surface)] text-ink shadow-sm"
                                            : "text-ink-muted hover:text-ink"
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {loading ? (
                        <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-ink-muted">
                            <span className="size-5 animate-spin rounded-full border-2 border-line-strong border-t-brand" />
                            Loading wallet…
                        </div>
                    ) : filteredTransactions.length ? (
                        <div className="surface-card overflow-hidden rounded-2xl">
                            {filteredTransactions.map(transaction => {
                                const credit = ["wallet_credit", "wallet_topup", "booking_refund"].includes(transaction.type);
                                const label =
                                    transaction.type === "wallet_topup"
                                        ? "Simulated wallet top-up"
                                        : transaction.type === "wallet_credit"
                                            ? "Admin wallet credit"
                                            : transaction.type === "booking_refund"
                                                ? "Booking refund"
                                                : "Booking payment";
                                return (
                                    <article
                                        data-reveal="up"
                                        className="grid min-w-0 grid-cols-[40px_minmax(0,1fr)] items-start gap-x-3.5 gap-y-1 border-b border-line p-4 last:border-b-0 sm:grid-cols-[44px_minmax(0,1fr)_170px_auto] sm:items-center sm:gap-4 sm:px-6"
                                        key={transaction._id}
                                    >
                                        <span
                                            className={`row-span-3 grid size-10 place-items-center rounded-xl sm:row-span-1 ${
                                                credit ? "bg-brand-soft text-brand" : "bg-accent-soft text-accent-deep"
                                            }`}
                                        >
                                            {credit ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
                                        </span>
                                        <div className="grid min-w-0 gap-0.5">
                                            <strong className="text-xs font-bold text-ink">{label}</strong>
                                            <span className="break-all font-mono text-[11px] text-ink-muted">
                                                {transaction.booking
                                                    ? `Booking ${transaction.booking}`
                                                    : `Ref ${transaction.transactionId?.slice(0, 14)}`}
                                            </span>
                                        </div>
                                        <time className="col-start-2 text-xs text-ink-muted sm:col-start-3">
                                            {formatDate(transaction.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                                        </time>
                                        <strong
                                            className={`col-start-2 row-start-3 whitespace-nowrap font-display text-sm font-extrabold tabular-nums sm:col-start-4 sm:row-start-auto sm:text-end ${
                                                credit ? "text-brand" : "text-accent-deep"
                                            }`}
                                        >
                                            {credit ? "+" : "−"}
                                            {formatMoney(transaction.amount)}
                                        </strong>
                                    </article>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="surface-card grid min-h-[240px] content-center justify-items-center rounded-2xl border-dashed p-8 text-center">
                            <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand">
                                <Clock3 size={22} />
                            </span>
                            <h2 className="mb-2 font-display text-lg font-bold text-ink">No transactions yet.</h2>
                            <p className="mb-4 text-xs text-ink-secondary">Your wallet top-ups, payments, and refunds will appear here.</p>
                            {Number(wallet?.balance || 0) === 0 && (
                                <button className={buttonPrimary} type="button" onClick={() => setTopUpOpen(true)}>
                                    Add funds
                                </button>
                            )}
                        </div>
                    )}
                </section>
            </main>

            {topUpOpen && (
                <WalletTopUpDialog token={token} onClose={() => setTopUpOpen(false)} onSuccess={handleTopUpSuccess} />
            )}
        </>
    );
}
