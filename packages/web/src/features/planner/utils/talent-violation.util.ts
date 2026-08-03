import { ApiError } from '@/api/client';
import type { Allocation, TalentViolation } from '../types/talent-planner.type';

/**
 * Reads the API's named violations off a failed evaluation.
 *
 * Narrowing, not deciding: the API owns what is legal and why, and this only unwraps the payload it
 * already sent. A 400 without a violation list is left as an ordinary error rather than guessed at.
 */
export function violationsFrom(error: unknown): TalentViolation[] {
  if (!(error instanceof ApiError) || error.status !== 400) return [];

  const body = error.body;

  if (typeof body !== 'object' || body === null || !('violations' in body)) return [];

  const { violations } = body as { violations: unknown };

  return Array.isArray(violations) ? (violations as TalentViolation[]) : [];
}

/** The violations against one node, so a tree cell can show why the game would refuse it. */
export function violationsForNode(
  violations: ReadonlyArray<TalentViolation>,
  nodeGameKey: string,
): TalentViolation[] {
  return violations.filter((violation) => violation.nodeGameKey === nodeGameKey);
}

/** Violations about the allocation as a whole — over budget — which belong to no single node. */
export function allocationViolations(
  violations: ReadonlyArray<TalentViolation>,
): TalentViolation[] {
  return violations.filter((violation) => violation.nodeGameKey === null);
}

/** Drops the zero-ranked entries the API treats as absent, so the request stays the held build. */
export function toRankList(allocation: Allocation): { nodeGameKey: string; rank: number }[] {
  return Object.entries(allocation)
    .filter(([, rank]) => rank > 0)
    .map(([nodeGameKey, rank]) => ({ nodeGameKey, rank }));
}

/**
 * The API's own message for a refused request.
 *
 * Unwrapping, not authoring: an import that fails does so for a reason the API already stated —
 * a malformed code, an over-max rank, a vocation with no seeded tree — and restating it here would
 * be a second, drifting copy of the rule.
 */
export function messageFrom(error: unknown): string {
  return apiMessage(error) ?? 'That build code could not be loaded.';
}

/**
 * The API's message, or undefined when the failure never reached the API.
 *
 * Separate from {@link messageFrom} because its fallback names the import specifically, and a
 * caller reporting a different failure needs to write its own sentence rather than borrow that one.
 */
export function apiMessage(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined;

  const body = error.body;

  if (typeof body === 'object' && body !== null && 'message' in body) {
    const { message } = body as { message: unknown };

    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.join('; ');
  }

  return undefined;
}
