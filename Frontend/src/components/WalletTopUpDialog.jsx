import { useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import Modal from "./Modal.jsx";
import { apiRequest, formatMoney } from "../lib/api.js";
import { buttonOutline, buttonPrimary, buttonQuiet, fieldLabel, inputClass } from "../lib/ui.js";

const presetAmounts = [500, 1_000, 2_000, 5_000];

export default function WalletTopUpDialog({ token, onClose, onSuccess }) {
    const [selectedPreset, setSelectedPreset] = useState(500);
    const [customAmount, setCustomAmount] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const attempt = useRef(null);
    const amount = customAmount === "" ? selectedPreset : Number(customAmount);

    function closeDialog() {
        if (!submitting) onClose();
    }

    function selectPreset(value) {
        setSelectedPreset(value);
        setCustomAmount("");
        setError("");
    }

    async function submitTopUp(event) {
        event.preventDefault();
        setError("");
        if (!Number.isFinite(amount) || amount < 100 || amount > 50_000) {
            setError("Enter an amount between PKR 100 and PKR 50,000.");
            return;
        }

        setSubmitting(true);
        try {
            if (typeof globalThis.crypto?.randomUUID !== "function") {
                throw new Error("Secure request IDs are unavailable. Open Sahulat over HTTPS or localhost and try again.");
            }
            if (attempt.current?.amount !== amount) {
                attempt.current = { amount, key: globalThis.crypto.randomUUID() };
            }
            const result = await apiRequest("/wallet/topup", {
                method: "POST",
                token,
                headers: { "Idempotency-Key": attempt.current.key },
                body: JSON.stringify({ amount })
            });
            if (!result.data?.payment || !result.data?.wallet) {
                throw new Error("The top-up response was incomplete. Please refresh your wallet before retrying.");
            }
            onSuccess(result.data);
            onClose();
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <Modal title="Add funds to wallet" eyebrow="Simulated Sahulat Wallet" onClose={closeDialog}>
            <form className="grid gap-5" onSubmit={submitTopUp}>
                <div className="flex items-start gap-2.5 rounded-xl border border-line bg-[var(--bg-muted)] p-3.5 text-xs leading-relaxed text-ink-secondary">
                    <ShieldCheck size={17} className="mt-0.5 flex-none text-brand" />
                    <span>Simulated top-up for testing and bookings — no real card or bank details are collected.</span>
                </div>

                <fieldset className="grid gap-2">
                    <legend className={`${fieldLabel} mb-2`}>Quick amounts</legend>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {presetAmounts.map(preset => {
                            const selected = customAmount === "" && selectedPreset === preset;
                            return (
                                <button
                                    className={`${selected ? buttonPrimary : buttonOutline} w-full px-2 text-xs tabular-nums`}
                                    key={preset}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => selectPreset(preset)}
                                >
                                    {formatMoney(preset)}
                                </button>
                            );
                        })}
                    </div>
                </fieldset>

                <label className={fieldLabel}>
                    Custom amount (PKR)
                    <input
                        className={`${inputClass} tabular-nums`}
                        type="number"
                        inputMode="numeric"
                        min="100"
                        max="50000"
                        step="1"
                        value={customAmount}
                        onChange={event => {
                            setSelectedPreset(null);
                            setCustomAmount(event.target.value);
                            setError("");
                        }}
                        placeholder="Enter PKR 100–50,000"
                        autoComplete="off"
                    />
                </label>

                {error && <p className="m-0 text-xs font-medium text-[#b93829] dark:text-[#f38b7d]" role="alert">{error}</p>}

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button className={`${buttonQuiet} w-full sm:w-auto`} type="button" onClick={closeDialog} disabled={submitting}>
                        Cancel
                    </button>
                    <button className={`${buttonPrimary} w-full sm:w-auto`} type="submit" disabled={submitting}>
                        {submitting && <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />}
                        {submitting ? "Adding funds…" : `Add ${Number.isFinite(amount) && amount >= 100 ? formatMoney(amount) : "funds"}`}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
