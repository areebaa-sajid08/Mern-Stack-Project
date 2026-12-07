export const buttonPrimary =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-4.5 text-sm font-semibold text-white shadow-sm transition duration-150 hover:bg-brand-hover active:translate-y-px focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-55";

export const buttonOutline =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line-strong bg-[var(--bg-surface)] px-4 text-sm font-semibold text-ink transition duration-150 hover:border-brand/50 hover:bg-brand-soft/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-55";

export const buttonQuiet =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-[var(--bg-subtle)] px-3.5 text-xs font-semibold text-ink-secondary transition duration-150 hover:bg-[var(--bg-muted)] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-55";

export const buttonDanger =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#e7c5be] bg-[#fdf2ef] px-3.5 text-xs font-semibold text-[#9f3122] transition duration-150 hover:bg-[#fae4df] dark:border-[#5b2a24] dark:bg-[#2d1715] dark:text-[#f09b8d] dark:hover:bg-[#3c1f1c] disabled:cursor-not-allowed disabled:opacity-55";

export const fieldLabel = "grid gap-1.5 text-xs font-semibold text-ink-secondary";

export const inputClass =
    "min-h-11 w-full rounded-xl border border-line-strong bg-[var(--bg-surface)] px-3.5 text-sm font-normal text-ink outline-none transition placeholder:text-ink-muted/70 focus:border-brand focus:ring-3 focus:ring-brand/15";

export const inputWrap =
    "flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-line-strong bg-[var(--bg-surface)] px-3.5 text-ink-muted transition focus-within:border-brand focus-within:ring-3 focus-within:ring-brand/15";

export const formError = "m-0 text-xs font-medium leading-relaxed text-[#b93829] dark:text-[#f38b7d]";

export const eyebrow =
    "inline-flex max-w-full flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-brand";

export const statusBadgeStyles = {
    pending: "border-[#efd595] bg-[#fef7e2] text-[#8a5508] dark:border-[#5e4618] dark:bg-[#2c220e] dark:text-[#f6c465]",
    confirmed: "border-[#b9dfd6] bg-[#e6f4f1] text-[#0b5347] dark:border-[#1e5147] dark:bg-[#112e28] dark:text-[#6ee7c8]",
    on_the_way: "border-[#c4d8f7] bg-[#edf4ff] text-[#1d4ed8] dark:border-[#243b66] dark:bg-[#13203b] dark:text-[#93c5fd]",
    in_progress: "border-[#c8cdf7] bg-[#eef0ff] text-[#3730a3] dark:border-[#31366b] dark:bg-[#181b3b] dark:text-[#a5b4fc]",
    completed: "border-[#b7e2c7] bg-[#e9f9ef] text-[#156936] dark:border-[#1f4d31] dark:bg-[#112a1b] dark:text-[#6ee79d]",
    cancelled: "border-[#f0c6c0] bg-[#fdf0ee] text-[#9e2c1f] dark:border-[#5d2621] dark:bg-[#2d1412] dark:text-[#fca5a5]",
    rejected: "border-[#f0c6c0] bg-[#fdf0ee] text-[#9e2c1f] dark:border-[#5d2621] dark:bg-[#2d1412] dark:text-[#fca5a5]"
};

export const statusLabels = {
    pending: "Requested",
    confirmed: "Accepted",
    on_the_way: "On the way",
    in_progress: "In progress",
    completed: "Completed",
    cancelled: "Cancelled",
    rejected: "Declined"
};
