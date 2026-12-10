interface SivaLogoProps {
  variant?: 'light' | 'dark';
  label?: string;
}

export function SivaLogo({ variant = 'dark', label = 'SiVA' }: SivaLogoProps) {
  const isLight = variant === 'light';
  return (
    <div className="inline-flex items-center gap-2.5 shrink-0">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="32"
          height="32"
          rx="8"
          fill={isLight ? '#0984e3' : '#0b1324'}
        />
        <path
          d="M9 11.5C9 10.1193 10.1193 9 11.5 9H21.5C22.3284 9 23 9.67157 23 10.5C23 11.3284 22.3284 12 21.5 12H12.5V14.5H19.5C21.433 14.5 23 16.067 23 18V19.5C23 21.433 21.433 23 19.5 23H10.5C9.67157 23 9 22.3284 9 21.5C9 20.6716 9.67157 20 10.5 20H19.5V17.5H12.5C10.567 17.5 9 15.933 9 14V11.5Z"
          fill="#FFFFFF"
        />
      </svg>
      <span
        className={`font-display text-lg font-bold tracking-tight whitespace-nowrap ${
          isLight ? 'text-white' : 'text-slate-900'
        }`}
      >
        {label}
      </span>
    </div>
  );
}
