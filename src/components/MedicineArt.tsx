import type { Medicine } from '../types/pharmacy';

const TONE_MAP: Record<Medicine['accentTone'], { bg: string; primary: string; secondary: string }> = {
  blue: { bg: '#EFF6FF', primary: '#2563EB', secondary: '#93C5FD' },
  emerald: { bg: '#ECFDF5', primary: '#059669', secondary: '#6EE7B7' },
  amber: { bg: '#FFFBEB', primary: '#D97706', secondary: '#FCD34D' },
  slate: { bg: '#F1F5F9', primary: '#475569', secondary: '#CBD5E1' },
  rose: { bg: '#FEF2F2', primary: '#DC2626', secondary: '#FCA5A5' },
};

interface MedicineArtProps {
  form: Medicine['form'];
  accentTone?: Medicine['accentTone'];
  compact?: boolean;
}

export function MedicineArt({ form, accentTone = 'blue', compact = false }: MedicineArtProps) {
  const palette = TONE_MAP[accentTone] ?? TONE_MAP.blue;

  return (
    <div
      className={`flex items-center justify-center rounded-lg overflow-hidden shrink-0 ${
        compact ? 'w-9 h-9' : 'w-full h-28'
      }`}
      style={{ backgroundColor: palette.bg }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 120 80"
        className={compact ? 'w-7 h-7' : 'w-28 h-20'}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {form === 'Tablet' && (
          <g>
            <rect x="20" y="14" width="80" height="52" rx="8" fill="#FFFFFF" stroke={palette.secondary} strokeWidth="2" />
            <circle cx="38" cy="30" r="8" fill={palette.secondary} />
            <circle cx="60" cy="30" r="8" fill={palette.primary} />
            <circle cx="82" cy="30" r="8" fill={palette.secondary} />
            <circle cx="38" cy="50" r="8" fill={palette.primary} opacity="0.8" />
            <circle cx="60" cy="50" r="8" fill={palette.secondary} />
            <circle cx="82" cy="50" r="8" fill={palette.primary} opacity="0.9" />
            <line x1="54" y1="30" x2="66" y2="30" stroke="#FFFFFF" strokeWidth="1.5" />
          </g>
        )}
        {form === 'Capsule' && (
          <g transform="rotate(-18 60 40)">
            <rect x="26" y="26" width="68" height="28" rx="14" fill="#FFFFFF" stroke={palette.secondary} strokeWidth="2" />
            <path d="M40 26H60V54H40C32.268 54 26 47.732 26 40C26 32.268 32.268 26 40 26Z" fill={palette.primary} />
            <rect x="34" y="33" width="16" height="4" rx="2" fill="#FFFFFF" opacity="0.4" />
          </g>
        )}
        {form === 'Syrup' && (
          <g>
            <rect x="50" y="10" width="20" height="10" rx="2" fill={palette.primary} />
            <rect x="44" y="20" width="32" height="6" rx="2" fill={palette.secondary} />
            <rect x="40" y="26" width="40" height="44" rx="8" fill="#FFFFFF" stroke={palette.primary} strokeWidth="2" />
            <rect x="44" y="38" width="32" height="18" rx="3" fill={palette.bg} stroke={palette.secondary} strokeWidth="1.5" />
            <rect x="58" y="42" width="4" height="10" rx="1" fill={palette.primary} />
            <rect x="55" y="45" width="10" height="4" rx="1" fill={palette.primary} />
          </g>
        )}
        {form === 'Injection' && (
          <g transform="rotate(-20 60 40)">
            <rect x="28" y="31" width="52" height="18" rx="3" fill="#FFFFFF" stroke={palette.primary} strokeWidth="2" />
            <rect x="36" y="34" width="28" height="12" rx="1" fill={palette.secondary} />
            <line x1="18" y1="40" x2="28" y2="40" stroke={palette.primary} strokeWidth="3" />
            <line x1="16" y1="30" x2="16" y2="50" stroke={palette.primary} strokeWidth="3" strokeLinecap="round" />
            <line x1="80" y1="40" x2="104" y2="40" stroke={palette.primary} strokeWidth="2" strokeLinecap="round" />
          </g>
        )}
        {form === 'Inhaler' && (
          <g>
            <rect x="46" y="12" width="26" height="32" rx="4" fill={palette.secondary} />
            <path d="M40 28H72V56C72 60.418 68.418 64 64 64H30V50H40V28Z" fill={palette.primary} />
            <rect x="26" y="48" width="12" height="18" rx="2" fill="#FFFFFF" stroke={palette.primary} strokeWidth="2" />
          </g>
        )}
        {form === 'Ointment' && (
          <g>
            <path d="M26 28H82L86 52H26V28Z" fill="#FFFFFF" stroke={palette.primary} strokeWidth="2" />
            <rect x="40" y="33" width="26" height="14" rx="2" fill={palette.secondary} />
            <rect x="86" y="34" width="12" height="12" rx="2" fill={palette.primary} />
            <line x1="22" y1="26" x2="22" y2="54" stroke={palette.primary} strokeWidth="3" strokeLinecap="round" />
          </g>
        )}
        {form === 'Device' && (
          <g>
            <rect x="30" y="18" width="60" height="44" rx="10" fill="#FFFFFF" stroke={palette.primary} strokeWidth="2" />
            <rect x="40" y="28" width="40" height="16" rx="4" fill={palette.bg} stroke={palette.secondary} strokeWidth="1.5" />
            <path d="M44 37H52L55 32L59 41L62 35H75" stroke={palette.primary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="60" cy="53" r="3" fill={palette.primary} />
          </g>
        )}
      </svg>
    </div>
  );
}
