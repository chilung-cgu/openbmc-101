export type StageTab = 'workbench' | 'graph' | 'upstream' | 'mission';

export interface ParsedAppRoute {
  view: 'lesson' | 'map';
  lessonId?: string;
  tab: StageTab;
}

const VALID_TABS = new Set<StageTab>(['workbench', 'graph', 'upstream', 'mission']);

export function parseAppHash(
  rawHash: string,
  validLessonIds: ReadonlySet<string>,
): ParsedAppRoute {
  const cleaned = rawHash.replace(/^#/, '').trim();
  if (!cleaned) {
    return { view: 'lesson', tab: 'workbench' };
  }

  const params = new URLSearchParams(cleaned);
  if (params.get('view') === 'map') {
    return { view: 'map', tab: 'workbench' };
  }

  const candidateLesson = params.get('lesson') ?? undefined;
  const candidateTab = params.get('tab') as StageTab | null;

  const lessonId =
    candidateLesson && validLessonIds.has(candidateLesson) ? candidateLesson : undefined;
  const tab: StageTab =
    candidateTab && VALID_TABS.has(candidateTab) ? candidateTab : 'workbench';

  return { view: 'lesson', lessonId, tab };
}

export function formatAppHash(state: {
  showOverviewMap: boolean;
  lessonId: string;
  tab: StageTab;
}): string {
  if (state.showOverviewMap) {
    return '#view=map';
  }
  const params = new URLSearchParams();
  params.set('lesson', state.lessonId);
  params.set('tab', state.tab);
  return `#${params.toString()}`;
}
