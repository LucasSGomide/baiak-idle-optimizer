import type { ComponentProps } from 'react';

import { cn } from '@/shared/lib/class-name.util';

/**
 * The one text input. Built because four bare `<input>` elements had diverged into three heights,
 * and a filter row where the search box is shorter than the dropdown beside it reads as a
 * rendering bug rather than as a design.
 *
 * `h-9` and the border tokens are `select.tsx`'s and `multi-select.tsx`'s, so every control that
 * sits in a filter row is exactly as tall as its neighbours.
 */
export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'border-input bg-background text-foreground ring-offset-background flex h-9 w-full',
        'rounded-md border px-3 py-1 text-sm',
        'placeholder:text-muted-foreground focus:ring-ring focus:ring-2 focus:ring-offset-2',
        'focus:outline-none disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
