import React from 'react';

interface MesaBistroIconProps {
  occupied?: boolean;
  className?: string;
}

/**
 * Ícone personalizado de mesa de atendimento:
 * Duas cadeiras lado a lado (esquerda e direita), mesa central e garrafa de vinho ao centro.
 */
export function MesaBistroIcon({ occupied = false, className = 'w-14 h-12' }: MesaBistroIconProps) {
  const chairFill = occupied ? 'fill-amber-700 dark:fill-amber-400' : 'fill-slate-700 dark:fill-slate-300';
  const chairStroke = occupied ? 'stroke-amber-800 dark:stroke-amber-300' : 'stroke-slate-700 dark:stroke-slate-300';
  const tableTop = occupied ? 'fill-amber-900 dark:fill-amber-200' : 'fill-[#12427a] dark:fill-sky-300';
  const tableStem = occupied ? 'stroke-amber-800 dark:stroke-amber-300' : 'stroke-[#12427a] dark:stroke-sky-400';
  const bottleBody = occupied ? 'fill-rose-800 dark:fill-rose-500' : 'fill-emerald-800 dark:fill-emerald-400';
  const bottleCapsule = occupied ? 'fill-amber-500 dark:fill-amber-300' : 'fill-amber-400 dark:fill-amber-300';

  return (
    <svg
      viewBox="0 0 72 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Sombra subtil de piso */}
      <ellipse
        cx="36"
        cy="51"
        rx="28"
        ry="2.6"
        className={occupied ? 'fill-amber-900/12 dark:fill-amber-400/10' : 'fill-slate-900/10 dark:fill-white/10'}
      />

      {/* Garrafa de vinho centrada sobre a mesa */}
      <rect x="34.2" y="5.5" width="3.6" height="4.2" rx="1" className={bottleCapsule} />
      <path
        d="M34.2 9.5H37.8V14.5C39.6 15.7 40.3 17.1 40.3 19.2V31H31.7V19.2C31.7 17.1 32.4 15.7 34.2 14.5V9.5Z"
        className={bottleBody}
      />
      {/* Rótulo da garrafa */}
      <rect x="32.7" y="20.2" width="6.6" height="5.4" rx="0.8" fill="#FFFBEB" />
      <rect
        x="33.5"
        y="22"
        width="5"
        height="1.4"
        rx="0.5"
        className={occupied ? 'fill-rose-700' : 'fill-emerald-700'}
      />

      {/* Cadeira esquerda */}
      <path
        d="M8.5 18.5C8.5 17.1 9.6 16 11 16H11.8C13.2 16 14.3 17.1 14.3 18.5V33.5H10.5L8.5 18.5Z"
        className={chairFill}
      />
      <rect x="10.2" y="33.5" width="11.8" height="3.2" rx="1.5" className={chairFill} />
      <path
        d="M11.6 36.7L9.8 49M20.2 36.7L21.4 49"
        strokeWidth="2.4"
        strokeLinecap="round"
        className={chairStroke}
      />

      {/* Cadeira direita */}
      <path
        d="M63.5 18.5C63.5 17.1 62.4 16 61 16H60.2C58.8 16 57.7 17.1 57.7 18.5V33.5H61.5L63.5 18.5Z"
        className={chairFill}
      />
      <rect x="50" y="33.5" width="11.8" height="3.2" rx="1.5" className={chairFill} />
      <path
        d="M60.4 36.7L62.2 49M51.8 36.7L50.6 49"
        strokeWidth="2.4"
        strokeLinecap="round"
        className={chairStroke}
      />

      {/* Mesa central (tampo + pedestal + base) */}
      <rect x="19" y="30.5" width="34" height="4.2" rx="2" className={tableTop} />
      <path
        d="M36 34.7V48.5M28.5 48.8H43.5"
        strokeWidth="3"
        strokeLinecap="round"
        className={tableStem}
      />
    </svg>
  );
}
