export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true" className="logo-mark">
      <defs>
        <linearGradient id="tempo-logo-grad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--accent-deep)" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="11" fill="url(#tempo-logo-grad)" />
      <path d="M10 18.6L15.4 24L26 12.4" stroke="white" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="26.5" cy="26" r="2.4" fill="white" fillOpacity=".55" />
    </svg>
  );
}

export function Logo() {
  return (
    <div className="logo">
      <LogoMark />
      <div className="logo-text">
        <span className="logo-name">tempo</span>
        <span className="logo-tag">Make time feel lighter</span>
      </div>
    </div>
  );
}
