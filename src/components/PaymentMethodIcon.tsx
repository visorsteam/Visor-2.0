import React, { useState } from 'react';
import { Banknote, CreditCard, Smartphone } from 'lucide-react';

export type PaymentMethodKind = 'cash' | 'mpesa' | 'emola' | 'pos';

interface PaymentMethodIconProps {
  method: PaymentMethodKind;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  xs: { box: 'w-5 h-5', icon: 'w-3.5 h-3.5', pos: 'w-5 h-5' },
  sm: { box: 'w-6 h-6', icon: 'w-4 h-4', pos: 'w-6 h-6' },
  md: { box: 'w-7 h-7', icon: 'w-4 h-4', pos: 'w-8 h-8' },
  lg: { box: 'w-9 h-9', icon: 'w-5 h-5', pos: 'w-10 h-10' },
} as const;

export function PaymentMethodIcon({
  method,
  size = 'sm',
  className = '',
}: PaymentMethodIconProps) {
  const [imgError, setImgError] = useState(false);
  const dims = SIZE_MAP[size];

  if (method === 'cash') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800 shrink-0 ${dims.box} ${className}`}
        aria-hidden="true"
      >
        <Banknote className={dims.icon} />
      </span>
    );
  }

  if (method === 'emola') {
    if (imgError) {
      return (
        <span
          className={`inline-flex items-center justify-center rounded-md bg-[#f37021] text-white shrink-0 ${dims.box} ${className}`}
          aria-hidden="true"
        >
          <Smartphone className={dims.icon} />
        </span>
      );
    }
    return (
      <img
        src="/assets/aistudio/image_94d8269c.png"
        alt="e-Mola"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${dims.box} rounded-md object-cover shrink-0 shadow-2xs ${className}`}
      />
    );
  }

  if (method === 'mpesa') {
    if (imgError) {
      return (
        <span
          className={`inline-flex items-center justify-center rounded-md bg-[#e60000] text-white shrink-0 ${dims.box} ${className}`}
          aria-hidden="true"
        >
          <Smartphone className={dims.icon} />
        </span>
      );
    }
    return (
      <img
        src="/assets/aistudio/image_1520efa9.png"
        alt="M-Pesa"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${dims.box} rounded-md object-cover shrink-0 shadow-2xs ${className}`}
      />
    );
  }

  // method === 'pos' (máquina POS sem fundo)
  if (imgError) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md bg-pink-100 text-pink-700 dark:bg-pink-950/60 dark:text-pink-300 shrink-0 ${dims.box} ${className}`}
        aria-hidden="true"
      >
        <CreditCard className={dims.icon} />
      </span>
    );
  }

  return (
    <img
      src="/assets/pos_terminal_icon.png"
      alt="Terminal POS"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${dims.pos} object-contain shrink-0 drop-shadow-xs ${className}`}
    />
  );
}
