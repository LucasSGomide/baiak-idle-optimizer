import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';

import { cn } from '@/shared/lib/class-name.util';

/**
 * A dropdown that holds a set rather than a value — the multi-select `select.tsx` cannot be.
 *
 * Radix's `Select` is single-select by construction, so this is built on `DropdownMenu` and its
 * `CheckboxItem`: checked state, roving focus, escape and outside-click come with the primitive.
 * Rolling the popover by hand would have meant re-implementing all four.
 *
 * The tokens are `select.tsx`'s, deliberately. The trigger is page furniture (`bg-background`) and
 * the list is a floating layer (`bg-popover`) — that pairing is what the old native `<select>` got
 * wrong, rendering its options white-on-white under the dark theme.
 *
 * Controlled only: it takes the selection and hands back the next one, and never holds a copy.
 */

interface MultiSelectOption<T extends string> {
  value: T;
  label: string;
}

interface MultiSelectProps<T extends string> {
  options: MultiSelectOption<T>[];
  value: T[];
  onChange: (value: T[]) => void;
  /** Shown on the trigger while nothing is selected. */
  placeholder: string;
  /** Names the trigger, so a caller's `<label>` and a test can both find it. */
  label: string;
  className?: string;
}

/**
 * One label reads better than "1 selected"; three labels do not fit a filter bar cell at three
 * columns, so past one the trigger counts instead of listing. The threshold is the point where the
 * text stops being scannable, not a measured width.
 */
function summarise<T extends string>(
  options: MultiSelectOption<T>[],
  value: T[],
  placeholder: string,
): string {
  if (value.length === 0) return placeholder;

  if (value.length === 1) {
    const only = options.find((option) => option.value === value[0]);

    return only?.label ?? placeholder;
  }

  return `${value.length} selected`;
}

export function MultiSelect<T extends string>({
  options,
  value,
  onChange,
  placeholder,
  label,
  className,
}: MultiSelectProps<T>) {
  const toggle = (option: T) => {
    onChange(
      value.includes(option) ? value.filter((entry) => entry !== option) : [...value, option],
    );
  };

  // Not modal. Radix's default marks everything behind the open list `aria-hidden` and inert, which
  // for a filter would hide the very thing being filtered — the result updates on each tick and the
  // user has to be able to see it happen.
  return (
    <DropdownMenuPrimitive.Root modal={false}>
      <DropdownMenuPrimitive.Trigger
        data-slot="multi-select-trigger"
        aria-label={label}
        className={cn(
          'border-input bg-background text-foreground ring-offset-background flex h-9 items-center',
          'justify-between gap-2 rounded-md border px-3 py-1 text-sm',
          'focus:ring-ring focus:outline-none focus:ring-2 focus:ring-offset-2',
          className,
        )}
      >
        <span className={value.length === 0 ? 'text-muted-foreground' : undefined}>
          {summarise(options, value, placeholder)}
        </span>
        <span aria-hidden="true" className="text-muted-foreground text-xs">
          ▾
        </span>
      </DropdownMenuPrimitive.Trigger>

      <DropdownMenuPrimitive.Portal>
        <DropdownMenuPrimitive.Content
          data-slot="multi-select-content"
          sideOffset={4}
          className={cn(
            'bg-popover text-popover-foreground z-50 max-h-96 min-w-32 overflow-hidden rounded-md',
            'border p-1 shadow-md',
          )}
        >
          {options.map((option) => (
            <DropdownMenuPrimitive.CheckboxItem
              key={option.value}
              checked={value.includes(option.value)}
              // Radix closes the menu on select by default. A multi-select that shuts after every
              // tick would make picking three elements a three-open chore.
              onSelect={(event) => event.preventDefault()}
              onCheckedChange={() => toggle(option.value)}
              className={cn(
                'focus:bg-accent focus:text-accent-foreground relative flex w-full cursor-default',
                'select-none items-center rounded-sm py-1.5 pr-2 pl-7 text-sm outline-none',
              )}
            >
              <span className="absolute left-2 flex size-3.5 items-center justify-center">
                <DropdownMenuPrimitive.ItemIndicator>
                  <span aria-hidden="true">✓</span>
                </DropdownMenuPrimitive.ItemIndicator>
              </span>
              {option.label}
            </DropdownMenuPrimitive.CheckboxItem>
          ))}

          {/*
            Unticking several items one by one is the common way out of a filter, so the escape
            hatch is explicit rather than left to the user to grind through.
          */}
          <DropdownMenuPrimitive.Item
            disabled={value.length === 0}
            onSelect={(event) => {
              event.preventDefault();
              onChange([]);
            }}
            className={cn(
              'focus:bg-accent focus:text-accent-foreground mt-1 flex w-full cursor-default',
              'select-none items-center rounded-sm border-t py-1.5 pr-2 pl-7 text-sm outline-none',
              'data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
            )}
          >
            Clear
          </DropdownMenuPrimitive.Item>
        </DropdownMenuPrimitive.Content>
      </DropdownMenuPrimitive.Portal>
    </DropdownMenuPrimitive.Root>
  );
}

export type { MultiSelectOption };
