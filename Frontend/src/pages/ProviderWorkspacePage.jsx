import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, BadgeCheck, BriefcaseBusiness, FileCheck2, Pencil, Plus, RotateCw, Save, Upload, UserRound, X } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { apiRequest, formatMoney } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import BookingsPage from "./BookingsPage.jsx";
import { buttonOutline, buttonPrimary, buttonQuiet, eyebrow, fieldLabel, formError, inputClass } from "../lib/ui.js";
import useScrollReveal from "../hooks/useScrollReveal.js";
import { subscribeToSocket } from "../lib/socket.js";

function VerificationPanel({ user, token, onRefresh }) {
    const { register, handleSubmit, control, reset, setError, clearErrors, formState: { errors, isSubmitting } } = useForm();
    const [message, setMessage] = useState("");
    const files = useWatch({ control, name: "documents" });
    const verification = user.providerProfile?.verificationStatus || "pending";

    async function submitDocuments(values) {
        const formData = new FormData();
        Array.from(values.documents).forEach(file => formData.append("documents", file));
        clearErrors("root.server");
        setMessage("");
        try {
            await apiRequest("/providers/me/verification-documents", { method: "POST", token, body: formData });
            await onRefresh();
            setMessage("Documents sent. Your profile is back in review.");
            reset();
        } catch (requestError) {
            setError("root.server", { type: "server", message: requestError.message });
        }
    }

    return (
        <section className="mb-6 grid gap-5 rounded-xl border border-[#e4e9df] bg-white p-4 sm:grid-cols-[1fr_auto] sm:items-center sm:p-5">
            <div className="flex items-start gap-3">
                <span className={`grid size-11 flex-none place-items-center rounded-xl ${verification === "verified" ? "bg-[#eaf4e9] text-brand" : verification === "rejected" ? "bg-[#fbefeb] text-[#a05c4c]" : "bg-[#f5f0df] text-[#867138]"}`}><FileCheck2 size={22} /></span>
                <div><span className={`inline-flex w-max rounded-full border px-2 py-1 text-xs font-bold ${verification === "verified" ? "border-[#d7e8d6] bg-[#edf6e9] text-[#42774f]" : verification === "rejected" ? "border-[#efdbd5] bg-[#fbefeb] text-[#a05c4c]" : "border-[#f1e3ba] bg-[#fbf5e4] text-[#906a23]"}`}>{verification}</span><h2 className="mb-1 mt-2 font-display text-[16px] font-bold text-[#34463a]">{verification === "verified" ? "You’re ready to work." : verification === "rejected" ? "A quick update needed." : "Let’s get your profile verified."}</h2><p className="mb-0 max-w-2xl text-xs leading-relaxed text-[#859087]">{verification === "verified" ? "Your services are visible to customers. You can start adding your offerings." : verification === "rejected" ? user.providerProfile?.rejectionReason || "Please review your documents and submit them again." : "Share a few documents with our team. Once approved, you can publish services and receive booking requests."}</p></div>
            </div>
            {verification !== "verified" && (
                <form className="grid w-full min-w-0 gap-2 sm:min-w-[290px]" onSubmit={handleSubmit(submitDocuments)} noValidate>
                    <label className="grid cursor-pointer justify-items-center gap-2 rounded-lg border border-dashed border-[#d6dfd3] bg-[#f7f9f4] p-4 text-center text-[#6b8170]"><Upload size={19} /><strong className="break-words text-xs">{files?.length ? `${files.length} document${files.length > 1 ? "s" : ""} selected` : "Choose verification documents"}</strong><span className="text-xs text-[#929d94]">PDF, JPEG or PNG · up to 5 MB each, max 5 files</span><input className="sr-only" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" multiple {...register("documents", { required: "Choose at least one document to continue.", validate: selected => !selected || selected.length <= 5 || "Choose no more than 5 documents." })} /></label>
                    {errors.documents && <p className={formError}>{errors.documents.message}</p>}
                    {errors.root?.server && <p className={formError}>{errors.root.server.message}</p>}
                    {message && <p className="m-0 text-xs text-[#3b7851]">{message}</p>}
                    <button className={`${buttonPrimary} w-full sm:w-auto`} disabled={isSubmitting}>{isSubmitting ? "Uploading…" : "Submit for review"} <ArrowRight size={16} /></button>
                </form>
            )}
        </section>
    );
}

