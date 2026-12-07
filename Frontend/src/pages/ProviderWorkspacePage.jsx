import { useCallback, useEffect, useRef, useState } from "react";
import {
    ArrowRight,
    BadgeCheck,
    BriefcaseBusiness,
    CalendarDays,
    Clock,
    FileCheck2,
    FileText,
    ImagePlus,
    MapPin,
    Pencil,
    Plus,
    RotateCw,
    Save,
    Trash2,
    Upload,
    UserRound,
    X
} from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { apiRequest, formatDate, formatMoney } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import { useLanguage } from "../context/useLanguage.js";
import BookingsPage from "./BookingsPage.jsx";
import { buttonDanger, buttonOutline, buttonPrimary, buttonQuiet, eyebrow, fieldLabel, formError, inputClass } from "../lib/ui.js";
import useScrollReveal from "../hooks/useScrollReveal.js";
import { subscribeToSocket } from "../lib/socket.js";

function VerificationPanel({ user, token, onRefresh }) {
    const { register, handleSubmit, control, reset, setError, clearErrors, formState: { errors, isSubmitting } } = useForm();
    const [message, setMessage] = useState("");
    const files = useWatch({ control, name: "documents" });
    const verification = user.providerProfile?.verificationStatus || "pending";
    const selectedFiles = files ? Array.from(files) : [];

    async function submitDocuments(values) {
        const formData = new FormData();
        Array.from(values.documents).forEach(file => formData.append("documents", file));
        clearErrors("root.server");
        setMessage("");
        try {
            await apiRequest("/providers/me/verification-documents", { method: "POST", token, body: formData });
            await onRefresh();
            setMessage("Documents submitted. Your profile is now in review.");
            reset();
        } catch (requestError) {
            setError("root.server", { type: "server", message: requestError.message });
        }
    }

    return (
        <section className="surface-card mb-6 grid gap-5 rounded-2xl p-5 lg:grid-cols-[1fr_minmax(300px,360px)] lg:items-center lg:p-6">
            <div className="flex items-start gap-4">
                <span
                    className={`grid size-12 flex-none place-items-center rounded-2xl ${
                        verification === "verified"
                            ? "bg-brand-soft text-brand"
                            : verification === "rejected"
                                ? "bg-[#fdf0ee] text-[#9e2c1f] dark:bg-[#2d1412] dark:text-[#fca5a5]"
                                : "bg-[#fef7e2] text-[#8a5508] dark:bg-[#2c220e] dark:text-[#f6c465]"
                    }`}
                >
                    <FileCheck2 size={22} />
                </span>
                <div>
                    <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                            verification === "verified"
                                ? "border-[#b9dfd6] bg-brand-soft text-brand"
                                : verification === "rejected"
                                    ? "border-[#f0c6c0] bg-[#fdf0ee] text-[#9e2c1f] dark:border-[#5d2621] dark:bg-[#2d1412] dark:text-[#fca5a5]"
                                    : "border-[#efd595] bg-[#fef7e2] text-[#8a5508] dark:border-[#5e4618] dark:bg-[#2c220e] dark:text-[#f6c465]"
                        }`}
                    >
                        {verification}
                    </span>
                    <h2 className="mb-1 mt-2 font-display text-lg font-bold text-ink">
                        {verification === "verified"
                            ? "Your account is verified."
                            : verification === "rejected"
                                ? "Document update requested."
                                : "Complete provider verification."}
                    </h2>
                    <p className="mb-0 max-w-2xl text-xs leading-relaxed text-ink-secondary">
                        {verification === "verified"
                            ? "Your services are visible to customers and ready for bookings."
                            : verification === "rejected"
                                ? user.providerProfile?.rejectionReason || "Please review your documents and upload clearer copies."
                                : "Upload your CNIC, trade license, or certificate (PDF, JPEG, PNG). Once an admin verifies you, you can publish services."}
                    </p>
                </div>
            </div>

            {verification !== "verified" && (
                <form className="grid w-full min-w-0 gap-2.5" onSubmit={handleSubmit(submitDocuments)} noValidate>
                    <label className="grid cursor-pointer justify-items-center gap-1.5 rounded-xl border-2 border-dashed border-line-strong bg-[var(--bg-muted)] p-4 text-center text-ink-secondary transition hover:border-brand/50 hover:bg-brand-soft/30">
                        <Upload size={19} className="text-brand" />
                        <strong className="break-words text-xs font-bold text-ink">
                            {selectedFiles.length
                                ? `${selectedFiles.length} file${selectedFiles.length > 1 ? "s" : ""} ready`
                                : "Choose verification documents"}
                        </strong>
                        <span className="text-[11px] text-ink-muted">PDF, JPEG or PNG · max 5 MB each, up to 5 files</span>
                        <input
                            className="sr-only"
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                            multiple
                            {...register("documents", {
                                required: "Choose at least one document to continue.",
                                validate: selected => !selected || selected.length <= 5 || "Choose no more than 5 documents."
                            })}
                        />
                    </label>
                    {selectedFiles.length > 0 && (
                        <ul className="m-0 grid list-none gap-1 p-0">
                            {selectedFiles.map(file => (
                                <li
                                    key={`${file.name}-${file.size}`}
                                    className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-subtle)] px-2.5 py-1.5 text-[11px] text-ink-secondary"
                                >
                                    <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                                        <FileText size={12} className="flex-none text-brand" />
                                        <span className="truncate">{file.name}</span>
                                    </span>
                                    <span className="flex-none font-mono text-[10px] text-ink-muted">
                                        {(file.size / 1024).toFixed(0)} KB
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                    {errors.documents && <p className={formError}>{errors.documents.message}</p>}
                    {errors.root?.server && <p className={formError}>{errors.root.server.message}</p>}
                    {message && <p className="m-0 text-xs font-medium text-brand">{message}</p>}
                    <button className={`${buttonPrimary} w-full`} disabled={isSubmitting}>
                        {isSubmitting ? "Uploading…" : "Submit for verification"}
                        <ArrowRight size={16} />
                    </button>
                </form>
            )}
        </section>
    );
}

function ServiceForm({ categories, token, service, onSaved, onCancel }) {
    const [selectedFile, setSelectedFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState("");
    const [removeImage, setRemoveImage] = useState(false);
    const { register, handleSubmit, reset, setError, clearErrors, formState: { errors, isSubmitting } } = useForm({
        defaultValues: {
            title: service?.title || "",
            category: service?.category?._id || "",
            description: service?.description || "",
            price: service?.price ?? "",
            location: service?.location || ""
        }
    });

    useEffect(() => {
        reset({
            title: service?.title || "",
            category: service?.category?._id || "",
            description: service?.description || "",
            price: service?.price ?? "",
            location: service?.location || ""
        });
    }, [service, reset]);

    useEffect(() => {
        if (!selectedFile) return undefined;
        const objectUrl = URL.createObjectURL(selectedFile);
        const timer = window.setTimeout(() => setPreviewUrl(objectUrl), 0);
        return () => {
            window.clearTimeout(timer);
            URL.revokeObjectURL(objectUrl);
        };
    }, [selectedFile]);

    function handleImagePick(event) {
        const file = event.target.files?.[0];
        clearErrors("root.image");
        if (!file) return;
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
            setError("root.image", { type: "manual", message: "Choose a JPEG, PNG, or WebP image." });
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setError("root.image", { type: "manual", message: "Service image must be 5 MB or smaller." });
            return;
        }
        setRemoveImage(false);
        setSelectedFile(file);
    }

    function clearSelectedImage() {
        setSelectedFile(null);
        setPreviewUrl("");
        if (service?.image) setRemoveImage(true);
    }

    async function submit(values) {
        try {
            let body;
            if (selectedFile || removeImage) {
                const formData = new FormData();
                formData.append("title", values.title);
                formData.append("category", values.category);
                formData.append("price", String(values.price));
                formData.append("location", values.location);
                formData.append("description", values.description);
                if (selectedFile) formData.append("image", selectedFile);
                if (removeImage && !selectedFile) formData.append("removeImage", "true");
                body = formData;
            } else {
                body = JSON.stringify(values);
            }

            await apiRequest(service ? `/services/${service._id}` : "/services", {
                method: service ? "PATCH" : "POST",
                token,
                body
            });
            onSaved();
        } catch (requestError) {
            setError("root.server", { type: "server", message: requestError.message });
        }
    }

    const displayedImage = selectedFile ? previewUrl : removeImage ? "" : service?.image || "";

    return (
        <form className="surface-card mb-6 grid gap-4 rounded-2xl p-5 sm:p-6" onSubmit={handleSubmit(submit)} noValidate>
            <div className="flex items-center justify-between">
                <div>
                    <span className={eyebrow}>Service catalog</span>
                    <h3 className="mb-0 mt-1 font-display text-lg font-bold text-ink">
                        {service ? "Edit service" : "Publish a new service"}
                    </h3>
                </div>
                <button
                    type="button"
                    className="grid size-9 place-items-center rounded-xl border border-line bg-[var(--bg-muted)] text-ink-secondary hover:text-ink"
                    onClick={onCancel}
                    aria-label="Close form"
                >
                    <X size={17} />
                </button>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
                <label className={fieldLabel}>
                    Service name
                    <input
                        className={inputClass}
                        {...register("title", {
                            required: "Enter a service name.",
                            maxLength: { value: 120, message: "Service name must be 120 characters or fewer." }
                        })}
                        placeholder="e.g. Deep home cleaning"
                        maxLength={120}
                    />
                </label>
                <label className={fieldLabel}>
                    Category
                    <select className={inputClass} {...register("category", { required: "Choose a category." })}>
                        <option value="">Choose a category</option>
                        {categories.map(category => (
                            <option value={category._id} key={category._id}>
                                {category.name}
                            </option>
                        ))}
                    </select>
                </label>
                <label className={fieldLabel}>
                    Price (PKR)
                    <input
                        className={`${inputClass} tabular-nums`}
                        type="number"
                        {...register("price", {
                            setValueAs: value => (value === "" ? "" : Number(value)),
                            required: "Enter a price.",
                            validate: value => (Number.isFinite(value) && value >= 1) || "Price must be at least PKR 1."
                        })}
                        min="1"
                        step="0.01"
                        placeholder="2500"
                    />
                </label>
                <label className={fieldLabel}>
                    Service area
                    <input
                        className={inputClass}
                        {...register("location", {
                            required: "Enter a service area.",
                            maxLength: { value: 200, message: "Service area must be 200 characters or fewer." }
                        })}
                        placeholder="DHA Phase 5, Lahore"
                        maxLength={200}
                    />
                </label>
                <label className={`${fieldLabel} sm:col-span-2`}>
                    Description
                    <textarea
                        className={`${inputClass} min-h-24 py-3`}
                        {...register("description", {
                            required: "Enter a description.",
                            maxLength: { value: 3000, message: "Description must be 3,000 characters or fewer." }
                        })}
                        placeholder="Describe what is included, estimated duration, and tools brought."
                        maxLength={3000}
                        rows={3}
                    />
                </label>
                <div className={`${fieldLabel} sm:col-span-2`}>
                    <span>
                        Service picture <span className="font-normal text-ink-muted">(optional · JPEG, PNG, WebP up to 5 MB)</span>
                    </span>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong bg-[var(--bg-muted)] px-4 text-xs font-bold text-ink-secondary transition hover:border-brand/50 hover:text-brand">
                            <ImagePlus size={16} className="text-brand" />
                            <span>{selectedFile ? selectedFile.name : displayedImage ? "Replace picture" : "Upload service picture"}</span>
                            <input
                                type="file"
                                className="sr-only"
                                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                                onChange={handleImagePick}
                            />
                        </label>
                        {displayedImage && (
                            <div className="flex items-center gap-3">
                                <img
                                    src={displayedImage}
                                    alt="Service preview"
                                    className="h-14 w-20 rounded-xl border border-line object-cover"
                                />
                                <button
                                    type="button"
                                    className={`${buttonQuiet} min-h-9 px-3 text-xs`}
                                    onClick={clearSelectedImage}
                                >
                                    <X size={13} /> Remove picture
                                </button>
                            </div>
                        )}
                    </div>
                    {errors.root?.image && <p className={formError}>{errors.root.image.message}</p>}
                </div>
            </div>

            {Object.values(errors)
                .filter(fieldError => fieldError?.message)
                .map((fieldError, index) => (
                    <p className={formError} key={`${fieldError.type}-${index}`}>
                        {fieldError.message}
                    </p>
                ))}
            {errors.root?.server && <p className={formError}>{errors.root.server.message}</p>}

            <button className={`${buttonPrimary} w-full sm:w-max`} disabled={isSubmitting}>
                {isSubmitting ? "Saving…" : service ? "Save changes" : "Publish service"}
                <ArrowRight size={16} />
            </button>
        </form>
    );
}

function ProfileEditor({ user, token, onSaved, onCancel }) {
    const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
        defaultValues: {
            name: user.name || "",
            phone: user.phone || "",
            address: user.address || "",
            bio: user.providerProfile?.bio || ""
        }
    });
    const [error, setError] = useState("");

    async function submit(values) {
        setError("");
        try {
            await apiRequest("/providers/me", { method: "PATCH", token, body: JSON.stringify(values) });
            await onSaved();
        } catch (requestError) {
            setError(requestError.message);
        }
    }

    return (
        <form className="surface-card mb-6 grid gap-4 rounded-2xl p-5 sm:p-6" onSubmit={handleSubmit(submit)} noValidate>
            <div className="flex items-center justify-between">
                <div>
                    <span className={eyebrow}>Public profile</span>
                    <h3 className="mb-0 mt-1 font-display text-lg font-bold text-ink">Provider details</h3>
                </div>
                <button
                    type="button"
                    className="grid size-9 place-items-center rounded-xl border border-line bg-[var(--bg-muted)] text-ink-secondary hover:text-ink"
                    onClick={onCancel}
                    aria-label="Close profile editor"
                >
                    <X size={17} />
                </button>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
                <label className={fieldLabel}>
                    Name
                    <input
                        className={inputClass}
                        autoComplete="name"
                        {...register("name", {
                            required: "Enter your name.",
                            maxLength: { value: 100, message: "Name must be 100 characters or fewer." }
                        })}
                        maxLength={100}
                    />
                </label>
                <label className={fieldLabel}>
                    Phone
                    <input
                        className={inputClass}
                        type="tel"
                        autoComplete="tel"
                        inputMode="tel"
                        {...register("phone", { maxLength: { value: 30, message: "Phone must be 30 characters or fewer." } })}
                        maxLength={30}
                        placeholder="+92 300 000 0000"
                    />
                </label>
                <label className={`${fieldLabel} sm:col-span-2`}>
                    Primary service area
                    <input
                        className={inputClass}
                        autoComplete="street-address"
                        {...register("address", { maxLength: { value: 500, message: "Address must be 500 characters or fewer." } })}
                        maxLength={500}
                        placeholder="City or primary neighborhood"
                    />
                </label>
                <label className={`${fieldLabel} sm:col-span-2`}>
                    Bio
                    <textarea
                        className={`${inputClass} min-h-24 py-3`}
                        {...register("bio", { maxLength: { value: 2000, message: "About text must be 2,000 characters or fewer." } })}
                        maxLength={2000}
                        rows={3}
                        placeholder="Share your experience, certifications, and specialties."
                    />
                </label>
            </div>
            {Object.values(errors).map(fieldError => (
                <p className={formError} key={fieldError.message}>
                    {fieldError.message}
                </p>
            ))}
            {error && <p className={formError}>{error}</p>}
            <button className={`${buttonPrimary} w-full sm:w-max`} disabled={isSubmitting}>
                {isSubmitting ? "Saving…" : "Save profile"}
                <Save size={15} />
            </button>
        </form>
    );
}

function getTodayDateString() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function AvailabilityPanel({ token }) {
    const { t } = useLanguage();
    const [selectedDate, setSelectedDate] = useState(getTodayDateString);
    const [standardSlots, setStandardSlots] = useState(["09:00", "11:00", "13:00", "15:00", "17:00", "19:00"]);
    const [availabilityList, setAvailabilityList] = useState([]);
    const [bookedBookings, setBookedBookings] = useState([]);
    const [draftSlotsByDate, setDraftSlotsByDate] = useState({});
    const [customSlot, setCustomSlot] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    const selectedSlots =
        draftSlotsByDate[selectedDate]
        ?? availabilityList.find(item => item.date === selectedDate)?.slots
        ?? standardSlots;

    const loadAvailability = useCallback(async () => {
        setLoading(true);
        try {
            const result = await apiRequest("/providers/me/availability", { token });
            const data = result.data || {};
            if (data.standardSlots?.length) setStandardSlots(data.standardSlots);
            setAvailabilityList(data.availability || []);
            setBookedBookings(data.bookedSlots || []);
            setDraftSlotsByDate({});
            setError("");
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        const timer = window.setTimeout(loadAvailability, 0);
        return () => window.clearTimeout(timer);
    }, [loadAvailability]);

    const bookedTimesForDate = bookedBookings.filter(booking => {
        const d = new Date(booking.scheduledAt);
        const localDate = new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
        return localDate === selectedDate;
    });

    function isSlotBooked(slot) {
        const slotMs = new Date(`${selectedDate}T${slot}:00`).getTime();
        return bookedTimesForDate.some(booking => Math.abs(new Date(booking.scheduledAt).getTime() - slotMs) <= 59 * 60 * 1000);
    }

    function toggleSlot(slot) {
        if (isSlotBooked(slot)) return;
        const nextSlots = selectedSlots.includes(slot)
            ? selectedSlots.filter(item => item !== slot)
            : [...selectedSlots, slot].sort();
        setDraftSlotsByDate(current => ({ ...current, [selectedDate]: nextSlots }));
        setMessage("");
    }

    function addCustomSlot() {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(customSlot)) {
            setError("Enter a valid 24-hour time such as 14:30.");
            return;
        }
        setError("");
        if (!selectedSlots.includes(customSlot)) {
            setDraftSlotsByDate(current => ({
                ...current,
                [selectedDate]: [...selectedSlots, customSlot].sort()
            }));
        }
        setCustomSlot("");
    }

    async function saveSchedule() {
        setSaving(true);
        setError("");
        setMessage("");
        try {
            await apiRequest("/providers/me/availability", {
                method: "PUT",
                token,
                body: JSON.stringify({ date: selectedDate, slots: selectedSlots })
            });
            setMessage(`Availability saved for ${selectedDate}.`);
            await loadAvailability();
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSaving(false);
        }
    }

    async function clearSchedule() {
        setSaving(true);
        setError("");
        setMessage("");
        try {
            await apiRequest(`/providers/me/availability/${selectedDate}`, { method: "DELETE", token });
            setMessage(`Cleared custom slots for ${selectedDate}.`);
            await loadAvailability();
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSaving(false);
        }
    }

    const allDisplaySlots = [...new Set([...standardSlots, ...selectedSlots])].sort();

    return (
        <section className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
            <div className="surface-card grid gap-5 rounded-2xl p-5 sm:p-6">
                <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                        <h2 className="mb-1 font-display text-lg font-bold text-ink">{t("availabilityTitle")}</h2>
                        <p className="mb-0 text-xs text-ink-secondary">{t("availabilitySubtitle")}</p>
                    </div>
                    <input
                        type="date"
                        className="min-h-10 rounded-xl border border-line-strong bg-[var(--bg-surface)] px-3 text-xs font-bold text-ink outline-none"
                        min={getTodayDateString()}
                        value={selectedDate}
                        onChange={event => setSelectedDate(event.target.value)}
                    />
                </div>

                {error && <p className={formError}>{error}</p>}
                {message && (
                    <p className="m-0 rounded-xl border border-[#b7e2c7] bg-[#e9f9ef] p-3 text-xs font-medium text-[#156936] dark:border-[#1f4d31] dark:bg-[#112a1b] dark:text-[#6ee79d]">
                        {message}
                    </p>
                )}

                {loading ? (
                    <p className="m-0 text-xs text-ink-muted">Loading schedule…</p>
                ) : (
                    <>
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                            {allDisplaySlots.map(slot => {
                                const active = selectedSlots.includes(slot);
                                const booked = isSlotBooked(slot);
                                return (
                                    <button
                                        type="button"
                                        key={slot}
                                        disabled={booked}
                                        onClick={() => toggleSlot(slot)}
                                        className={`flex min-h-11 items-center justify-between rounded-xl border px-3.5 font-mono text-xs font-bold transition ${
                                            booked
                                                ? "cursor-not-allowed border-accent/40 bg-accent-soft text-accent-deep"
                                                : active
                                                    ? "border-brand bg-brand text-white"
                                                    : "border-line bg-[var(--bg-muted)] text-ink-secondary hover:border-brand/40"
                                        }`}
                                    >
                                        <span className="inline-flex items-center gap-1.5">
                                            <Clock size={13} />
                                            {slot}
                                        </span>
                                        <span className="text-[10px] font-sans uppercase">
                                            {booked ? t("slotBooked") : active ? "Open" : "Off"}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex flex-wrap items-end gap-2 border-t border-line pt-4">
                            <label className={fieldLabel}>
                                Add custom time (24h)
                                <input
                                    type="time"
                                    className={`${inputClass} w-36 font-mono text-xs`}
                                    value={customSlot}
                                    onChange={event => setCustomSlot(event.target.value)}
                                />
                            </label>
                            <button type="button" className={buttonOutline} onClick={addCustomSlot}>
                                <Plus size={14} /> Add slot
                            </button>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <button type="button" className={buttonPrimary} onClick={saveSchedule} disabled={saving}>
                                <Save size={15} /> {saving ? "Saving…" : t("saveAvailability")}
                            </button>
                            <button type="button" className={buttonQuiet} onClick={clearSchedule} disabled={saving}>
                                {t("clearDateSchedule")}
                            </button>
                        </div>
                    </>
                )}
            </div>

            <div className="surface-card grid content-start gap-4 rounded-2xl p-5 sm:p-6">
                <h3 className="m-0 font-display text-base font-bold text-ink">
                    Configured dates & active bookings
                </h3>
                {availabilityList.length > 0 ? (
                    <div className="grid gap-2">
                        {availabilityList.slice(0, 6).map(item => (
                            <button
                                type="button"
                                key={item.date}
                                onClick={() => setSelectedDate(item.date)}
                                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-start text-xs transition ${
                                    item.date === selectedDate
                                        ? "border-brand bg-brand-soft text-brand"
                                        : "border-line bg-[var(--bg-muted)]/60 text-ink"
                                }`}
                            >
                                <strong className="font-mono">{item.date}</strong>
                                <span className="text-ink-muted">{item.slots.length} open slots</span>
                            </button>
                        ))}
                    </div>
                ) : (
                    <p className="m-0 text-xs text-ink-muted">No custom date rules yet (standard slots shown).</p>
                )}

                <div className="border-t border-line pt-3">
                    <strong className="mb-2 block text-xs font-bold text-ink">
                        Upcoming reserved slots ({bookedBookings.length})
                    </strong>
                    {bookedBookings.length > 0 ? (
                        <ul className="m-0 grid list-none gap-1.5 p-0">
                            {bookedBookings.slice(0, 6).map(booking => (
                                <li
                                    key={booking._id}
                                    className="flex items-center justify-between rounded-lg bg-[var(--bg-muted)] px-3 py-2 text-xs"
                                >
                                    <span className="font-mono font-semibold text-ink">{booking.bookingNumber}</span>
                                    <span className="text-ink-secondary">{formatDate(booking.scheduledAt)}</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="m-0 text-xs text-ink-muted">No active bookings blocking slots yet.</p>
                    )}
                </div>
            </div>
        </section>
    );
}

export default function ProviderWorkspacePage() {
    const { user, token, refreshUser } = useAuth();
    const { t } = useLanguage();
    const pageRef = useRef(null);
    const [categories, setCategories] = useState([]);
    const [services, setServices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [editingService, setEditingService] = useState(null);
    const [showProfile, setShowProfile] = useState(false);
    const [tab, setTab] = useState("services");
    const [busyId, setBusyId] = useState("");
    const [newBookingCount, setNewBookingCount] = useState(0);
    const [incomingBooking, setIncomingBooking] = useState(null);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [categoryResult, serviceResult] = await Promise.all([
                apiRequest("/categories"),
                apiRequest(`/services?provider=${user._id}`)
            ]);
            setCategories(categoryResult.data || []);
            setServices(serviceResult.data || []);
            setError("");
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setLoading(false);
        }
    }, [user._id]);

    useEffect(() => {
        const timer = window.setTimeout(loadData, 0);
        return () => window.clearTimeout(timer);
    }, [loadData]);

    useEffect(() => {
        if (!user) return undefined;
        return subscribeToSocket(token, "booking:new", booking => {
            setIncomingBooking(booking);
            setNewBookingCount(count => count + 1);
        });
    }, [token, user]);

    async function removeService(serviceId) {
        setBusyId(serviceId);
        try {
            await apiRequest(`/services/${serviceId}`, { method: "DELETE", token });
            await loadData();
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusyId("");
        }
    }

    const verified = user.providerProfile?.verificationStatus === "verified";
    useScrollReveal(pageRef, `${services.map(service => service._id).join(",")}:${tab}:${showForm}:${showProfile}`);

    return (
        <main ref={pageRef} className="mx-auto min-h-[calc(100dvh-var(--site-header-height))] w-full max-w-[1200px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-14">
            <div data-reveal="left" className="mb-7 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
                <div className="min-w-0">
                    <span className={eyebrow}>{t("providerWorkspaceEyebrow")}</span>
                    <h1 className="mb-1 mt-2 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl lg:text-4xl">
                        {t("providerStudio")}<span className="text-accent">.</span>
                    </h1>
                    <p className="mb-0 text-sm text-ink-secondary">
                        {t("providerSubtitle")}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                    <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold ${
                            verified
                                ? "border-[#b9dfd6] bg-brand-soft text-brand"
                                : "border-[#efd595] bg-[#fef7e2] text-[#8a5508] dark:border-[#5e4618] dark:bg-[#2c220e] dark:text-[#f6c465]"
                        }`}
                    >
                        {verified ? <BadgeCheck size={15} /> : <FileCheck2 size={15} />}
                        {verified ? "Verified provider" : "Verification pending"}
                    </span>
                    <button
                        type="button"
                        className={`${buttonOutline} min-h-10 px-3.5 text-xs`}
                        onClick={() => setShowProfile(value => !value)}
                    >
                        <UserRound size={15} /> {t("editProfile")}
                    </button>
                </div>
            </div>

            {incomingBooking && (
                <div className="mb-6 flex flex-col items-start justify-between gap-3 rounded-2xl border border-accent/40 bg-accent-soft p-4 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 items-start gap-3">
                        <span className="grid size-10 flex-none place-items-center rounded-xl bg-[var(--bg-surface)] text-accent-deep">
                            <FileCheck2 size={18} />
                        </span>
                        <div className="min-w-0">
                            <strong className="text-sm font-bold text-ink">New booking request received</strong>
                            <p className="mb-0 mt-0.5 break-words text-xs text-ink-secondary">
                                <span className="font-mono font-semibold">{incomingBooking.bookingNumber}</span> · {incomingBooking.serviceTitle}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        className={`${buttonPrimary} w-full px-4 sm:w-auto`}
                        onClick={() => {
                            setTab("bookings");
                            setNewBookingCount(0);
                            setIncomingBooking(null);
                        }}
                    >
                        Open requests <ArrowRight size={15} />
                    </button>
                </div>
            )}

            {showProfile && (
                <ProfileEditor
                    user={user}
                    token={token}
                    onCancel={() => setShowProfile(false)}
                    onSaved={async () => {
                        await refreshUser();
                        setShowProfile(false);
                    }}
                />
            )}

            {!verified && (
                <div data-reveal="scale">
                    <VerificationPanel user={user} token={token} onRefresh={refreshUser} />
                </div>
            )}

            <div className="scrollbar-hint mb-6 flex max-w-full gap-1.5 overflow-x-auto border-b border-line pb-px">
                <button
                    type="button"
                    className={`inline-flex min-h-11 flex-none items-center gap-2 whitespace-nowrap border-b-2 px-4 text-xs font-bold transition ${
                        tab === "services" ? "border-brand text-brand" : "border-transparent text-ink-muted hover:text-ink"
                    }`}
                    onClick={() => setTab("services")}
                >
                    <BriefcaseBusiness size={16} /> {t("myServicesTab")} ({services.length})
                </button>
                <button
                    type="button"
                    className={`inline-flex min-h-11 flex-none items-center gap-2 whitespace-nowrap border-b-2 px-4 text-xs font-bold transition ${
                        tab === "bookings" ? "border-brand text-brand" : "border-transparent text-ink-muted hover:text-ink"
                    }`}
                    onClick={() => {
                        setTab("bookings");
                        setNewBookingCount(0);
                        setIncomingBooking(null);
                    }}
                >
                    <FileCheck2 size={16} /> {t("bookingRequestsTab")}
                    {newBookingCount > 0 && (
                        <span className="grid min-w-5 place-items-center rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {newBookingCount > 9 ? "9+" : newBookingCount}
                        </span>
                    )}
                </button>
                <button
                    type="button"
                    className={`inline-flex min-h-11 flex-none items-center gap-2 whitespace-nowrap border-b-2 px-4 text-xs font-bold transition ${
                        tab === "availability" ? "border-brand text-brand" : "border-transparent text-ink-muted hover:text-ink"
                    }`}
                    onClick={() => setTab("availability")}
                >
                    <CalendarDays size={16} /> {t("availabilityTab")}
                </button>
            </div>

            {tab === "bookings" ? (
                <BookingsPage embedded />
            ) : tab === "availability" ? (
                <AvailabilityPanel token={token} />
            ) : (
                <section>
                    <div data-reveal="left" className="mb-5 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
                        <div className="min-w-0">
                            <h2 className="mb-1 font-display text-xl font-bold text-ink">Published services</h2>
                            <p className="mb-0 text-sm text-ink-secondary">
                                Clear service titles, descriptions, and areas help customers book with confidence.
                            </p>
                        </div>
                        {verified && (
                            <button
                                type="button"
                                className={`${buttonPrimary} w-full sm:w-auto`}
                                onClick={() => {
                                    setEditingService(null);
                                    setShowForm(value => !value);
                                }}
                            >
                                <Plus size={16} /> Add service
                            </button>
                        )}
                    </div>

                    {showForm && (
                        <div data-reveal="up">
                            <ServiceForm
                                key={editingService?._id || "new-service"}
                                categories={categories}
                                token={token}
                                service={editingService}
                                onCancel={() => {
                                    setShowForm(false);
                                    setEditingService(null);
                                }}
                                onSaved={async () => {
                                    setShowForm(false);
                                    setEditingService(null);
                                    await loadData();
                                }}
                            />
                        </div>
                    )}

                    {error && (
                        <div className="mb-4 flex items-center justify-between rounded-xl border border-[#f0c6c0] bg-[#fdf0ee] p-3.5 text-xs text-[#9e2c1f] dark:border-[#5d2621] dark:bg-[#2d1412] dark:text-[#fca5a5]">
                            <span>{error}</span>
                            <button onClick={loadData} aria-label="Retry">
                                <RotateCw size={15} />
                            </button>
                        </div>
                    )}

                    {loading ? (
                        <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-ink-muted">
                            <span className="size-5 animate-spin rounded-full border-2 border-line-strong border-t-brand" />
                            Loading services…
                        </div>
                    ) : services.length ? (
                        <div className="grid gap-3">
                            {services.map((service, index) => (
                                <article
                                    data-reveal={index % 2 === 0 ? "left" : "right"}
                                    className="surface-card grid min-w-0 gap-4 rounded-2xl p-4 sm:grid-cols-[44px_minmax(0,1fr)_auto_auto] sm:items-center sm:p-5"
                                    key={service._id}
                                >
                                    <span className="hidden size-11 place-items-center overflow-hidden rounded-xl bg-brand-soft text-brand sm:grid">
                                        {service.image
                                            ? <img src={service.image} alt="" className="h-full w-full object-cover" />
                                            : <BriefcaseBusiness size={19} />}
                                    </span>
                                    <div className="grid min-w-0 gap-1">
                                        <strong className="break-words font-display text-sm font-bold text-ink">{service.title}</strong>
                                        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                                            <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 font-medium text-ink-secondary">
                                                {service.category?.name}
                                            </span>
                                            <span className="inline-flex items-center gap-1">
                                                <MapPin size={12} className="text-accent" />
                                                {service.location}
                                            </span>
                                        </div>
                                    </div>
                                    <span className="font-display text-base font-extrabold text-brand tabular-nums">
                                        {formatMoney(service.price)}
                                    </span>
                                    <div className="grid grid-cols-2 gap-2 sm:flex">
                                        <button
                                            type="button"
                                            className={`${buttonOutline} min-h-10 w-full px-3 text-xs sm:w-auto`}
                                            onClick={() => {
                                                setEditingService(service);
                                                setShowForm(true);
                                            }}
                                        >
                                            <Pencil size={13} /> Edit
                                        </button>
                                        <button
                                            type="button"
                                            className={`${buttonDanger} min-h-10 w-full px-3 sm:w-auto`}
                                            disabled={busyId === service._id}
                                            onClick={() => removeService(service._id)}
                                        >
                                            <Trash2 size={13} /> Remove
                                        </button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    ) : (
                        <div className="surface-card grid min-h-[240px] content-center justify-items-center rounded-2xl border-dashed p-8 text-center">
                            <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand">
                                <BriefcaseBusiness size={22} />
                            </span>
                            <h2 className="mb-2 font-display text-lg font-bold text-ink">
                                {verified ? "Publish your first service." : "Verification comes first."}
                            </h2>
                            <p className="mb-5 max-w-md text-xs leading-relaxed text-ink-secondary">
                                {verified
                                    ? "Add a service listing so customers in your area can find and book you."
                                    : "Once an administrator reviews and approves your documents, you can publish services here."}
                            </p>
                            {verified && (
                                <button type="button" className={buttonPrimary} onClick={() => setShowForm(true)}>
                                    <Plus size={16} /> Add first service
                                </button>
                            )}
                        </div>
                    )}
                </section>
            )}
        </main>
    );
}
