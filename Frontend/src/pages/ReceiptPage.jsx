import { useEffect, useState } from "react";
import { ArrowLeft, FileText, Printer, ShieldCheck } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { apiRequest, formatDate, formatMoney } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import { buttonOutline, buttonPrimary } from "../lib/ui.js";

function ReceiptRow({ label, value }) {
    return (
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-start gap-3 py-2 text-xs sm:flex sm:justify-between sm:gap-5">
            <dt className="min-w-0 break-words text-[#718078]">{label}</dt>
            <dd className="m-0 min-w-0 break-words text-right font-semibold text-[#263a2e] [overflow-wrap:anywhere] sm:max-w-[65%]">{value}</dd>
        </div>
    );
}

export default function ReceiptPage() {
    const { id } = useParams();
    const { token } = useAuth();
    const [receipt, setReceipt] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [retryKey, setRetryKey] = useState(0);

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

    return (
        <main className="receipt-page min-h-[calc(100dvh-var(--site-header-height))] bg-[#f7f5eb] px-4 py-8 sm:py-10 md:py-14">
            <div className="mx-auto w-full max-w-[640px]">
                <div className="receipt-no-print mb-5 flex flex-wrap items-center justify-between gap-3">
                    <Link to="/bookings" className={`${buttonOutline} min-h-11 flex-1 px-3 sm:flex-none`}><ArrowLeft size={15} /> Back to bookings</Link>
                    {receipt && <button className={`${buttonPrimary} min-h-11 flex-1 px-3 sm:flex-none`} onClick={() => window.print()}><Printer size={15} /> Print</button>}
                </div>
                {loading && (
                    <div className="flex min-h-64 items-center justify-center gap-3 text-xs text-[#88948b]">
                        <span className="size-[17px] animate-spin rounded-full border-2 border-[#dfe7dd] border-t-brand" />
                        Loading receipt…
                    </div>
                )}
                {!loading && error && (
                    <section className="rounded-2xl border border-[#e4e9df] bg-[#fffdf5] p-6 text-center shadow-sm sm:p-9" role="alert">
                        <span className={`mx-auto mb-4 grid size-12 place-items-center rounded-xl ${error.notPaid ? "bg-accent-soft text-accent-deep" : "bg-[#fbefeb] text-[#a05c4c]"}`}>
                            <FileText size={22} />
                        </span>
                        <h1 className="mb-2 font-display text-xl font-bold text-brand-dark">{error.notPaid ? "Receipt not available yet" : "We couldn’t load this receipt"}</h1>
                        <p className="mx-auto mb-5 max-w-md text-xs leading-relaxed text-[#718078]">{error.message}</p>
                        <div className="receipt-no-print flex flex-wrap justify-center gap-2">
                            {!error.notPaid && <button className={buttonPrimary} onClick={retry}>Try again</button>}
                            <Link to="/bookings" className={buttonOutline}>Back to bookings</Link>
                        </div>
                    </section>
                )}
                {!loading && !error && receipt && (
                    <article className="receipt-card min-w-0 overflow-hidden rounded-xl border border-[#e5e2d4] bg-[#fffdf5] shadow-xl shadow-[#134E4A]/10 sm:rounded-2xl">
                        <div className="flex flex-col items-start justify-between gap-4 p-4 sm:flex-row sm:p-6 lg:p-8">
                            <div className="flex min-w-0 items-center gap-3">
                                <span className="grid size-11 place-items-center rounded-[13px_13px_13px_4px] bg-brand text-lg font-extrabold text-white">s</span>
                                <div className="min-w-0">
                                    <p className="mb-0 text-xs font-bold uppercase tracking-[1.65px] text-brand">Sahulat Services</p>
                                    <h1 className="mb-0 mt-1 font-display text-lg font-bold text-brand-dark sm:text-xl">Payment receipt</h1>
                                </div>
                            </div>
                            <span className={`rotate-[-8deg] rounded-md border-2 px-3 py-1.5 text-xs font-black tracking-[2px] ${receipt.paymentStatus === "refunded" ? "border-accent-deep text-accent-deep" : "border-brand text-brand"}`}>
                                {receipt.paymentStatus === "refunded" ? "REFUNDED" : "PAID"}
                            </span>
                        </div>

                        <div className="mx-4 border-t border-dashed border-[#cbd4c8] sm:mx-6 lg:mx-8" />

                        <dl className="grid min-w-0 px-4 py-4 sm:px-6 lg:px-8">
                            <ReceiptRow label="Receipt number" value={receipt.receiptNumber} />
                            <ReceiptRow label="Booking number" value={receipt.bookingNumber} />
                            <ReceiptRow label="Service" value={receipt.serviceTitle} />
                            <ReceiptRow label="Category" value={receipt.category || "Not specified"} />
                            <ReceiptRow label="Professional" value={receipt.providerName} />
                            <ReceiptRow label="Customer" value={receipt.customerName} />
                            <ReceiptRow label="Scheduled for" value={formatDate(receipt.scheduledAt)} />
                            <ReceiptRow label="Service address" value={receipt.address} />
                        </dl>

                        <div className="mx-4 border-t border-dashed border-[#cbd4c8] sm:mx-6 lg:mx-8" />

                        <div className="flex items-center justify-between gap-4 px-4 py-5 sm:px-6 lg:px-8">
                            <span className="font-display text-sm font-bold text-brand-dark">Amount</span>
                            <strong className="font-display text-xl font-extrabold text-brand-dark">{formatMoney(receipt.amount)}</strong>
                        </div>

                        <div className="mx-4 border-t border-dashed border-[#cbd4c8] sm:mx-6 lg:mx-8" />

                        <dl className="grid min-w-0 px-4 py-4 sm:px-6 lg:px-8">
                            <ReceiptRow label="Payment method" value={receipt.paymentMethod === "wallet" ? "Sahulat wallet" : receipt.paymentMethod} />
                            <ReceiptRow label="Paid at" value={formatDate(receipt.paidAt)} />
                            <ReceiptRow label="Payment status" value={receipt.paymentStatus === "refunded" ? "Refunded" : "Paid"} />
                            {receipt.refund && (
                                <>
                                    <ReceiptRow label="Refund transaction" value={receipt.refund.transactionId} />
                                    <ReceiptRow label="Refunded amount" value={formatMoney(receipt.refund.amount)} />
                                    <ReceiptRow label="Refunded at" value={formatDate(receipt.refund.refundedAt)} />
                                </>
                            )}
                        </dl>

                        <div className="mx-4 border-t border-dashed border-[#cbd4c8] sm:mx-6 lg:mx-8" />

                        <p className="mb-0 flex items-start justify-center gap-2 px-4 py-5 text-center text-xs text-[#718078] sm:items-center sm:px-6 lg:px-8">
                            <ShieldCheck size={15} className="text-brand" />
                            Thank you for choosing Sahulat. Keep this receipt for your records.
                        </p>
                    </article>
                )}
            </div>
        </main>
    );
}
