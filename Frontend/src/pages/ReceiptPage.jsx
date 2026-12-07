import { useEffect, useState } from "react";
import { ArrowLeft, Check, Copy, ExternalLink, FileText, Printer, ShieldCheck } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { apiRequest, formatDate, formatMoney } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import { useLanguage } from "../context/useLanguage.js";
import BrandLogo from "../components/BrandLogo.jsx";
import { buttonOutline, buttonPrimary } from "../lib/ui.js";

function ReceiptRow({ label, value, mono = false }) {
    return (
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-start gap-3 py-2.5 text-xs sm:flex sm:justify-between sm:gap-6">
            <dt className="min-w-0 break-words text-ink-muted">{label}</dt>
            <dd
                className={`m-0 min-w-0 break-words text-end font-semibold text-ink [overflow-wrap:anywhere] sm:max-w-[65%] ${
                    mono ? "font-mono text-[11px]" : ""
                }`}
            >
                {value}
            </dd>
        </div>
    );
}

export default function ReceiptPage() {
    const { id } = useParams();
    const { token } = useAuth();
    const { t } = useLanguage();
    const [receipt, setReceipt] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [retryKey, setRetryKey] = useState(0);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        let active = true;
        const timer = window.setTimeout(() => {
            setLoading(true);
            setReceipt(null);
            setError(null);
            apiRequest(`/bookings/${id}/receipt`, { token })
                .then(result => {
                    if (active) setReceipt(result.data);
                })
                .catch(requestError => {
                    if (active) {
                        setError({
                            message: requestError.message,
                            notPaid: requestError.cause?.response?.data?.code === "BOOKING_NOT_PAID"
                        });
                    }
                })
                .finally(() => {
                    if (active) setLoading(false);
                });
        }, 0);
        return () => {
            active = false;
            window.clearTimeout(timer);
        };
    }, [id, token, retryKey]);

    function retry() {
        setError(null);
        setLoading(true);
        setRetryKey(current => current + 1);
    }

    async function copyTrackingLink() {
        if (!receipt?.publicTrackingToken) return;
        const url = `${window.location.origin}/track/${receipt.publicTrackingToken}`;
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            // Clipboard access may be blocked in non-HTTPS contexts.
        }
    }

    return (
        <main className="receipt-page min-h-[calc(100dvh-var(--site-header-height))] bg-[var(--bg-canvas)] px-4 py-8 sm:py-10 md:py-14">
            <div className="mx-auto w-full max-w-[680px]">
                <div className="receipt-no-print mb-5 flex flex-wrap items-center justify-between gap-3">
                    <Link to="/bookings" className={`${buttonOutline} min-h-11 flex-1 px-3.5 sm:flex-none`}>
                        <ArrowLeft size={15} className="rtl:rotate-180" /> {t("backToBookings")}
                    </Link>
                    <div className="flex flex-wrap gap-2">
                        {receipt?.publicTrackingToken && (
                            <button type="button" className={`${buttonOutline} min-h-11 px-3.5 text-xs`} onClick={copyTrackingLink}>
                                {copied ? <Check size={14} className="text-brand" /> : <Copy size={14} />}
                                {copied ? t("linkCopied") : t("copyTrackingLink")}
                            </button>
                        )}
                        {receipt && (
                            <button className={`${buttonPrimary} min-h-11 px-4`} onClick={() => window.print()}>
                                <Printer size={15} /> {t("printReceipt")}
                            </button>
                        )}
                    </div>
                </div>

                {loading && (
                    <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-ink-muted">
                        <span className="size-5 animate-spin rounded-full border-2 border-line-strong border-t-brand" />
                        Loading receipt…
                    </div>
                )}

                {!loading && error && (
                    <section className="surface-card rounded-2xl p-6 text-center sm:p-10" role="alert">
                        <span
                            className={`mx-auto mb-4 grid size-12 place-items-center rounded-2xl ${
                                error.notPaid
                                    ? "bg-accent-soft text-accent-deep"
                                    : "bg-[#fdf0ee] text-[#9e2c1f] dark:bg-[#2d1412] dark:text-[#fca5a5]"
                            }`}
                        >
                            <FileText size={22} />
                        </span>
                        <h1 className="mb-2 font-display text-xl font-bold text-ink">
                            {error.notPaid ? "Receipt not available yet" : "We couldn’t load this receipt"}
                        </h1>
                        <p className="mx-auto mb-6 max-w-md text-xs leading-relaxed text-ink-secondary">{error.message}</p>
                        <div className="receipt-no-print flex flex-wrap justify-center gap-2">
                            {!error.notPaid && (
                                <button className={buttonPrimary} onClick={retry}>
                                    Try again
                                </button>
                            )}
                            <Link to="/bookings" className={buttonOutline}>
                                Back to bookings
                            </Link>
                        </div>
                    </section>
                )}

                {!loading && !error && receipt && (
                    <article className="receipt-card surface-card min-w-0 overflow-hidden rounded-2xl">
                        <div className="flex flex-col items-start justify-between gap-5 bg-[var(--bg-muted)]/60 p-5 sm:flex-row sm:items-center sm:p-8">
                            <div className="grid gap-3">
                                <BrandLogo size="sm" />
                                <div>
                                    <p className="mb-0 text-[11px] font-bold uppercase tracking-[0.16em] text-brand">
                                        Official payment receipt
                                    </p>
                                    <h1 className="mb-0 mt-1 font-display text-xl font-extrabold text-ink sm:text-2xl">
                                        {receipt.bookingNumber}
                                    </h1>
                                </div>
                            </div>

                            <div className="flex w-full items-center justify-between gap-4 sm:w-auto">
                                {receipt.publicTrackingToken && (
                                    <div className="receipt-tracking flex flex-col items-center gap-1.5 rounded-xl border border-line bg-white p-2.5 text-center">
                                        <QRCodeSVG
                                            value={`${window.location.origin}/track/${receipt.publicTrackingToken}`}
                                            size={96}
                                            level="M"
                                            includeMargin={false}
                                            title="Scan to track this booking"
                                            role="img"
                                        />
                                        <Link
                                            to={`/track/${receipt.publicTrackingToken}`}
                                            className="receipt-no-print inline-flex items-center gap-1 text-[10px] font-bold text-[#0b5347] hover:underline"
                                        >
                                            Public tracker <ExternalLink size={10} />
                                        </Link>
                                    </div>
                                )}
                                <span
                                    className={`rotate-[-6deg] rounded-lg border-2 px-3.5 py-1.5 font-mono text-xs font-extrabold tracking-[0.18em] ${
                                        receipt.paymentStatus === "refunded"
                                            ? "border-accent text-accent-deep"
                                            : "border-brand text-brand"
                                    }`}
                                >
                                    {receipt.paymentStatus === "refunded" ? "REFUNDED" : "PAID"}
                                </span>
                            </div>
                        </div>

                        <div className="border-t border-dashed border-line-strong" />

                        <dl className="m-0 grid min-w-0 divide-y divide-line px-5 py-3 sm:px-8">
                            <ReceiptRow label="Receipt number" value={receipt.receiptNumber} mono />
                            <ReceiptRow label="Booking number" value={receipt.bookingNumber} mono />
                            <ReceiptRow label="Service" value={receipt.serviceTitle} />
                            <ReceiptRow label="Category" value={receipt.category || "Not specified"} />
                            <ReceiptRow label="Professional" value={receipt.providerName} />
                            <ReceiptRow label="Customer" value={receipt.customerName} />
                            <ReceiptRow label="Scheduled for" value={formatDate(receipt.scheduledAt)} />
                            <ReceiptRow label="Service address" value={receipt.address} />
                        </dl>

                        <div className="border-t border-dashed border-line-strong" />

                        <div className="flex items-center justify-between gap-4 bg-brand-soft/45 px-5 py-5 sm:px-8">
                            <span className="font-display text-sm font-bold text-ink">Total amount</span>
                            <strong className="font-display text-2xl font-extrabold text-brand tabular-nums">
                                {formatMoney(receipt.amount)}
                            </strong>
                        </div>

                        <div className="border-t border-dashed border-line-strong" />

                        <dl className="m-0 grid min-w-0 divide-y divide-line px-5 py-3 sm:px-8">
                            <ReceiptRow
                                label="Payment method"
                                value={receipt.paymentMethod === "wallet" ? "Sahulat Wallet" : receipt.paymentMethod}
                            />
                            <ReceiptRow label="Paid at" value={formatDate(receipt.paidAt)} />
                            <ReceiptRow
                                label="Payment status"
                                value={receipt.paymentStatus === "refunded" ? "Refunded" : "Paid"}
                            />
                            {receipt.refund && (
                                <>
                                    <ReceiptRow label="Refund transaction" value={receipt.refund.transactionId} mono />
                                    <ReceiptRow label="Refunded amount" value={formatMoney(receipt.refund.amount)} />
                                    <ReceiptRow label="Refunded at" value={formatDate(receipt.refund.refundedAt)} />
                                </>
                            )}
                        </dl>

                        <div className="border-t border-dashed border-line-strong" />

                        <p className="mb-0 flex items-center justify-center gap-2 px-5 py-5 text-center text-xs text-ink-muted sm:px-8">
                            <ShieldCheck size={15} className="flex-none text-brand" />
                            Thank you for choosing Sahulat. Scan the QR code anytime for public status updates.
                        </p>
                    </article>
                )}
            </div>
        </main>
    );
}
