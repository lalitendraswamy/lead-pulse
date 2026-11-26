import { Actor, AppException, ErrorCode, LeadStage, Role } from '../common';
import {
  applyReopen,
  applyStageChange,
  assertCanWork,
  assertVersion,
  canWork,
  diffAssignees,
  RuleLead,
} from './lead.rules';

const today = '2026-11-26';
const now = new Date('2026-11-26T06:00:00Z');
const priya: Actor = { userId: 'u-priya', role: Role.SALES_REP, name: 'Priya S' };
const arjun: Actor = { userId: 'u-arjun', role: Role.SALES_REP, name: 'Arjun M' };
const manager: Actor = { userId: 'u-mgr', role: Role.MANAGER, name: 'Lallu' };
const meera: Actor = { userId: 'u-meera', role: Role.EMPLOYEE, name: 'Meera V' };

function lead(overrides: Partial<RuleLead> = {}): RuleLead {
  return {
    stage: LeadStage.NEW_LEAD,
    isClosed: false,
    nextFollowUpDate: '2026-11-27',
    lostReason: null,
    closedAt: null,
    archived: false,
    assignees: [{ userId: 'u-priya', name: 'Priya S' }],
    ...overrides,
  };
}

function code(fn: () => unknown): ErrorCode | undefined {
  try {
    fn();
  } catch (e) {
    return (e as AppException).code;
  }
  return undefined;
}

describe('lead rules', () => {
  describe('who can work a lead', () => {
    it('lets assigned Reps and any Manager work it', () => {
      expect(canWork(lead(), priya)).toBe(true);
      expect(canWork(lead(), manager)).toBe(true);
    });

    it('gives other Reps and Employees read-only access', () => {
      expect(canWork(lead(), arjun)).toBe(false);
      expect(canWork(lead(), meera)).toBe(false);
      expect(code(() => assertCanWork(lead(), arjun))).toBe(ErrorCode.NOT_PERMITTED);
    });

    it('makes archived leads read-only for everyone', () => {
      expect(canWork(lead({ archived: true }), manager)).toBe(false);
      expect(code(() => assertCanWork(lead({ archived: true }), manager))).toBe(
        ErrorCode.RULE_VIOLATION,
      );
    });
  });

  describe('stage changes', () => {
    it('moves freely between active stages with a follow-up date', () => {
      const l = lead({ stage: LeadStage.INTERESTED });
      const data = applyStageChange(
        l,
        { stage: LeadStage.CONTACTED, nextFollowUpDate: '2026-11-29' },
        today,
        now,
      );
      expect(l.stage).toBe(LeadStage.CONTACTED);
      expect(data).toMatchObject({ fromStage: LeadStage.INTERESTED, toStage: LeadStage.CONTACTED });
    });

    it('requires a follow-up date that is not in the past', () => {
      expect(code(() => applyStageChange(lead(), { stage: LeadStage.CONTACTED }, today, now))).toBe(
        ErrorCode.VALIDATION_FAILED,
      );
      expect(
        code(() =>
          applyStageChange(
            lead(),
            { stage: LeadStage.CONTACTED, nextFollowUpDate: '2026-11-25' },
            today,
            now,
          ),
        ),
      ).toBe(ErrorCode.VALIDATION_FAILED);
      // Today is allowed.
      expect(() =>
        applyStageChange(
          lead(),
          { stage: LeadStage.CONTACTED, nextFollowUpDate: today },
          today,
          now,
        ),
      ).not.toThrow();
    });

    it('clears the follow-up date and sets closedAt on WON', () => {
      const l = lead();
      applyStageChange(l, { stage: LeadStage.WON }, today, now);
      expect(l).toMatchObject({
        stage: LeadStage.WON,
        isClosed: true,
        nextFollowUpDate: null,
        closedAt: now,
      });
    });

    it('requires a reason on LOST', () => {
      expect(code(() => applyStageChange(lead(), { stage: LeadStage.LOST }, today, now))).toBe(
        ErrorCode.VALIDATION_FAILED,
      );
      const l = lead();
      const data = applyStageChange(
        l,
        { stage: LeadStage.LOST, lostReason: ' no budget ' },
        today,
        now,
      );
      expect(l.lostReason).toBe('no budget');
      expect(data.lostReason).toBe('no budget');
    });

    it('refuses to move a closed lead (reopen is separate)', () => {
      const l = lead({ stage: LeadStage.WON, isClosed: true, nextFollowUpDate: null });
      expect(
        code(() =>
          applyStageChange(
            l,
            { stage: LeadStage.CONTACTED, nextFollowUpDate: '2026-11-30' },
            today,
            now,
          ),
        ),
      ).toBe(ErrorCode.RULE_VIOLATION);
    });
  });

  describe('reopen', () => {
    const closed = () =>
      lead({
        stage: LeadStage.LOST,
        isClosed: true,
        nextFollowUpDate: null,
        lostReason: 'x',
        closedAt: now,
      });

    it('lets only a Manager reopen to an active stage with a date', () => {
      expect(
        code(() =>
          applyReopen(
            closed(),
            { stage: LeadStage.CONTACTED, nextFollowUpDate: '2026-12-01' },
            priya,
            today,
          ),
        ),
      ).toBe(ErrorCode.RULE_VIOLATION);
      const l = closed();
      applyReopen(
        l,
        { stage: LeadStage.CONTACTED, nextFollowUpDate: '2026-12-01' },
        manager,
        today,
      );
      expect(l).toMatchObject({
        stage: LeadStage.CONTACTED,
        isClosed: false,
        lostReason: null,
        closedAt: null,
      });
    });

    it('refuses to reopen an active lead or to a closed stage', () => {
      expect(
        code(() =>
          applyReopen(
            lead(),
            { stage: LeadStage.CONTACTED, nextFollowUpDate: '2026-12-01' },
            manager,
            today,
          ),
        ),
      ).toBe(ErrorCode.RULE_VIOLATION);
      expect(
        code(() =>
          applyReopen(
            closed(),
            { stage: LeadStage.WON, nextFollowUpDate: '2026-12-01' },
            manager,
            today,
          ),
        ),
      ).toBe(ErrorCode.VALIDATION_FAILED);
    });
  });

  describe('assignees', () => {
    it('reports added and removed Reps', () => {
      const diff = diffAssignees(
        [{ userId: 'u-priya', name: 'Priya S' }],
        [
          { userId: 'u-arjun', name: 'Arjun M' },
          { userId: 'u-karthik', name: 'Karthik R' },
        ],
      );
      expect(diff.added.map((a) => a.userId)).toEqual(['u-arjun', 'u-karthik']);
      expect(diff.removed).toEqual([{ userId: 'u-priya', name: 'Priya S' }]);
    });

    it('never leaves a lead without an assignee or with duplicates', () => {
      expect(code(() => diffAssignees([{ userId: 'a', name: 'A' }], []))).toBe(
        ErrorCode.RULE_VIOLATION,
      );
      expect(
        code(() =>
          diffAssignees(
            [],
            [
              { userId: 'a', name: 'A' },
              { userId: 'a', name: 'A' },
            ],
          ),
        ),
      ).toBe(ErrorCode.VALIDATION_FAILED);
    });
  });

  it('rejects a stale version with CONFLICT', () => {
    expect(code(() => assertVersion(4, 3))).toBe(ErrorCode.CONFLICT);
    expect(() => assertVersion(3, 3)).not.toThrow();
  });
});
