import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { loadGsap } from "../lib/gsap.js";

export default function Modal({ title, eyebrow, onClose, children, size = "" }) {
    const overlayRef = useRef(null);
    const dialogRef = useRef(null);

    useEffect(() => {
        function handleKeyDown(event) {
            if (event.key === "Escape") onClose();
        }
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [onClose]);

    useEffect(() => {
        let cancelled = false;
        let media;
        loadGsap().then(gsap => {
            if (cancelled) return;
            media = gsap.matchMedia();
            media.add("(prefers-reduced-motion: no-preference)", () => {
                const timeline = gsap.timeline();
                timeline.fromTo(overlayRef.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.18, ease: "power1.out" });
                timeline.fromTo(dialogRef.current, {
                    autoAlpha: 0,
                    y: 16,
                    scale: 0.98
                }, {
                    autoAlpha: 1,
                    y: 0,
                    scale: 1,
                    duration: 0.28,
                    ease: "power3.out"
                }, 0);
            });
        }).catch(error => console.error("Could not load modal animations:", error));
        return () => {
            cancelled = true;
            media?.revert();
        };
    }, []);

    return (
        <div
            ref={overlayRef}
            className="fixed inset-0 z-50 grid items-end overflow-y-auto overscroll-contain bg-[#09120f]/60 p-2 pb-[max(.5rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center sm:p-4"
            onMouseDown={event => event.target === event.currentTarget && onClose()}
        >
            <section
                ref={dialogRef}
                className={`relative max-h-[calc(100dvh-1rem)] w-full ${
                    size === "modal-wide" ? "max-w-[560px]" : "max-w-[460px]"
                } overflow-y-auto overscroll-contain rounded-t-2xl border border-line bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-elevated)] sm:mx-auto sm:max-h-[calc(100dvh-2rem)] sm:rounded-2xl sm:p-7`}
                role="dialog"
                aria-modal="true"
                aria-label={title}
            >
                <button
                    type="button"
                    className="absolute end-4 top-4 grid size-10 place-items-center rounded-xl border border-line bg-[var(--bg-muted)] text-ink-secondary transition hover:border-line-strong hover:text-ink"
                    onClick={onClose}
                    aria-label="Close dialog"
                >
                    <X size={18} />
                </button>
                {eyebrow && (
                    <span className="inline-block text-[11px] font-bold uppercase tracking-[0.16em] text-brand">
                        {eyebrow}
                    </span>
                )}
                <h2 className="mb-5 mt-1.5 pe-12 font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
                    {title}
                </h2>
                {children}
            </section>
        </div>
    );
}