function ServiceForm({ categories, token, service, onSaved, onCancel }) {
    const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm({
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

    async function submit(values) {
        try {
            await apiRequest(service ? `/services/${service._id}` : "/services", {
                method: service ? "PATCH" : "POST",
                token,
                body: JSON.stringify(values)
            });
            onSaved();
        } catch (requestError) {
            setError("root.server", { type: "server", message: requestError.message });
        }
    }

    return (
        <form className="mb-5 grid gap-4 rounded-xl border border-[#e4e9df] bg-white p-4 sm:p-5" onSubmit={handleSubmit(submit)} noValidate>
            <div className="flex items-center justify-between"><div><span className={eyebrow}>Share what you do</span><h3 className="mb-0 mt-1 font-display text-[16px] font-bold text-[#34463a]">{service ? "Edit service" : "New service"}</h3></div><button type="button" className="grid size-8 place-items-center rounded-lg text-[#819087] hover:bg-[#f1f3ee]" onClick={onCancel} aria-label="Close form"><X size={18} /></button></div>
            <div className="grid gap-3 sm:grid-cols-2">
                <label className={fieldLabel}>Service name<input className={inputClass} {...register("title", { required: "Enter a service name.", maxLength: { value: 120, message: "Service name must be 120 characters or fewer." } })} placeholder="e.g. Deep home cleaning" maxLength={120} /></label>
                <label className={fieldLabel}>Category<select className={inputClass} {...register("category", { required: "Choose a category." })}><option value="">Choose a category</option>{categories.map(category => <option value={category._id} key={category._id}>{category.name}</option>)}</select></label>
                <label className={fieldLabel}>Price (PKR)<input className={inputClass} type="number" {...register("price", { setValueAs: value => value === "" ? "" : Number(value), required: "Enter a price.", validate: value => Number.isFinite(value) && value >= 1 || "Price must be at least PKR 1." })} min="1" step="0.01" placeholder="2500" /></label>
                <label className={fieldLabel}>Service area<input className={inputClass} {...register("location", { required: "Enter a service area.", maxLength: { value: 200, message: "Service area must be 200 characters or fewer." } })} placeholder="Lahore, DHA" maxLength={200} /></label>
                <label className={`${fieldLabel} sm:col-span-2`}>Description<textarea className={`${inputClass} min-h-24 py-3`} {...register("description", { required: "Enter a description.", maxLength: { value: 3000, message: "Description must be 3,000 characters or fewer." } })} placeholder="Tell customers what’s included and what makes your service special." maxLength={3000} rows={4} /></label>
            </div>
            {Object.values(errors).filter(fieldError => fieldError?.message).map((fieldError, index) => <p className={formError} key={`${fieldError.type}-${index}`}>{fieldError.message}</p>)}
            {errors.root?.server && <p className={formError}>{errors.root.server.message}</p>}
            <button className={`${buttonPrimary} w-full sm:w-max`} disabled={isSubmitting}>{isSubmitting ? "Saving…" : service ? "Save changes" : "Publish service"} <ArrowRight size={16} /></button>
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
        <form className="mb-5 grid gap-4 rounded-xl border border-[#e4e9df] bg-white p-4 sm:p-5" onSubmit={handleSubmit(submit)} noValidate>
            <div className="flex items-center justify-between"><div><span className={eyebrow}>Your public profile</span><h3 className="mb-0 mt-1 font-display text-[16px] font-bold text-[#34463a]">Introduce yourself</h3></div><button type="button" className="grid size-8 place-items-center rounded-lg text-[#819087] hover:bg-[#f1f3ee]" onClick={onCancel} aria-label="Close profile editor"><X size={18} /></button></div>
            <div className="grid gap-3 sm:grid-cols-2">
                <label className={fieldLabel}>Name<input className={inputClass} autoComplete="name" {...register("name", { required: "Enter your name.", maxLength: { value: 100, message: "Name must be 100 characters or fewer." } })} maxLength={100} /></label>
                <label className={fieldLabel}>Phone<input className={inputClass} type="tel" autoComplete="tel" inputMode="tel" {...register("phone", { maxLength: { value: 30, message: "Phone must be 30 characters or fewer." } })} maxLength={30} placeholder="Contact number" /></label>
                <label className={`${fieldLabel} sm:col-span-2`}>Service address<input className={inputClass} autoComplete="street-address" {...register("address", { maxLength: { value: 500, message: "Address must be 500 characters or fewer." } })} maxLength={500} placeholder="City or service area" /></label>
                <label className={`${fieldLabel} sm:col-span-2`}>About you<textarea className={`${inputClass} min-h-24 py-3`} {...register("bio", { maxLength: { value: 2000, message: "About text must be 2,000 characters or fewer." } })} maxLength={2000} rows={3} placeholder="A short introduction and the experience you bring." /></label>
            </div>
            {Object.values(errors).map(fieldError => <p className={formError} key={fieldError.message}>{fieldError.message}</p>)}
            {error && <p className={formError}>{error}</p>}
            <button className={`${buttonPrimary} w-full sm:w-max`} disabled={isSubmitting}>{isSubmitting ? "Saving…" : "Save profile"} <Save size={15} /></button>
        </form>
    );
}

export default function ProviderWorkspacePage() {
    const { user, token, refreshUser } = useAuth();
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
        <main ref={pageRef} className="mx-auto min-h-[calc(100dvh-var(--site-header-height))] w-full max-w-[1184px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-16">
            <div data-reveal="left" className="mb-7 flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-end">
                <div className="min-w-0"><span className={eyebrow}>Your business, in one place</span><h1 className="mb-1 mt-2 font-display text-2xl font-bold tracking-tight text-[#20342a] sm:text-3xl lg:text-4xl">Provider studio<span className="text-accent">.</span></h1><p className="mb-0 text-sm text-[#879189]">Make great work easier to find.</p></div>
                <div className="flex flex-wrap items-center gap-3">
                    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold ${verified ? "border-[#d7e8d6] bg-[#edf6e9] text-[#42774f]" : "border-[#f1e3ba] bg-[#fbf5e4] text-[#906a23]"}`}>{verified ? <BadgeCheck size={16} /> : <FileCheck2 size={16} />}{verified ? "Verified professional" : "Verification in progress"}</span>
                    <button className={`${buttonOutline} min-h-9 px-3 text-xs`} onClick={() => setShowProfile(value => !value)}><UserRound size={15} /> Edit profile</button>
                </div>
            </div>
            {incomingBooking && <div className="mb-5 flex flex-col items-start justify-between gap-3 rounded-xl border border-accent/30 bg-accent-soft/50 p-4 sm:flex-row sm:items-center"><div className="flex min-w-0 items-start gap-3"><span className="grid size-11 flex-none place-items-center rounded-lg bg-white text-accent-deep"><FileCheck2 size={18} /></span><div className="min-w-0"><strong className="text-sm text-brand-dark">New booking request</strong><p className="mb-0 mt-1 break-words text-xs text-[#718078]">{incomingBooking.bookingNumber} · {incomingBooking.serviceTitle}</p></div></div><button className={`${buttonPrimary} w-full px-3 sm:w-auto`} onClick={() => { setTab("bookings"); setNewBookingCount(0); setIncomingBooking(null); }}>View requests <ArrowRight size={15} /></button></div>}
            {showProfile && <ProfileEditor user={user} token={token} onCancel={() => setShowProfile(false)} onSaved={async () => { await refreshUser(); setShowProfile(false); }} />}
            {!verified && <div data-reveal="scale"><VerificationPanel user={user} token={token} onRefresh={refreshUser} /></div>}
            <div className="scrollbar-hint mb-4 flex max-w-full gap-1 overflow-x-auto border-b border-[#e7e9e2]">
                <button className={`inline-flex flex-none items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-xs font-semibold ${tab === "services" ? "border-[#52785c] text-[#315840]" : "border-transparent text-[#89948c]"}`} onClick={() => setTab("services")}><BriefcaseBusiness size={16} /> My services</button>
                <button className={`inline-flex flex-none items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-xs font-semibold ${tab === "bookings" ? "border-[#52785c] text-[#315840]" : "border-transparent text-[#89948c]"}`} onClick={() => { setTab("bookings"); setNewBookingCount(0); setIncomingBooking(null); }}><FileCheck2 size={16} /> Booking requests{newBookingCount > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-accent-soft px-1.5 py-0.5 text-xs font-bold text-accent-deep">{newBookingCount > 9 ? "9+" : newBookingCount}</span>}</button>
            </div>
            {tab === "bookings" ? <BookingsPage embedded /> : (
                <section>
                    <div data-reveal="left" className="mb-4 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end"><div className="min-w-0"><h2 className="mb-1 font-display text-lg font-bold text-[#304236] sm:text-xl">What you offer</h2><p className="mb-0 text-sm text-[#879189]">Clear details help the right customers find you.</p></div>{verified && <button className={`${buttonPrimary} w-full sm:w-auto`} onClick={() => { setEditingService(null); setShowForm(value => !value); }}><Plus size={17} /> Add a service</button>}</div>
                    {showForm && <div data-reveal="up"><ServiceForm categories={categories} token={token} service={editingService} onCancel={() => { setShowForm(false); setEditingService(null); }} onSaved={async () => { setShowForm(false); setEditingService(null); await loadData(); }} /></div>}
                    {error && <div className="mb-4 flex items-center justify-between rounded-lg border border-[#f0d7d0] bg-[#fcf0ed] p-3 text-xs text-[#a44f42]">{error}<button onClick={loadData} aria-label="Retry"><RotateCw size={15} /></button></div>}
                    {loading ? <div className="flex min-h-48 items-center justify-center gap-3 text-xs text-[#88948b]"><span className="size-[17px] animate-spin rounded-full border-2 border-[#dfe7dd] border-t-[#50785b]" />Loading services…</div> : services.length ? (
                        <div className="grid gap-2">{services.map((service, index) => <article data-reveal={index % 2 === 0 ? "left" : "right"} className="grid min-w-0 gap-3 rounded-xl border border-[#e7e9e2] bg-white p-3 sm:grid-cols-[36px_minmax(0,1fr)_auto_auto] sm:items-center sm:gap-4 sm:p-4" key={service._id}><span className="hidden size-9 place-items-center rounded-xl bg-[#edf3e8] text-[#628163] sm:grid"><BriefcaseBusiness size={18} /></span><div className="grid min-w-0 gap-1"><strong className="break-words text-sm text-[#3d4c42]">{service.title}</strong><span className="break-words text-xs text-[#929c94]">{service.category?.name} · {service.location}</span></div><span className="font-display text-sm font-bold text-[#365941]">{formatMoney(service.price)}</span><div className="grid grid-cols-2 gap-2 sm:flex"><button className={`${buttonOutline} min-h-11 w-full px-2 text-xs sm:w-auto`} onClick={() => { setEditingService(service); setShowForm(true); }}><Pencil size={13} /> Edit</button><button className={`${buttonQuiet} min-h-11 w-full px-2 text-xs sm:w-auto`} disabled={busyId === service._id} onClick={() => removeService(service._id)}>Remove</button></div></article>)}</div>
                    ) : <div className="grid min-h-[230px] justify-items-center content-center rounded-2xl border border-dashed border-[#dce2d8] bg-white/50 p-8 text-center"><span className="mb-3 grid size-12 place-items-center rounded-2xl bg-[#e9f0e2] text-[#4e745b]"><BriefcaseBusiness size={23} /></span><h2 className="mb-2 font-display text-[17px] font-bold text-[#2a3d32]">{verified ? "Your first service starts here." : "Services will be next."}</h2><p className="mb-4 max-w-md text-xs leading-relaxed text-[#859087]">{verified ? "Add a service and introduce your work to customers nearby." : "Once your documents are approved, you can publish services here."}</p>{verified && <button className={buttonPrimary} onClick={() => setShowForm(true)}><Plus size={16} /> Add your first service</button>}</div>}
                </section>
            )}
        </main>
    );
}
