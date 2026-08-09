import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ColumnDef } from '@tanstack/react-table';
import { describe, expect, it, vi } from 'vitest';

import { Badge } from '@/shared/ui/badge';
import { Card, CardContent, CardTitle } from '@/shared/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';
import { DataTable } from '@/shared/ui/data-table.component';
import { Input } from '@/shared/ui/input';
import { MultiSelect } from '@/shared/ui/multi-select';
import { Table, TableBody, TableCell, TableRow } from '@/shared/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

describe('Table', () => {
  it('renders its rows inside a scroll container', () => {
    render(
      <Table>
        <TableBody>
          <TableRow>
            <TableCell>Cave rats</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    const table = screen.getByRole('table');

    expect(within(table).getByRole('cell', { name: 'Cave rats' })).toBeInTheDocument();
    expect(table.parentElement).toHaveClass('overflow-x-auto');
  });
});

describe('Card', () => {
  it('renders its children and keeps its surface class names', () => {
    render(
      <Card data-testid="card">
        <CardTitle>Knight</CardTitle>
        <CardContent>level 214</CardContent>
      </Card>,
    );

    expect(screen.getByText('Knight')).toBeInTheDocument();
    expect(screen.getByText('level 214')).toBeInTheDocument();
    expect(screen.getByTestId('card')).toHaveClass('bg-card');
  });

  /**
   * jsdom has no layout, so this asserts the class rather than the pixels. It earns its place
   * anyway: without `min-w-0` a card that is a grid or flex item takes `min-width: auto`, and a
   * wide table pushes the card past the viewport instead of scrolling inside its own container —
   * which is exactly what `capture-report.page` did at 768px before this was added.
   */
  it('can shrink below its content, so a wide table scrolls instead of widening the page', () => {
    render(
      <Card data-testid="card">
        <CardContent data-testid="content">wide</CardContent>
      </Card>,
    );

    expect(screen.getByTestId('card')).toHaveClass('min-w-0');
    expect(screen.getByTestId('content')).toHaveClass('min-w-0');
  });
});

describe('Badge', () => {
  it('applies the variant class names it was asked for', () => {
    render(
      <>
        <Badge>default</Badge>
        <Badge variant="success">up</Badge>
        <Badge variant="destructive">down</Badge>
        <Badge variant="outline">plain</Badge>
      </>,
    );

    expect(screen.getByText('default')).toHaveClass('bg-primary');
    expect(screen.getByText('up')).toHaveClass('bg-success');
    expect(screen.getByText('down')).toHaveClass('bg-destructive');
    expect(screen.getByText('plain')).toHaveClass('text-foreground');
  });
});

describe('Collapsible', () => {
  it('renders its content only after the trigger is activated', async () => {
    const user = userEvent.setup();

    render(
      <Collapsible>
        <CollapsibleTrigger>Segment detail</CollapsibleTrigger>
        <CollapsibleContent>2.4M xp/h</CollapsibleContent>
      </Collapsible>,
    );

    expect(screen.queryByText('2.4M xp/h')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Segment detail' }));

    expect(screen.getByText('2.4M xp/h')).toBeInTheDocument();
  });
});

describe('Tooltip', () => {
  it('renders its content on focus and is reachable by keyboard', async () => {
    const user = userEvent.setup();

    render(
      <Tooltip>
        <TooltipTrigger>ML</TooltipTrigger>
        <TooltipContent>Magic level</TooltipContent>
      </Tooltip>,
    );

    expect(screen.queryByText('Magic level')).not.toBeInTheDocument();

    await user.tab();

    expect(screen.getByRole('button', { name: 'ML' })).toHaveFocus();
    expect(await screen.findAllByText('Magic level')).not.toHaveLength(0);
  });
});

/**
 * Radix renders the list in a portal and only while open, so nothing about an option can be
 * asserted until the trigger is clicked — the same shape `context-picker.component.test.tsx` works
 * in. `MultiSelect` is controlled, so every case here asserts on `onChange`, never on a re-render:
 * the component holds no selection of its own to observe.
 */
const ELEMENT_OPTIONS = [
  { value: 'fire', label: 'fire' },
  { value: 'ice', label: 'ice' },
  { value: 'holy', label: 'holy' },
];

function renderMultiSelect(value: string[]) {
  const onChange = vi.fn();

  render(
    <MultiSelect
      options={ELEMENT_OPTIONS}
      value={value}
      onChange={onChange}
      placeholder="Any element"
      label="Deals"
    />,
  );

  return onChange;
}

async function openMultiSelect(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Deals' }));
}

describe('Input', () => {
  it('is exactly as tall as the controls it sits beside in a filter row', () => {
    render(
      <>
        <Input type="search" aria-label="Search" />
        <MultiSelect
          options={[{ value: 'ice', label: 'Ice' }]}
          value={[]}
          onChange={() => undefined}
          placeholder="Any element"
          label="Deals"
        />
      </>,
    );

    // The height is the contract, not decoration: a search box shorter than the dropdown next to
    // it is what this primitive exists to stop.
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveClass('h-9');
    expect(screen.getByRole('button', { name: 'Deals' })).toHaveClass('h-9');
  });
});

describe('MultiSelect', () => {
  it('shows the placeholder while nothing is selected', () => {
    renderMultiSelect([]);

    expect(screen.getByRole('button', { name: 'Deals' })).toHaveTextContent('Any element');
  });

  it("shows the single option's label when exactly one is selected", () => {
    renderMultiSelect(['ice']);

    expect(screen.getByRole('button', { name: 'Deals' })).toHaveTextContent('ice');
  });

  it('shows a count rather than a joined list beyond one selection', () => {
    renderMultiSelect(['ice', 'fire']);

    const trigger = screen.getByRole('button', { name: 'Deals' });

    expect(trigger).toHaveTextContent('2 selected');
    expect(trigger).not.toHaveTextContent('ice');
  });

  it('is findable by the accessible name a caller gives it', () => {
    renderMultiSelect([]);

    expect(screen.getByRole('button', { name: 'Deals' })).toBeInTheDocument();
  });

  it('appends an unselected option', async () => {
    const user = userEvent.setup();
    const onChange = renderMultiSelect(['fire']);

    await openMultiSelect(user);
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'ice' }));

    expect(onChange).toHaveBeenCalledWith(['fire', 'ice']);
  });

  it('removes an already selected option', async () => {
    const user = userEvent.setup();
    const onChange = renderMultiSelect(['fire', 'ice']);

    await openMultiSelect(user);
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'fire' }));

    expect(onChange).toHaveBeenCalledWith(['ice']);
  });

  it('exposes each option as a checkbox item carrying its checked state', async () => {
    const user = userEvent.setup();

    renderMultiSelect(['ice']);
    await openMultiSelect(user);

    expect(screen.getByRole('menuitemcheckbox', { name: 'ice' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('menuitemcheckbox', { name: 'fire' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('clears the whole selection at once', async () => {
    const user = userEvent.setup();
    const onChange = renderMultiSelect(['fire', 'ice']);

    await openMultiSelect(user);
    await user.click(screen.getByRole('menuitem', { name: 'Clear' }));

    expect(onChange).toHaveBeenCalledWith([]);
  });
});

type Row = { name: string; xp: number };

const columns: ColumnDef<Row, unknown>[] = [
  { accessorKey: 'name', header: 'Character' },
  { accessorKey: 'xp', header: 'XP/h' },
];

describe('DataTable', () => {
  it('renders one row per data item under the declared column headers', () => {
    render(
      <DataTable
        columns={columns}
        data={[
          { name: 'Druid', xp: 1 },
          { name: 'Paladin', xp: 2 },
        ]}
      />,
    );

    expect(screen.getByRole('columnheader', { name: 'Character' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'XP/h' })).toBeInTheDocument();
    // One header row plus one row per data item.
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(screen.getByRole('cell', { name: 'Druid' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Paladin' })).toBeInTheDocument();
  });

  it('renders its empty message instead of a body when there is no data', () => {
    render(<DataTable columns={columns} data={[]} emptyMessage="No characters." />);

    expect(screen.getByRole('cell', { name: 'No characters.' })).toBeInTheDocument();
  });
});

/**
 * `shared/lib/class-name.util.ts` is the only `cn` in the repo. Shadcn's generator emits imports of
 * its own helper path, so this asserts nobody let a second one in alongside it.
 */
describe('the shared cn helper', () => {
  const UI_ROOT = __dirname;

  it('is the only one under shared/', () => {
    const declarations = readdirSync(join(UI_ROOT, '..'), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
      .map((entry) => join(entry.parentPath, entry.name))
      .filter((path) =>
        /export\s+function\s+cn\b|export\s+const\s+cn\b/.test(readFileSync(path, 'utf8')),
      );

    expect(declarations).toEqual([join(UI_ROOT, '..', 'lib', 'class-name.util.ts')]);
  });

  it('is what every primitive imports', () => {
    const offenders = readdirSync(UI_ROOT, { withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.includes('.test.'))
      .map((entry) => ({
        name: entry.name,
        source: readFileSync(join(UI_ROOT, entry.name), 'utf8'),
      }))
      .filter((file) => /\bcn\(/.test(file.source))
      .filter((file) => !file.source.includes("from '@/shared/lib/class-name.util'"))
      .map((file) => file.name);

    expect(offenders).toEqual([]);
  });
});
