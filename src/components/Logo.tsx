export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="2" y="21" width="8" height="9" rx="3" fill="#86B2C9" />
      <rect x="12" y="13" width="8" height="17" rx="3" fill="#4E94BA" />
      <rect x="22" y="3" width="8" height="27" rx="3" fill="#165978" />
    </svg>
  )
}
