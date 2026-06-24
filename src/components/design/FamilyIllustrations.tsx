/** Playful blob characters — Family illustration vocabulary */
export function FamilyIllustrations() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <svg className="absolute left-[4%] top-[18%] w-[72px] h-[80px] fm-float" viewBox="0 0 72 80">
        <ellipse cx="36" cy="38" rx="28" ry="30" fill="#ff3e00" />
        <circle cx="26" cy="34" r="4" fill="#282624" />
        <circle cx="46" cy="34" r="4" fill="#282624" />
        <path d="M28 48 Q36 56 44 48" stroke="#282624" strokeWidth="2" fill="none" strokeLinecap="round" />
        <line x1="20" y1="58" x2="12" y2="72" stroke="#282624" strokeWidth="2" strokeLinecap="round" />
        <line x1="52" y1="58" x2="60" y2="72" stroke="#282624" strokeWidth="2" strokeLinecap="round" />
      </svg>

      <svg className="absolute right-[8%] top-[12%] w-[64px] h-[72px] fm-float-delay" viewBox="0 0 64 72">
        <ellipse cx="32" cy="34" rx="26" ry="28" fill="#0090ff" />
        <circle cx="24" cy="30" r="3.5" fill="#282624" />
        <circle cx="40" cy="30" r="3.5" fill="#282624" />
        <path d="M24 42 Q32 50 40 42" stroke="#282624" strokeWidth="2" fill="none" strokeLinecap="round" />
        <line x1="18" y1="52" x2="8" y2="68" stroke="#0086fc" strokeWidth="2" strokeLinecap="round" />
        <line x1="46" y1="52" x2="56" y2="68" stroke="#0086fc" strokeWidth="2" strokeLinecap="round" />
      </svg>

      <svg className="absolute left-[12%] bottom-[22%] w-[56px] h-[64px] fm-float" viewBox="0 0 56 64">
        <ellipse cx="28" cy="30" rx="22" ry="24" fill="#00ca48" />
        <circle cx="21" cy="27" r="3" fill="#282624" />
        <circle cx="35" cy="27" r="3" fill="#282624" />
        <path d="M22 38 Q28 44 34 38" stroke="#282624" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      </svg>

      <svg className="absolute right-[14%] bottom-[28%] w-[48px] h-[56px] fm-float-delay" viewBox="0 0 48 56">
        <ellipse cx="24" cy="26" rx="20" ry="22" fill="#ffbb26" />
        <circle cx="18" cy="23" r="2.5" fill="#282624" />
        <circle cx="30" cy="23" r="2.5" fill="#282624" />
        <path d="M18 34 Q24 38 30 34" stroke="#d48f00" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      </svg>

      <svg className="absolute left-[42%] top-[8%] w-[40px] h-[40px] opacity-90" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="16" fill="#ffbb26" stroke="#d48f00" strokeWidth="2" />
        <text x="20" y="25" textAnchor="middle" fontSize="14" fill="#282624">★</text>
      </svg>

      <svg className="absolute right-[32%] bottom-[12%] w-[36px] h-[36px]" viewBox="0 0 36 36">
        <circle cx="18" cy="18" r="14" fill="#64c6ff" />
        <circle cx="14" cy="16" r="2" fill="#282624" />
        <circle cx="22" cy="16" r="2" fill="#282624" />
      </svg>
    </div>
  );
}
