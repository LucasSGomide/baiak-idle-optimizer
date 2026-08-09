import { Check } from 'lucide-react';
import type { ComponentProps } from 'react';

import { cn } from '@/shared/lib/class-name.util';

/**
 * A tick box that looks like the rest of the app rather than like the browser's default.
 *
 * A **native** `<input type="checkbox">` under `appearance-none`, not a Radix primitive: the
 * browser already brings the label association, the space key, the tab order and the form value,
 * and the only thing wrong with it was the paint. The tick is a sibling icon revealed by
 * `peer-checked`, which is what keeps the input itself a real input.
 *
 * The tokens are `input.tsx`'s — same border, same focus ring — so a box and a text field in the
 * same panel read as one family.
 */
export function Checkbox({ className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <span className="relative inline-flex size-4 shrink-0 items-center justify-center">
      <input
        type="checkbox"
        data-slot="checkbox"
        className={cn(
          'peer border-input bg-background ring-offset-background size-4 appearance-none rounded-sm',
          'border checked:border-primary checked:bg-primary',
          'focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-offset-2',
          'focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        {...props}
      />
      <Check
        aria-hidden="true"
        className="text-primary-foreground pointer-events-none absolute size-3 opacity-0 peer-checked:opacity-100"
        strokeWidth={3}
      />
    </span>
  );
}
