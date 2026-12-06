import { useEffect } from "react";
import { loadGsap } from "../lib/gsap.js";

const revealStarts = {
    left: { x: -28, y: 0, rotation: 0 },
    right: { x: 28, y: 0, rotation: 0 },
    scale: { x: 0, y: 18, scale: 0.94, rotation: 0 },
    tilt: { x: 0, y: 26, rotation: 2 },
    up: { x: 0, y: 24, rotation: 0 }
};

export default function useScrollReveal(rootRef, dependencyKey = "") {
    useEffect(() => {
        const root = rootRef.current;
        if (!root) return undefined;

        let cancelled = false;
        let media;
        loadGsap({ scrollTrigger: true }).then(gsap => {
            if (cancelled) return;
            media = gsap.matchMedia();
            media.add("(prefers-reduced-motion: no-preference)", () => {
                const context = gsap.context(() => {
                    gsap.utils.toArray("[data-reveal]", root).forEach((element, index) => {
                        const start = revealStarts[element.dataset.reveal] || revealStarts.up;
                        gsap.fromTo(element, {
                            autoAlpha: 0,
                            ...start
                        }, {
                            autoAlpha: 1,
                            x: 0,
                            y: 0,
                            scale: 1,
                            rotation: 0,
                            duration: 0.65,
                            delay: Math.min(index * 0.045, 0.27),
                            ease: "power3.out",
                            clearProps: "transform,opacity,visibility",
                            scrollTrigger: {
                                trigger: element,
                                start: "top 88%",
                                once: true
                            }
                        });
                    });
                }, root);
                return () => context.revert();
            });
        }).catch(error => console.error("Could not load scroll animations:", error));

        return () => {
            cancelled = true;
            media?.revert();
        };
    }, [dependencyKey, rootRef]);
}
