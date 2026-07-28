import { Slot } from '@radix-ui/react-slot';
import type { ComponentProps } from 'react';

import { cn } from '@/shared/lib/class-name.util';

/**
 * `asChild` exists because a card is often a landmark — an `article` per character, a `section` per
 * segment. oxlint's `prefer-tag-over-role` rejects `role="region"` on a `div`, and it is right to:
 * the caller should hand over the real element and let the card style it.
 */
function Card({
  className,
  asChild = false,
  ...props
}: ComponentProps<'div'> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'div';

  return (
    <Component
      data-slot="card"
      className={cn(
        // `min-w-0` is load-bearing, not cosmetic: a card is usually a grid or flex item, and both
        // default to `min-width: auto`, which lets a wide table push the card — and the page body —
        // past the viewport instead of scrolling inside its own container.
        'bg-card text-card-foreground flex min-w-0 flex-col gap-4 rounded-xl border py-4 shadow-sm',
        className,
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-header"
      className={cn('flex flex-col gap-1 px-4 [.border-b]:pb-4', className)}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div data-slot="card-title" className={cn('text-base/6 font-semibold', className)} {...props} />
  );
}

function CardDescription({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-description"
      className={cn('text-muted-foreground', className)}
      {...props}
    />
  );
}

function CardAction({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="card-action" className={cn('ml-auto self-start', className)} {...props} />;
}

function CardContent({ className, ...props }: ComponentProps<'div'>) {
  // Also a flex item of `Card` — same `min-width: auto` trap as the card itself.
  return <div data-slot="card-content" className={cn('min-w-0 px-4', className)} {...props} />;
}

function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-footer"
      className={cn('flex items-center px-4 [.border-t]:pt-4', className)}
      {...props}
    />
  );
}

export { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle };
