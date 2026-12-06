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
                    y: 20,
                    scale: 0.97
                }, {
                    autoAlpha: 1,
                    y: 0,
                    scale: 1,
                    duration: 0.32,
                    ease: "back.out(1.6)"
                }, 0);
            });
        }).catch(error => console.error("Could not load modal animations:", error));
        return () => {
            cancelled = true;
            media?.revert();
        };
    }, []);

    return (
        <div ref={overlayRef} className="fixed inset-0 z-50 grid items-end overflow-y-auto overscroll-contain bg-[#112119]/50 p-2 pb-[max(.5rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={event => event.target === event.currentTarget && onClose()}>
            <section ref={dialogRef} className={`relative max-h-[calc(100dvh-1rem)] w-full ${size === "modal-wide" ? "max-w-[540px]" : "max-w-[460px]"} overflow-y-auto overscroll-contain rounded-t-2xl border border-white/70 bg-white p-5 shadow-[0_25px_70px_rgba(12,27,18,.24)] sm:mx-auto sm:max-h-[calc(100dvh-2rem)] sm:rounded-2xl sm:p-7`} role="dialog" aria-modal="true" aria-label={title}>
                <button className="absolute right-3 top-3 grid size-11 place-items-center rounded-full border border-[#e6e9e2] text-[#42534a] hover:bg-[#f4f8f2]" onClick={onClose} aria-label="Close dialog"><X size={19} /></button>
                {eyebrow && <span className="text-xs font-bold uppercase tracking-[1.65px] text-brand">{eyebrow}</span>}
                <h2 className="mb-5 mt-2 pr-12 font-display text-xl font-bold tracking-tight text-[#263a2e] sm:text-2xl">{title}</h2>
                {children}
            </section>
        </div>
    );
}
