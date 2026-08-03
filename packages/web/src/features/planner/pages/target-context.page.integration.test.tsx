import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { renderWithQuery } from '@/test/render.setup';
import { server } from '../../../../vitest.setup';
import {
  aTargetCatalog,
  aTargetContext,
  anUnverifiedTargetContext,
  huntContextHandler,
  huntContextNotFoundHandler,
  monsterContextHandler,
  targetsErrorHandler,
  targetsHandler,
} from '../mocks/target-context.mock';
import { TargetContextPage } from './target-context.page';

describe('TargetContextPage', () => {
  it('renders the targets and objectives the API serves, with nothing hardcoded', async () => {
    server.use(targetsHandler(aTargetCatalog()), huntContextHandler(aTargetContext()));

    renderWithQuery(<TargetContextPage />);

    // Radix keeps the list in a portal, so the options exist only once the trigger is opened.
    await userEvent.click(await screen.findByRole('combobox', { name: 'Target' }));

    expect(await screen.findByRole('option', { name: 'Troll Cave (lvl 1+)' })).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: 'Elf — Elf Scout (stage boss)' }),
    ).toBeInTheDocument();

    // Each list is its own popover, so each has to be opened to be read.
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('combobox', { name: 'Optimise for' }));
    expect(await screen.findByRole('option', { name: 'Gold per hour' })).toBeInTheDocument();
  });

  it('renders a target list the API extends, without a front-end change', async () => {
    server.use(
      targetsHandler(
        aTargetCatalog({
          targets: [
            {
              huntId: 9,
              huntKey: 'brand-new-cave',
              huntName: 'Brand New Cave',
              minLevel: 300,
              stageBossMonsterId: null,
              stageBossName: null,
            },
          ],
          objectives: ['dps'],
        }),
      ),
      huntContextHandler(aTargetContext()),
    );

    renderWithQuery(<TargetContextPage />);

    await userEvent.click(await screen.findByRole('combobox', { name: 'Target' }));

    expect(
      await screen.findByRole('option', { name: 'Brand New Cave (lvl 300+)' }),
    ).toBeInTheDocument();

    // The catalog declares only `dps`, so nothing offers the yields — the list is the API's.
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('combobox', { name: 'Optimise for' }));
    expect(screen.queryByRole('option', { name: 'Gold per hour' })).not.toBeInTheDocument();
  });

  it('renders the context the API built for the selected hunt', async () => {
    server.use(targetsHandler(aTargetCatalog()), huntContextHandler(aTargetContext()));

    renderWithQuery(<TargetContextPage />);

    expect(await screen.findByText('Troll Cave')).toBeInTheDocument();
    expect(screen.getByText('200')).toBeInTheDocument();
    expect(screen.getByText('1,636/h')).toBeInTheDocument();
  });

  it('reports the uncertainty of a stage boss when one is picked', async () => {
    server.use(
      targetsHandler(aTargetCatalog()),
      huntContextHandler(aTargetContext()),
      monsterContextHandler(anUnverifiedTargetContext()),
    );

    renderWithQuery(<TargetContextPage />);

    await userEvent.click(await screen.findByRole('combobox', { name: 'Target' }));
    await userEvent.click(
      await screen.findByRole('option', { name: 'Elf — Elf Scout (stage boss)' }),
    );

    expect(await screen.findByText('Elf Scout')).toBeInTheDocument();
    expect(screen.getByText('unverified')).toBeInTheDocument();
    // Picking the headliner switched the variant with it, and freed the control.
    expect(screen.getByRole('combobox', { name: 'Variant' })).toHaveTextContent('Stage boss');
    expect(screen.getByRole('combobox', { name: 'Variant' })).toBeEnabled();
  });

  it('leaves the variant fixed and explained while a hunt is the target', async () => {
    server.use(targetsHandler(aTargetCatalog()), huntContextHandler(aTargetContext()));

    renderWithQuery(<TargetContextPage />);

    expect(await screen.findByLabelText(/Variant/)).toBeDisabled();
    expect(screen.getByText(/A hunt is scaled as trash by definition/)).toBeInTheDocument();
  });

  it('surfaces a failing target list instead of rendering an empty picker', async () => {
    server.use(targetsErrorHandler());

    renderWithQuery(<TargetContextPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load targets');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('surfaces a failing context while leaving the picker usable', async () => {
    server.use(targetsHandler(aTargetCatalog()), huntContextNotFoundHandler());

    renderWithQuery(<TargetContextPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not build a context');
    expect(screen.getByRole('combobox', { name: 'Target' })).toBeInTheDocument();
  });

  it('says so when nothing has been seeded, rather than spinning', async () => {
    server.use(targetsHandler(aTargetCatalog({ targets: [] })));

    renderWithQuery(<TargetContextPage />);

    expect(await screen.findByText('No targets have been seeded yet.')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });
});
