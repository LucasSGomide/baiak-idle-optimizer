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
  ladderHandler,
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
  );
}

describe('TalentPlannerPage', () => {
  it('renders the vocation tree the API serves, with nothing hardcoded', async () => {
    serveHappyPath();

    renderWithQuery(<TalentPlannerPage />);

    expect(await screen.findByText('Might')).toBeInTheDocument();
    expect(screen.getByText('Zealot')).toBeInTheDocument();
    expect(screen.getByText(/Needs any of: p_divine_grace, p_crusader/)).toBeInTheDocument();
  });

  it('raises a node’s rank when it is clicked', async () => {
    serveHappyPath();

    renderWithQuery(<TalentPlannerPage />);

    const cell = await screen.findByTestId('node-p_might');
    expect(within(cell).getByText('0/10')).toBeInTheDocument();

    await userEvent.click(within(cell).getByRole('button', { name: 'Add a rank to Might' }));

    expect(within(cell).getByText('1/10')).toBeInTheDocument();
  });

  it('lowers a rank again and stops at zero', async () => {
    serveHappyPath();

    renderWithQuery(<TalentPlannerPage />);

    const cell = await screen.findByTestId('node-p_might');
    const remove = within(cell).getByRole('button', { name: 'Remove a rank from Might' });

    expect(remove).toBeDisabled();

    await userEvent.click(within(cell).getByRole('button', { name: 'Add a rank to Might' }));
    await userEvent.click(remove);

    expect(within(cell).getByText('0/10')).toBeInTheDocument();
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

    const cell = await screen.findByTestId('node-p_might');
    expect(await screen.findByText('94')).toBeInTheDocument();

    // The next evaluation answers with a different cost, proving the screen re-asks the API.
    server.use(evaluationHandler(aTalentEvaluation({ spent: 21, unspent: 79 })));
    await userEvent.click(within(cell).getByRole('button', { name: 'Add a rank to Might' }));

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

    const cell = await screen.findByTestId('node-p_might');
    await userEvent.click(within(cell).getByRole('button', { name: 'Add a rank to Might' }));
    expect(within(cell).getByText('1/10')).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Vocation'), 'druid');

    expect(within(await screen.findByTestId('node-p_might')).getByText('0/10')).toBeInTheDocument();
  });
});
