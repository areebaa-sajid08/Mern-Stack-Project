import { CalendarDays, MapPin } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { apiRequest, formatMoney } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";
import Modal from "./Modal.jsx";
import { buttonPrimary, eyebrow, fieldLabel, formError, inputClass, inputWrap } from "../lib/ui.js";

function getDefaultSchedule() {
    const date = new Date(Date.now() + 2 * 60 * 60 * 1000);
    date.setMinutes(Math.ceil(date.getMinutes() / 30) * 30, 0, 0);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export default function BookingDialog({ service, onClose }) {
    const { user, token } = useAuth();
    const navigate = useNavigate();
    const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
        defaultValues: { scheduledAt: getDefaultSchedule(), address: user?.address || "", notes: "" }
    });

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
            await apiRequest("/bookings", {
                method: "POST",
                token,
                body: JSON.stringify({
                    serviceId: service._id,
                    scheduledAt: new Date(values.scheduledAt).toISOString(),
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
        <Modal title="Book a service" eyebrow="Make it happen" onClose={onClose} size="modal-wide">
            <div className="mb-5 flex min-w-0 items-center gap-3 rounded-lg border border-[#edf0e9] bg-[#fafbf8] p-3">
                <span className="grid size-9 flex-none place-items-center rounded-lg bg-[#eaf2e4] text-[#53785a]"><CalendarDays size={20} /></span>
                <div className="grid min-w-0 flex-1 gap-1"><strong className="break-words text-xs text-[#3d5043]">{service.title}</strong><span className="break-words text-xs text-[#929d94]">{service.provider?.name} · {service.location}</span></div>
                <strong className="flex-none whitespace-nowrap font-display text-sm text-[#31543c]">{formatMoney(service.price)}</strong>
            </div>
            <form className="grid gap-4" onSubmit={handleSubmit(submit)} noValidate>
                <label className={fieldLabel}>When do you need it?
                    <span className={inputWrap}><CalendarDays size={17} /><input className="w-full border-0 bg-transparent text-xs text-[#283a30] outline-none" type="datetime-local" {...register("scheduledAt", { required: "Choose a date and time.", validate: value => new Date(value) > new Date() || "Choose a future date and time." })} min={getDefaultSchedule()} /></span>
                </label>
                {errors.scheduledAt && <p className={formError}>{errors.scheduledAt.message}</p>}
                <label className={fieldLabel}>Service address
                    <span className={inputWrap}><MapPin size={17} className="flex-none" /><input className="min-w-0 w-full border-0 bg-transparent text-xs text-[#283a30] outline-none placeholder:text-[#a5aea7]" autoComplete="street-address" {...register("address", { required: "Enter a service address.", maxLength: { value: 500, message: "Address must be 500 characters or fewer." } })} placeholder="Street, area, city" maxLength={500} /></span>
                </label>
                {errors.address && <p className={formError}>{errors.address.message}</p>}
                <label className={fieldLabel}>Anything the professional should know? <span className="font-normal text-[#a2aaa3]">Optional</span>
                    <textarea className={`${inputClass} min-h-24 resize-y leading-relaxed`} {...register("notes", { maxLength: { value: 2000, message: "Notes must be 2,000 characters or fewer." } })} placeholder="Add a few details about the job" maxLength={2000} rows={3} />
                </label>
                {errors.notes && <p className={formError}>{errors.notes.message}</p>}
                {errors.root?.server && <p className={formError}>{errors.root.server.message}</p>}
                <button className={`${buttonPrimary} w-full`} disabled={isSubmitting}>
                    {isSubmitting ? "Sending request…" : "Request this service"}
                </button>
                <p className={`${eyebrow} justify-center text-center text-xs font-normal normal-case tracking-normal text-[#9aa39b]`}>Your request is pending until your professional responds. Pay from your bookings when you’re ready.</p>
            </form>
        </Modal>
    );
}
