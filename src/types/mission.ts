import type { VirtualBmcState } from './virtualBmc';

export interface MissionCriterion {
  id: string;
  label: string;
  check: (state: VirtualBmcState) => boolean;
}

export interface MissionCriterionResult {
  id: string;
  label: string;
  passed: boolean;
}

export interface MissionCheckResult {
  solved: boolean;
  passedCount: number;
  totalCount: number;
  criteria: MissionCriterionResult[];
}

export interface DebugMissionSpec {
  id: string;
  chapterId: string;
  chapterOrder: number;
  title: string;
  subtitle: string;
  workbenchLessonId: string;
  symptom: string;
  initialFaultPatch: Partial<VirtualBmcState>;
  recommendedCommands: { label: string; cmd: string }[];
  hints: [string, string, string];
  postmortem: string;
  criteria: MissionCriterion[];
  checkSolved: (state: VirtualBmcState) => MissionCheckResult;
}

export function evaluateMissionCriteria(
  criteria: MissionCriterion[],
  state: VirtualBmcState,
): MissionCheckResult {
  const results = criteria.map((c) => ({
    id: c.id,
    label: c.label,
    passed: c.check(state),
  }));
  const passedCount = results.filter((r) => r.passed).length;
  return {
    solved: results.length > 0 && passedCount === results.length,
    passedCount,
    totalCount: results.length,
    criteria: results,
  };
}
