import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { cn } from '@/shared/lib/class-name.util';
import { Button } from '@/shared/ui/button';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog';

interface CaptureRowActionsProps {
  /** How the capture is named back to the operator in the confirmation. */
  label: string;
  isConfirming: boolean;
  isDeleting: boolean;
  /** Set when the last delete failed. The row stays exactly where it was. */
  error: string | null;
  onRename: () => void;
  onAsk: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Keeps a click inside the menu from reaching the row, which would open the capture. */
function stopRowNavigation(event: { stopPropagation: () => void }): void {
  event.stopPropagation();
}

/**
 * Rename and Delete, behind a `⋯` trigger.
 *
 * They were two always-visible buttons, which made the least-used column the widest on the screen.
 * The menu is Radix's `DropdownMenu` — the same primitive `multi-select.tsx` is built on — so
 * roving focus, Escape and outside-click come with it.
 *
 * The delete confirmation is a real modal now that `shared/ui` has one: the focus trap and
 * returning focus to this trigger come from the primitive rather than from handlers here.
 *
 * Every mutation reaches this component as a prop. A `*.component.tsx` may not touch the generated
 * client (gotcha #5), so the page owns both mutations and hands down what to call.
 */
export function CaptureRowActions({
  label,
  isConfirming,
  isDeleting,
  error,
  onRename,
  onAsk,
  onConfirm,
  onCancel,
}: CaptureRowActionsProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);

  /**
   * Focus goes back to the `⋯` trigger when the dialog closes.
   *
   * Radix restores focus to whatever held it before the dialog opened, which here is a menu item
   * that unmounted with the menu — so its restore lands on the body. `onCloseAutoFocus` is the
   * primitive's hook for overriding that, but the dialog is controlled by `open` and closing it by
   * clearing that prop unmounts the content before the hook runs. This watches the same transition
   * the prop describes.
   */
  useEffect(() => {
    if (wasConfirming.current && !isConfirming) {
      triggerRef.current?.focus();
    }
    wasConfirming.current = isConfirming;
  }, [isConfirming]);

  return (
    <span className="flex flex-col gap-1">
      <DropdownMenuPrimitive.Root modal={false}>
        <DropdownMenuPrimitive.Trigger asChild>
          <Button
            ref={triggerRef}
            variant="ghost"
            size="sm"
            aria-label={`Actions for ${label}`}
            onClick={stopRowNavigation}
          >
            <MoreHorizontal aria-hidden="true" className="size-4" />
          </Button>
        </DropdownMenuPrimitive.Trigger>

        <DropdownMenuPrimitive.Portal>
          <DropdownMenuPrimitive.Content
            align="end"
            sideOffset={4}
            onClick={stopRowNavigation}
            className={cn(
              'bg-popover text-popover-foreground z-50 min-w-32 rounded-md border p-1 shadow-md',
            )}
          >
            <DropdownMenuPrimitive.Item
              onSelect={onRename}
              className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm outline-none focus:bg-accent focus:text-accent-foreground"
            >
              <Pencil aria-hidden="true" className="size-4" />
              Rename
            </DropdownMenuPrimitive.Item>
            <DropdownMenuPrimitive.Item
              onSelect={onAsk}
              className="text-destructive focus:bg-accent flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm outline-none"
            >
              <Trash2 aria-hidden="true" className="size-4" />
              Delete
            </DropdownMenuPrimitive.Item>
          </DropdownMenuPrimitive.Content>
        </DropdownMenuPrimitive.Portal>
      </DropdownMenuPrimitive.Root>

      <AlertDialog
        open={isConfirming}
        onOpenChange={(open) => {
          if (!open) onCancel();
        }}
      >
        <AlertDialogContent
          onClick={stopRowNavigation}
          // Radix's own restore targets whatever held focus before the dialog opened — a menu item
          // that unmounted with the menu — so left alone it drops focus on the body, undoing the
          // effect above. This declines it; the effect is what says where focus actually goes.
          onCloseAutoFocus={(event) => {
            event.preventDefault();
          }}
        >
          <AlertDialogTitle>Delete {label}</AlertDialogTitle>
          <AlertDialogDescription>
            Delete “{label}” and everything recorded under it? This cannot be undone.
          </AlertDialogDescription>
          {error !== null && (
            <span role="alert" className="text-destructive text-xs">
              {error}
            </span>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel asChild>
              <Button variant="ghost" size="sm">
                Cancel
              </Button>
            </AlertDialogCancel>
            {/*
              A plain button, not `AlertDialog.Action`: that one always closes the dialog, and a
              failed delete would close over its own error. The page closes this by clearing what
              it is confirming, which only happens once the request succeeds.
            */}
            <Button variant="destructive" size="sm" disabled={isDeleting} onClick={onConfirm}>
              {isDeleting ? 'Deleting…' : 'Confirm'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </span>
  );
}
