import type { LessonSpec } from '../types/curriculum';

export interface LessonSearchResult {
  matched: boolean;
  matchHint?: string;
}

function truncateHint(text: string, maxLen = 42): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

export function matchesLessonSearch(lesson: LessonSpec, rawQuery: string): LessonSearchResult {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return { matched: true };
  }

  if (
    lesson.title.toLowerCase().includes(q) ||
    lesson.subtitle.toLowerCase().includes(q) ||
    lesson.crossRepoGraph.involvedRepoIds.some((r) => r.toLowerCase().includes(q))
  ) {
    return { matched: true };
  }

  const dbusHit = lesson.upstreamRef.dbusInterfaces.find((intf) => intf.toLowerCase().includes(q));
  if (dbusHit) {
    return { matched: true, matchHint: `D-Bus: ${truncateHint(dbusHit)}` };
  }

  const cliHit = lesson.upstreamRef.cliCommands.find(
    (c) => c.cmd.toLowerCase().includes(q) || c.purpose.toLowerCase().includes(q),
  );
  if (cliHit) {
    return { matched: true, matchHint: `指令: ${truncateHint(cliHit.cmd)}` };
  }

  for (const rec of lesson.upstreamRef.recipes) {
    if (rec.recipePath.toLowerCase().includes(q)) {
      return { matched: true, matchHint: `Recipe: ${truncateHint(rec.recipePath)}` };
    }
    const artHit = rec.artifacts.find((art) => art.toLowerCase().includes(q));
    if (artHit) {
      return { matched: true, matchHint: `Recipe: ${truncateHint(artHit)}` };
    }
  }

  const snippet = lesson.upstreamRef.annotatedSnippet;
  if (snippet) {
    if (
      snippet.title.toLowerCase().includes(q) ||
      snippet.sourcePath.toLowerCase().includes(q) ||
      snippet.lines.some((ln) => ln.code.toLowerCase().includes(q))
    ) {
      return { matched: true, matchHint: `程式片段: ${truncateHint(snippet.title)}` };
    }
  }

  if (lesson.coreIdea.toLowerCase().includes(q)) {
    return { matched: true, matchHint: '核心觀念命中' };
  }

  if (lesson.analogy.title.toLowerCase().includes(q)) {
    return { matched: true, matchHint: `類比: ${truncateHint(lesson.analogy.title)}` };
  }

  return { matched: false };
}
