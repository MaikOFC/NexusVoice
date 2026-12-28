export function Logo({ size = 40 }: { size?: number }) {
  return (
    <img
      src="/nexus-logo.png"
      alt=""
      aria-hidden="true"
      className="shrink-0 rounded-xl object-cover"
      style={{ width: size, height: size }}
    />
  );
}
