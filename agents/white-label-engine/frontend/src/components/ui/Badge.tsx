import { HTMLAttributes } from 'react';
import { clsx } from 'clsx';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'success' | 'warning' | 'error' | 'info';
}

export function Badge({ children, className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium',
        {
          'bg-surface text-text': variant === 'default',
          'bg-success text-white': variant === 'success',
          'bg-warning text-white': variant === 'warning',
          'bg-error text-white': variant === 'error',
          'bg-info text-white': variant === 'info',
        },
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
