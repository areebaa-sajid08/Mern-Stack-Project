import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, CalendarDays, Clock, MapPin, ShieldCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { apiRequest, formatMoney } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import { useLanguage } from "../context/useLanguage.js";
import Modal from "./Modal.jsx";
import { buttonPrimary, fieldLabel, formError, inputClass, inputWrap } from "../lib/ui.js";

function getDefaultSchedule() {
    const date = new Date(Date.now() + 2 * 60 * 60 * 1000);
    date.setMinutes(Math.ceil(date.getMinutes() / 30) * 30, 0, 0);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function getTodayDateString() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export default function BookingDialog({ service, onClose }) {
    const { user, token } = useAuth();
    const { t } = useLanguage();
    const navigate = useNavigate();
    const [slotDate, setSlotDate] = useState(getTodayDateString);
    const [selectedSlot, setSelectedSlot] = useState("");
    const [mountTimeMs] = useState(() => Date.now());
    const [availabilityData, setAvailabilityData] = useState({
        standardSlots: ["09:00", "11:00", "13:00", "15:00", "17:00", "19:00"],
        availability: [],
        bookedSlots: []
    });

    const { register, handleSubmit, setValue, setError, formState: { errors, isSubmitting } } = useForm({
        defaultValues: { scheduledAt: getDefaultSchedule(), address: user?.address || "", notes: "" }
    });

    useEffect(() => {
        const providerId = service?.provider?._id;
        if (!providerId) return undefined;
        let active = true;
        apiRequest(`/providers/${providerId}/availability`)
            .then(result => {
                if (active && result.data) setAvailabilityData(result.data);
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [service?.provider?._id]);

    const dayConfig = useMemo(
        () => availabilityData.availability.find(item => item.date === slotDate),
        [availabilityData.availability, slotDate]
    );

    const slotOptions = useMemo(() => {
        const baseSlots = dayConfig ? dayConfig.slots : availabilityData.standardSlots;
        const bookedMs = availabilityData.bookedSlots.map(value => new Date(value).getTime());
        return baseSlots.map(time => {
            const slotLocal = new Date(`${slotDate}T${time}:00`);
            const slotMs = slotLocal.getTime();
            const isPast = slotMs <= mountTimeMs;
            const isBooked = bookedMs.some(existing => Math.abs(existing - slotMs) <= 59 * 60 * 1000);
            return { time, isPast, isBooked, disabled: isPast || isBooked };
        });
    }, [availabilityData.bookedSlots, availabilityData.standardSlots, dayConfig, mountTimeMs, slotDate]);

    function pickSlot(time) {
        setSelectedSlot(time);
        setValue("scheduledAt", `${slotDate}T${time}`, { shouldValidate: true });
    }

    async function submit(values) {
        if (!user) {
            onClose();
            navigate("/login");
            return;
        }
        if (user.role !== "customer") {
            setError("root.server", { type: "server", message: "Only customer accounts can request bookings." });
            return;
        }
        try {
            const chosenDate = new Date(values.scheduledAt);
            const chosenLocal = new Date(chosenDate.getTime() - chosenDate.getTimezoneOffset() * 60_000).toISOString();
            await apiRequest("/bookings", {
                method: "POST",
                token,
                body: JSON.stringify({
                    serviceId: service._id,
                    scheduledAt: chosenDate.toISOString(),
                    slotDate: chosenLocal.slice(0, 10),
                    slotTime: selectedSlot || chosenLocal.slice(11, 16),
                    address: values.address,
                    notes: values.notes
                })
            });
            onClose();
            navigate("/bookings");
        } catch (requestError) {
            setError("root.server", { type: "server", message: requestError.message });
        }
    }

    return (
        <Modal title="Request a booking" eyebrow="Verified service" onClose={onClose} size="modal-wide">
            <div className="mb-5 flex min-w-0 items-center justify-between gap-3 rounded-xl border border-line bg-[var(--bg-muted)] p-3.5">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-10 flex-none place-items-center rounded-xl bg-brand-soft text-brand">
                        <BadgeCheck size={20} />
                    </span>
                    <div className="grid min-w-0 gap-0.5">
                        <strong className="truncate text-sm font-bold text-ink">{service.title}</strong>
                        <span className="truncate text-xs text-ink-muted">
                            {service.provider?.name} · {service.location}
                        </span>
                    </div>
                </div>
                <strong className="flex-none whitespace-nowrap font-display text-base font-extrabold text-brand tabular-nums">
                    {formatMoney(service.price)}
                </strong>
            </div>

            <form className="grid gap-4" onSubmit={handleSubmit(submit)} noValidate>
                {/* Provider Availability Slot Picker */}
                <div className="grid gap-2.5 rounded-xl border border-line bg-[var(--bg-muted)]/60 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
                            <Clock size={14} className="text-brand" /> {t("availableTimeSlots")}
                        </span>
                        <input
                            type="date"
                            className="min-h-9 rounded-lg border border-line bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-ink outline-none"
                            min={getTodayDateString()}
                            value={slotDate}
                            onChange={event => {
                                setSlotDate(event.target.value);
                                setSelectedSlot("");
                            }}
                            aria-label="Choose date for slots"
                        />
                    </div>
                    {slotOptions.length > 0 ? (
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                            {slotOptions.map(option => {
                                const active = selectedSlot === option.time;
                                return (
                                    <button
                                        type="button"
                                        key={option.time}
                                        disabled={option.disabled}
                                        onClick={() => pickSlot(option.time)}
                                        className={`min-h-10 rounded-lg border px-2 font-mono text-xs font-bold transition ${
                                            active
                                                ? "border-brand bg-brand text-white"
                                                : option.disabled
                                                    ? "cursor-not-allowed border-line bg-[var(--bg-subtle)] text-ink-muted/60 line-through"
                                                    : "border-line-strong bg-[var(--bg-surface)] text-ink hover:border-brand/50"
                                        }`}
                                        title={option.isBooked ? t("slotBooked") : option.isPast ? "Past time" : "Available"}
                                    >
                                        {option.time}
                                    </button>
                                );
                            })}
                        </div>
                    ) : (
                        <p className="m-0 text-xs text-ink-muted">No open slots configured on this date. Pick another date.</p>
                    )}
                </div>

                <label className={fieldLabel}>
                    {t("customDateTime")}
                    <span className={inputWrap}>
                        <CalendarDays size={17} className="flex-none text-brand" />
                        <input
                            className="w-full border-0 bg-transparent text-sm text-ink outline-none"
                            type="datetime-local"
                            {...register("scheduledAt", {
                                required: "Choose a date and time.",
                                validate: value => new Date(value) > new Date() || "Choose a future date and time.",
                                onChange: () => setSelectedSlot("")
                            })}
                            min={getDefaultSchedule()}
                        />
                    </span>
                </label>
                {errors.scheduledAt && <p className={formError}>{errors.scheduledAt.message}</p>}

                <label className={fieldLabel}>
                    Service address
                    <span className={inputWrap}>
                        <MapPin size={17} className="flex-none text-accent" />
                        <input
                            className="min-w-0 w-full border-0 bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted/70"
                            autoComplete="street-address"
                            {...register("address", {
                                required: "Enter a service address.",
                                validate: value => value.trim().length > 0 || "Enter a service address.",
                                maxLength: { value: 500, message: "Address must be 500 characters or fewer." }
                            })}
                            placeholder="House / apartment, street, area, city"
                            maxLength={500}
                        />
                    </span>
                </label>
                {errors.address && <p className={formError}>{errors.address.message}</p>}

                <label className={fieldLabel}>
                    <span>
                        Job details <span className="font-normal text-ink-muted">(optional)</span>
                    </span>
                    <textarea
                        className={`${inputClass} min-h-24 resize-y py-3 leading-relaxed`}
                        {...register("notes", { maxLength: { value: 2000, message: "Notes must be 2,000 characters or fewer." } })}
                        placeholder="Describe what needs attention, access instructions, or special requests"
                        maxLength={2000}
                        rows={3}
                    />
                </label>
                {errors.notes && <p className={formError}>{errors.notes.message}</p>}
                {errors.root?.server && <p className={formError}>{errors.root.server.message}</p>}

                <button className={`${buttonPrimary} w-full`} disabled={isSubmitting}>
                    {isSubmitting ? "Sending request…" : "Confirm booking request"}
                </button>

                <p className="m-0 flex items-center justify-center gap-1.5 text-center text-xs text-ink-muted">
                    <ShieldCheck size={14} className="flex-none text-brand" />
                    No upfront charge — pay securely from your Sahulat Wallet when ready.
                </p>
            </form>
        </Modal>
    );
}
