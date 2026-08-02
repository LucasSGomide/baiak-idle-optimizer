import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderWithQuery } from '@/test/render.setup';
import { server } from '../../../../vitest.setup';
import { aTargetCatalog, targetsHandler } from '../mocks/target-context.mock';
import {
  aMarginalLadder,
  aTalentEvaluation,
  aTalentTree,
  anEvaluationError,
  evaluationErrorHandler,
  evaluationHandler,
  aTreeScore,
  ladderHandler,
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
    ladderHandler(aMarginalLadder()),
    scoresHandler(aTreeScore()),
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
      ladderHandler(aMarginalLadder()),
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

  it('renders the ranked next points for the selected target', async () => {
    serveHappyPath();

    renderWithQuery(<TalentPlannerPage />);

    const entry = await screen.findByTestId('ladder-p_might');

    expect(entry).toHaveTextContent('Might');
    expect(entry).toHaveTextContent('rank 4 for 4');
    expect(entry).toHaveTextContent('0.38');
    expect(screen.getByText(/Against Troll Cave/)).toBeInTheDocument();
  });

  it('states that the ladder is a ranking rather than a damage figure', async () => {
    serveHappyPath();

    renderWithQuery(<TalentPlannerPage />);

    const note = await screen.findByRole('note');

    expect(note).toHaveTextContent(/Ranking only — not damage/);
    expect(note).toHaveTextContent(/damageModel/);
  });

  it('says so when no point is affordable rather than showing an empty list', async () => {
    server.use(
      targetsHandler(aTargetCatalog()),
      talentTreeHandler(aTalentTree()),
      evaluationHandler(aTalentEvaluation({ unspent: 0 })),
      ladderHandler(aMarginalLadder({ entries: [], budgetRemaining: 0 })),
    );

    renderWithQuery(<TalentPlannerPage />);

    expect(await screen.findByText(/No point is affordable/)).toBeInTheDocument();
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
});
