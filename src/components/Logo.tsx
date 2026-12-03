export function Logo({ size = 36 }: { size?: number }) {
  const width = Math.round(size * (640 / 287))
  return (
    <img
      className="brand-mark"
      src="/hakbang-logo.png"
      alt="Hakbang"
      width={width}
      height={size}
      decoding="async"
    />
  )
}
