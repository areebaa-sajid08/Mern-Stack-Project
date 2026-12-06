import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CircleDollarSign, Clock3, RotateCw, ShieldCheck, Wallet as WalletIcon } from "lucide-react";
import { apiRequest, formatDate, formatMoney } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import { eyebrow } from "../lib/ui.js";
import useScrollReveal from "../hooks/useScrollReveal.js";
import WalletTopUpDialog from "../components/WalletTopUpDialog.jsx";

export default function WalletPage() {
    const { token } = useAuth();
    const pageRef = useRef(null);
    const [wallet, setWallet] = useState(null);
    const [transactions, setTransactions] = useState([]);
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

    return (
        <>
        {toast && <div className="fixed inset-x-4 bottom-4 z-[70] mx-auto flex w-full max-w-[380px] items-center gap-2 rounded-xl border border-[#dce9d9] bg-white px-4 py-3 text-sm font-semibold text-brand-dark shadow-xl" role="status" aria-live="polite">{toast}</div>}
        <main ref={pageRef} className="mx-auto min-h-[calc(100dvh-var(--site-header-height))] w-full max-w-[1184px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-16">
            <div data-reveal="left" className="mb-8 flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-end">
                <div className="min-w-0"><span className={eyebrow}>All in one place</span><h1 className="mb-1 mt-2 font-display text-2xl font-bold tracking-tight text-[#20342a] sm:text-3xl lg:text-4xl">Your wallet<span className="text-accent">.</span></h1><p className="mb-0 text-sm text-[#879189]">Simple, secure payments for the help you need.</p></div>
                <span className="inline-flex items-center gap-2 text-xs text-[#728176]"><ShieldCheck size={16} /> Protected by Sahulat</span>
            </div>
            {error && <div className="mb-4 flex items-center justify-between rounded-lg border border-[#f0d7d0] bg-[#fcf0ed] p-3 text-xs text-[#a44f42]">{error}<button onClick={loadWallet} aria-label="Retry"><RotateCw size={15} /></button></div>}
            <section className="mb-10 grid min-w-0 gap-4 md:grid-cols-[1.4fr_.6fr]">
                <div data-reveal="left" className="relative min-w-0 overflow-hidden rounded-2xl bg-brand-dark p-5 text-white sm:p-6 md:p-8">
                    <div className="pointer-events-none absolute -right-10 -top-20 size-60 rounded-full border border-white/10" />
                    <div className="pointer-events-none absolute -right-1 -top-11 size-40 rounded-full border border-white/10" />
                    <div className="relative flex items-center justify-between"><span className="inline-flex items-center gap-2 text-xs text-[#d0dfd0]"><WalletIcon size={18} /> Available balance</span><span className="font-display text-xl font-extrabold text-accent-soft">s.</span></div>
                    <strong className="relative mt-5 block break-words font-display text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">{loading ? "—" : formatMoney(wallet?.balance)}</strong>
                    <p className="relative mb-6 mt-2 text-sm text-[#bdd0c2]">Use your balance to pay for completed bookings.</p>
                    <div className="relative flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-3 text-xs text-[#d0dfd0]">
                        <div className="flex flex-wrap gap-4"><span className="inline-flex items-center gap-1.5"><ShieldCheck size={15} /> Safe and secure</span><span className="inline-flex items-center gap-1.5"><CircleDollarSign size={15} /> PKR wallet</span></div>
                        <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-bold text-brand-dark transition hover:bg-brand-soft" type="button" onClick={() => setTopUpOpen(true)}><CircleDollarSign size={16} /> Add money</button>
                    </div>
                </div>
                <div data-reveal="right" className="flex min-w-0 flex-col justify-center rounded-2xl border border-[#e7e9e2] bg-white p-5 md:p-6"><span className="mb-4 grid size-11 place-items-center rounded-xl bg-[#edf3e8] text-[#628163]"><Clock3 size={19} /></span><h3 className="mb-2 font-display text-base font-bold text-[#34463a]">Clear from the start</h3><p className="mb-0 text-sm leading-relaxed text-[#869188]">Your balance and every payment are always visible in your transaction history.</p></div>
            </section>
            <section>
                <div className="mb-4 flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-end"><div className="min-w-0"><span className={eyebrow}>Your money, accounted for</span><h2 className="mb-0 mt-2 font-display text-xl font-bold tracking-tight text-[#25392e] sm:text-2xl">Recent activity</h2></div><span className="text-xs text-[#87918a]">{transactions.length} transactions</span></div>
                {loading ? <div className="flex min-h-48 items-center justify-center gap-3 text-xs text-[#88948b]"><span className="size-[17px] animate-spin rounded-full border-2 border-[#dfe7dd] border-t-[#50785b]" />Loading wallet…</div> : transactions.length ? (
                    <div className="overflow-hidden rounded-xl border border-[#e7e9e2] bg-white">
                        {transactions.map(transaction => {
                            const credit = ["wallet_credit", "wallet_topup", "booking_refund"].includes(transaction.type);
                            return (
                                <article data-reveal="up" className="grid min-w-0 grid-cols-[36px_minmax(0,1fr)] items-start gap-x-3 gap-y-1 border-b border-[#eff0ec] p-3 last:border-b-0 sm:grid-cols-[40px_minmax(0,1fr)_150px_auto] sm:items-center sm:gap-4 sm:px-5 sm:py-4" key={transaction._id}>
                                    <span className={`row-span-3 grid size-10 place-items-center rounded-xl sm:row-span-1 ${credit ? "bg-[#eaf4e9] text-brand" : "bg-[#f8eeea] text-[#ac6653]"}`}>{credit ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}</span>
                                    <div className="grid min-w-0 gap-1"><strong className="text-xs text-[#3d4c42]">{transaction.type === "wallet_topup" ? "Wallet top-up" : transaction.type === "wallet_credit" ? "Wallet credit" : transaction.type === "booking_refund" ? "Booking refund" : "Service payment"}</strong><span className="break-all text-xs text-[#929c94]">{transaction.booking ? `Booking ${transaction.booking}` : `Reference ${transaction.transactionId?.slice(0, 12)}`}</span></div>
                                    <time className="col-start-2 text-xs text-[#929c94] sm:col-start-3">{formatDate(transaction.createdAt, { dateStyle: "medium" })}</time>
                                    <strong className={`col-start-2 row-start-3 whitespace-nowrap text-left text-xs sm:col-start-4 sm:row-start-auto sm:text-right ${credit ? "text-brand" : "text-[#a35f4f]"}`}>{credit ? "+" : "−"}{formatMoney(transaction.amount)}</strong>
                                </article>
                            );
                        })}
                    </div>
                ) : <div className="grid min-h-[230px] justify-items-center content-center rounded-2xl border border-dashed border-[#dce2d8] bg-white/50 p-8 text-center"><span className="mb-3 grid size-12 place-items-center rounded-2xl bg-[#e9f0e2] text-[#4e745b]"><CircleDollarSign size={23} /></span><h2 className="mb-2 font-display text-[17px] font-bold text-[#2a3d32]">No activity yet.</h2><p className="mb-0 text-xs text-[#859087]">Your wallet transactions will show up here.</p>{Number(wallet?.balance || 0) === 0 && <button className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-bold text-white" type="button" onClick={() => setTopUpOpen(true)}>Add money</button>}</div>}
            </section>
        </main>
        {topUpOpen && <WalletTopUpDialog token={token} onClose={() => setTopUpOpen(false)} onSuccess={handleTopUpSuccess} />}
        </>
    );
}
