export function Logo({ size = 40 }: { size?: number }) {
  return (
    <span
      className="inline-grid shrink-0 place-items-center rounded-xl bg-brand shadow-brand ring-1 ring-inset ring-white/20"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={size * 0.55}
        height={size * 0.55}
        viewBox="0 0 24 24"
        fill="none"
        stroke="white"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="6" cy="7" r="2.6" />
        <circle cx="18" cy="7" r="2.6" />
        <circle cx="6" cy="17" r="2.6" />
        <circle cx="18" cy="17" r="2.6" />
        <path d="M6 9.6v4.8M18 9.6v4.8M8.2 8.4l7.6 7.2" />
      </svg>
    </span>
  );
}
