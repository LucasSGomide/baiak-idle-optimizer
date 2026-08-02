import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderWithQuery } from '@/test/render.setup';
import { server } from '../../../../vitest.setup';
import { aTargetCatalog, targetsHandler } from '../mocks/target-context.mock';
import {
  aFilterCatalog,
  aNodeScore,
  aPlannerCharacter,
  aTalentEvaluation,
  aTalentTree,
  anEvaluationError,
  evaluationErrorHandler,
  evaluationHandler,
  aTreeScore,
  anImportedBuild,
  charactersHandler,
  filtersHandler,
  importErrorHandler,
  importHandler,
  scoresHandler,
  talentTreeErrorHandler,
  talentTreeHandler,
} from '../mocks/talent-planner.mock';
import { TalentPlannerPage } from './talent-planner.page';

function serveHappyPath() {
  server.use(
    targetsHandler(aTargetCatalog()),
    talentTreeHandler(aTalentTree()),
    evaluationHandler(aTalentEvaluation()),
    scoresHandler(aTreeScore()),
    filtersHandler(aFilterCatalog()),
    charactersHandler([aPlannerCharacter()]),
  );
}

describe('TalentPlannerPage', () => {
  it('renders the vocation tree the API serves as a positioned graph, with nothing hardcoded', async () => {
    serveHappyPath();

    renderWithQuery(<TalentPlannerPage />);

    // The graph labels nodes on the button rather than in a card heading — the accessible name is
    // where the node's identity lives now.
    expect(
      await screen.findByRole('button', { name: /^Might, rank 0 of 10$/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Zealot, rank 0 of 1$/ })).toBeInTheDocument();

    // One line per `requires` entry: Zealot names two prerequisites, Might names none. Neither
    // prerequisite is in this fixture tree, so both edges are dropped rather than dangling.
    expect(screen.getByTestId('talent-graph')).toBeInTheDocument();
  });

  it('raises a node’s rank when it is clicked', async () => {
    serveHappyPath();

    renderWithQuery(<TalentPlannerPage />);

    const node = await screen.findByTestId('node-p_might');
    expect(within(node).getByText('0/10')).toBeInTheDocument();

    await userEvent.click(node);

    expect(within(await screen.findByTestId('node-p_might')).getByText('1/10')).toBeInTheDocument();
  });

  it('lowers a rank again on right-click and stops at zero', async () => {
    serveHappyPath();

    renderWithQuery(<TalentPlannerPage />);

    const node = await screen.findByTestId('node-p_might');

    // Nothing held: right-clicking cannot go below zero.
    await userEvent.pointer({ keys: '[MouseRight]', target: node });
    expect(within(screen.getByTestId('node-p_might')).getByText('0/10')).toBeInTheDocument();

    await userEvent.click(screen.getByTestId('node-p_might'));
    expect(within(screen.getByTestId('node-p_might')).getByText('1/10')).toBeInTheDocument();

    await userEvent.pointer({ keys: '[MouseRight]', target: screen.getByTestId('node-p_might') });
    expect(within(screen.getByTestId('node-p_might')).getByText('0/10')).toBeInTheDocument();
  });

  it('shows the cost and unspent points the API reports, never a local sum', async () => {
    serveHappyPath();

    renderWithQuery(<TalentPlannerPage />);

    expect(await screen.findByText('6')).toBeInTheDocument();
    expect(screen.getByText('94')).toBeInTheDocument();
  });

  it('updates the counters when the allocation changes', async () => {
    server.use(
      targetsHandler(aTargetCatalog()),
      talentTreeHandler(aTalentTree()),
      evaluationHandler(aTalentEvaluation()),
    );

    renderWithQuery(<TalentPlannerPage />);

    const node = await screen.findByTestId('node-p_might');
    expect(await screen.findByText('94')).toBeInTheDocument();

    // The next evaluation answers with a different cost, proving the screen re-asks the API.
    server.use(evaluationHandler(aTalentEvaluation({ spent: 21, unspent: 79 })));
    await userEvent.click(node);

    expect(await screen.findByText('79')).toBeInTheDocument();
  });

  it('shows the generated import code and copies it', async () => {
    serveHappyPath();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    renderWithQuery(<TalentPlannerPage />);

    expect(await screen.findByTestId('build-code')).toHaveTextContent('BT1-P100-0003');

    await userEvent.click(screen.getByRole('button', { name: 'Copy code' }));

    expect(writeText).toHaveBeenCalledWith('BT1-P100-0003');
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('surfaces the API’s violation against the offending node', async () => {
    server.use(
      targetsHandler(aTargetCatalog()),
      talentTreeHandler(aTalentTree()),
      evaluationErrorHandler(anEvaluationError()),
    );

    renderWithQuery(<TalentPlannerPage />);

    const cell = await screen.findByTestId('node-p_zealot');

    expect(
      await within(cell).findByText(/requires at least 1 rank in Divine Grace/),
    ).toBeInTheDocument();
  });

  it('reports an over-budget allocation against the whole build, not a node', async () => {
    server.use(
      targetsHandler(aTargetCatalog()),
      talentTreeHandler(aTalentTree()),
      evaluationErrorHandler(
        anEvaluationError({
          violations: [
            {
              rule: 'over_budget',
              nodeGameKey: null,
              prerequisiteOptions: [],
              message: 'Over budget: 200 points spent, 100 available',
            },
          ],
        }),
      ),
    );

    renderWithQuery(<TalentPlannerPage />);

    expect(await screen.findByText(/Over budget: 200 points spent/)).toBeInTheDocument();
  });

  it('reports a vocation whose tree is not seeded', async () => {
    server.use(targetsHandler(aTargetCatalog()), talentTreeErrorHandler());

    renderWithQuery(<TalentPlannerPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load the paladin tree/);
  });

  it('clears the allocation when the vocation changes, so no node crosses trees', async () => {
    serveHappyPath();

    renderWithQuery(<TalentPlannerPage />);

    await userEvent.click(await screen.findByTestId('node-p_might'));
    expect(within(screen.getByTestId('node-p_might')).getByText('1/10')).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Vocation'), 'druid');

    expect(within(await screen.findByTestId('node-p_might')).getByText('0/10')).toBeInTheDocument();
  });

  describe('the worth-it gradient', () => {
    it('lists exactly the filters the API returned for the vocation', async () => {
      serveHappyPath();

      renderWithQuery(<TalentPlannerPage />);

      // The select renders before the filter query lands, so wait for the options themselves.
      expect(await screen.findByRole('option', { name: 'Holy damage' })).toBeInTheDocument();

      const picker = screen.getByLabelText('Filter');

      expect(within(picker).getByRole('option', { name: 'Damage' })).toBeInTheDocument();
      // Nothing is hardcoded: a filter the API did not send is not offered.
      expect(within(picker).queryByRole('option', { name: 'Tank' })).not.toBeInTheDocument();
    });

    it('defaults to no target and offers each hunt plus its stage boss', async () => {
      serveHappyPath();

      renderWithQuery(<TalentPlannerPage />);

      expect(await screen.findByRole('option', { name: 'Troll Cave' })).toBeInTheDocument();

      const picker = screen.getByLabelText('Target');

      // No target is the default and a real answer, not a placeholder.
      expect(picker).toHaveValue('none');
      expect(within(picker).getByRole('option', { name: 'No target' })).toBeInTheDocument();
      // Only the hunt that declares one contributes a stage boss option.
      expect(
        within(picker).getByRole('option', { name: 'Elf Scout (stage boss)' }),
      ).toBeInTheDocument();
      expect(
        within(picker).queryByRole('option', { name: /Troll Cave \(stage boss\)/ }),
      ).not.toBeInTheDocument();
    });

    it('refetches against the target that was picked', async () => {
      serveHappyPath();

      renderWithQuery(<TalentPlannerPage />);

      await screen.findByRole('option', { name: 'Elf' });

      // The next score response is only reachable if the picker actually re-asked.
      server.use(
        scoresHandler(
          aTreeScore({
            targetName: 'Elf Scout',
            nodes: [aNodeScore({ statTier: 'weak' })],
          }),
        ),
      );

      await userEvent.selectOptions(screen.getByLabelText('Target'), 'monster:42');

      await waitFor(() =>
        expect(screen.getByTestId('node-p_might')).toHaveAttribute('data-tier', 'weak'),
      );
    });

    it('repaints the tree on every click, keyed on the allocation', async () => {
      serveHappyPath();

      renderWithQuery(<TalentPlannerPage />);

      const node = await screen.findByTestId('node-p_might');
      await waitFor(() => expect(node).toHaveAttribute('data-tier', 'excellent'));

      // Ranking the node changes the allocation, which is part of the score query key — a second
      // response proves the screen re-asked rather than reusing the first.
      server.use(scoresHandler(aTreeScore({ nodes: [aNodeScore({ statTier: 'fair' })] })));

      await userEvent.click(screen.getByTestId('node-p_might'));

      await waitFor(() =>
        expect(screen.getByTestId('node-p_might')).toHaveAttribute('data-tier', 'fair'),
      );
    });

    it('repaints the tree when the filter changes', async () => {
      serveHappyPath();

      renderWithQuery(<TalentPlannerPage />);

      const node = await screen.findByTestId('node-p_might');
      await waitFor(() => expect(node).toHaveAttribute('data-tier', 'excellent'));

      // The holy filter values it at nothing — unrated, not a low band.
      server.use(
        scoresHandler(
          aTreeScore({
            filterKey: 'paladin_holy',
            nodes: [aNodeScore({ statScore: null, statTier: null })],
          }),
        ),
      );

      await userEvent.selectOptions(screen.getByLabelText('Filter'), 'paladin_holy');

      await waitFor(() =>
        expect(screen.getByTestId('node-p_might')).toHaveAttribute('data-tier', 'unrated'),
      );
    });

    it('marks an unaffordable node even when it carries a top colour tier', async () => {
      server.use(
        targetsHandler(aTargetCatalog()),
        talentTreeHandler(aTalentTree()),
        evaluationHandler(aTalentEvaluation()),
        filtersHandler(aFilterCatalog()),
        scoresHandler(
          aTreeScore({
            nodes: [aNodeScore({ statTier: 'excellent', affordability: 'unaffordable' })],
          }),
        ),
      );

      renderWithQuery(<TalentPlannerPage />);

      const node = await screen.findByTestId('node-p_might');

      await waitFor(() => expect(node).toHaveAttribute('data-affordability', 'unaffordable'));
      // Colour says "buy this"; affordability says "you cannot". Both have to be legible.
      expect(node).toHaveAttribute('data-tier', 'excellent');
    });

    it('explains the two scales next to the tree', async () => {
      serveHappyPath();

      renderWithQuery(<TalentPlannerPage />);

      expect(await screen.findByText(/Green and blue are not comparable/i)).toBeInTheDocument();
    });
  });

  describe('loading a build', () => {
    it('applies the vocation, level and ranks the API decoded from a pasted code', async () => {
      serveHappyPath();
      server.use(importHandler(anImportedBuild()));

      renderWithQuery(<TalentPlannerPage />);

      await userEvent.type(await screen.findByLabelText('Build code'), 'BT1-D147-ABC');
      await userEvent.click(screen.getByRole('button', { name: 'Load' }));

      // All three arrive together — the screen never parses the code itself.
      await waitFor(() => expect(screen.getByLabelText('Vocation')).toHaveValue('druid'));
      expect(screen.getByLabelText('Level')).toHaveValue(147);
      await waitFor(() =>
        expect(within(screen.getByTestId('node-p_might')).getByText('4/10')).toBeInTheDocument(),
      );
    });

    it('shows the API’s message and changes nothing when a code is refused', async () => {
      serveHappyPath();
      server.use(
        importErrorHandler('Might (p_might): build code holds rank 15, above its max of 10'),
      );

      renderWithQuery(<TalentPlannerPage />);

      const before = screen.getByLabelText('Vocation');
      await userEvent.type(await screen.findByLabelText('Build code'), 'BT1-P300-F');
      await userEvent.click(screen.getByRole('button', { name: 'Load' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(/above its max of 10/);
      // The build that was already loaded is untouched.
      expect(before).toHaveValue('paladin');
      expect(within(screen.getByTestId('node-p_might')).getByText('0/10')).toBeInTheDocument();
    });

    it('seeds the allocation from a character’s latest snapshot', async () => {
      serveHappyPath();

      renderWithQuery(<TalentPlannerPage />);

      await userEvent.click(await screen.findByRole('button', { name: /Rook/ }));

      await waitFor(() =>
        expect(within(screen.getByTestId('node-p_might')).getByText('6/10')).toBeInTheDocument(),
      );
      expect(screen.getByLabelText('Level')).toHaveValue(183);
      expect(screen.getByLabelText('Vocation')).toHaveValue('paladin');
    });

    it('says so when a character has no snapshot rather than seeding an empty tree', async () => {
      server.use(
        targetsHandler(aTargetCatalog()),
        talentTreeHandler(aTalentTree()),
        evaluationHandler(aTalentEvaluation()),
        scoresHandler(aTreeScore()),
        filtersHandler(aFilterCatalog()),
        charactersHandler([aPlannerCharacter({ name: 'Unsynced', snapshot: null })]),
      );

      renderWithQuery(<TalentPlannerPage />);

      const button = await screen.findByRole('button', { name: /Unsynced/ });

      expect(button).toBeDisabled();
      expect(button).toHaveAttribute('title', expect.stringContaining('never been snapshotted'));
    });

    it('says so when no character has been synced at all', async () => {
      server.use(
        targetsHandler(aTargetCatalog()),
        talentTreeHandler(aTalentTree()),
        evaluationHandler(aTalentEvaluation()),
        scoresHandler(aTreeScore()),
        filtersHandler(aFilterCatalog()),
        charactersHandler([]),
      );

      renderWithQuery(<TalentPlannerPage />);

      expect(await screen.findByText(/No characters have been synced yet/)).toBeInTheDocument();
    });
  });
});
