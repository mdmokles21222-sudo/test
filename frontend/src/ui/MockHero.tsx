/** Original illustration for the Mock Test start screen: an exam paper, a pencil, a clock and the four skills. */
export function MockHero() {
  return (
    <svg className="mock-hero" viewBox="0 0 320 190" role="img" aria-label="A mock test paper with a pencil, a clock and the four IELTS skills">
      <defs>
        <linearGradient id="mhBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--primary-2)" stopOpacity=".18" /><stop offset="1" stopColor="var(--accent, #f59e0b)" stopOpacity=".22" /></linearGradient>
      </defs>
      <rect x="2" y="2" width="316" height="186" rx="22" fill="url(#mhBg)" />
      <circle cx="268" cy="36" r="30" fill="var(--primary-2)" opacity=".12" />
      <circle cx="46" cy="160" r="36" fill="#f59e0b" opacity=".12" />
      {/* paper */}
      <g transform="rotate(-4 120 95)">
        <rect x="64" y="22" width="132" height="152" rx="12" fill="#fff" stroke="var(--primary-2)" strokeWidth="2.5" />
        <rect x="64" y="22" width="132" height="30" rx="12" fill="var(--primary-2)" />
        <rect x="64" y="40" width="132" height="12" fill="var(--primary-2)" />
        <text x="130" y="43" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff" fontFamily="inherit">MOCK TEST</text>
        {[68, 90, 112, 134].map((y, i) => (
          <g key={y}>
            <circle cx="84" cy={y} r="7" fill={['#2563eb', '#0891b2', '#f59e0b', '#7c3aed'][i]} />
            <path d={`M80.5 ${y} l2.6 2.8 l5 -5.6`} fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="98" y={y - 4} width={[78, 64, 72, 58][i]} height="8" rx="4" fill="#c9d3e6" />
          </g>
        ))}
        <rect x="78" y="150" width="104" height="14" rx="7" fill="#f59e0b" opacity=".9" />
      </g>
      {/* pencil */}
      <g transform="rotate(38 232 120)">
        <rect x="222" y="58" width="18" height="86" rx="3" fill="#ffc23d" />
        <rect x="222" y="58" width="18" height="12" rx="3" fill="#ff7a8a" />
        <rect x="222" y="70" width="18" height="6" fill="#c9d3e6" />
        <path d="M222 144 l9 22 l9 -22 z" fill="#f3d9b1" /><path d="M227.5 157 l3.5 9 l3.5 -9 z" fill="#2b3550" />
      </g>
      {/* clock */}
      <g transform="translate(258 124)">
        <circle r="24" fill="#fff" stroke="#f59e0b" strokeWidth="4" />
        <path d="M0 -14 V0 L10 6" fill="none" stroke="#2b3550" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle r="2.6" fill="#2b3550" />
      </g>
    </svg>
  )
}
