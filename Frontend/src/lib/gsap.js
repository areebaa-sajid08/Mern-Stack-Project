let gsapPromise;
let scrollTriggerPromise;

export async function loadGsap({ scrollTrigger = false } = {}) {
    if (!gsapPromise) {
        gsapPromise = import("gsap").then(module => module.gsap || module.default);
    }
    const gsap = await gsapPromise;

    if (scrollTrigger) {
        if (!scrollTriggerPromise) {
            scrollTriggerPromise = import("gsap/ScrollTrigger").then(module => module.ScrollTrigger);
        }
        gsap.registerPlugin(await scrollTriggerPromise);
    }

    return gsap;
}
