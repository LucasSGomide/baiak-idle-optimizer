import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ComponentProps } from 'react';

import { cn } from '@/shared/lib/class-name.util';

/**
 * A panel that slides in over the page from the left edge, for controls that have outgrown the row
 * above the content they filter.
 *
 * Built on Radix's `Dialog` for the same reason `alert-dialog.tsx` is: the focus trap, Escape, the
 * outside click and returning focus to the trigger all come from the primitive, and hand-written
 * handlers get three of the four right.
 *
 * **It overlays rather than docking.** `root-layout.component.tsx` caps every route at `max-w-5xl`,
 * and a docked 16rem sidebar would leave ~700px — not enough for the three-column grid it filters.
 *
 * The tokens are `alert-dialog.tsx`'s: a floating layer over a scrim.
 */

const Sheet = DialogPrimitive.Root;
const SheetTrigger = DialogPrimitive.Trigger;
const SheetClose = DialogPrimitive.Close;

function SheetContent({
  className,
  children,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        data-slot="sheet-overlay"
        className="bg-background/80 fixed inset-0 z-50"
      />
      <DialogPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          'bg-popover text-popover-foreground fixed inset-y-0 left-0 z-50 w-full max-w-sm',
          'flex flex-col gap-4 overflow-y-auto border-r p-4 shadow-md',
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          aria-label="Close"
          className="ring-offset-background absolute top-4 right-4 rounded-sm opacity-70 hover:opacity-100"
        >
          <X className="size-4" aria-hidden="true" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

function SheetTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="sheet-title"
      // A step above the group legends inside it, so the panel has a clear top of hierarchy.
      className={cn('text-xl font-semibold', className)}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="sheet-description"
      className={cn('text-muted-foreground text-sm', className)}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn('mt-auto flex items-center justify-end gap-2', className)}
      {...props}
    />
  );
}

export { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetTitle, SheetTrigger };
