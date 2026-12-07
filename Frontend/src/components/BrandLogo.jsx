export default function BrandLogo({ inverted = false, size = "md" }) {
    const boxSize = size === "sm" ? "size-7" : size === "lg" ? "size-10" : "size-8";
    const textSize = size === "sm" ? "text-base" : size === "lg" ? "text-2xl" : "text-[20px]";

    return (
        <span className="inline-flex items-center gap-2.5">
            <span
                className={`grid ${boxSize} flex-none place-items-center rounded-[10px_10px_10px_3px] ${
                    inverted ? "bg-white/15 text-white ring-1 ring-white/20" : "bg-brand text-white shadow-sm"
                }`}
            >
                <svg viewBox="0 0 24 24" className="size-4.5" fill="none" aria-hidden="true">
                    <path
                        d="M7 13.2C7 10.6 9.3 8.8 12.2 8.8C14.7 8.8 16.5 9.9 16.8 11.4M17 10.8C17 13.4 14.7 15.2 11.8 15.2C9.3 15.2 7.5 14.1 7.2 12.6"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                    />
                    <circle cx="17.5" cy="6.5" r="2" fill="#e07b3f" />
                </svg>
            </span>
            <span className={`font-display ${textSize} font-extrabold tracking-[-0.04em] ${inverted ? "text-white" : "text-ink"}`}>
                Sahulat<span className="text-accent">.</span>
            </span>
        </span>
    );
}
