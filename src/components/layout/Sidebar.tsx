import { useEffect, useRef } from 'react';
import { CheckCircle2, Circle, Lock, Search, BookOpen, ShieldCheck } from 'lucide-react';
import type { ChapterMeta, LessonSpec } from '../../types/curriculum';
import { getMissionByChapterId } from '../../data/missions';
import { matchesLessonSearch } from '../../lib/lessonSearch';

interface SidebarProps {
  chapters: ChapterMeta[];
  lessons: LessonSpec[];
  activeLessonId: string;
  completedIds: Set<string>;
  solvedMissionIds?: Set<string>;
  searchQuery: string;
  focusSearchNonce?: number;
  onSearchChange: (value: string) => void;
  onSelectLesson: (lessonId: string) => void;
}

export function Sidebar({
  chapters,
  lessons,
  activeLessonId,
  completedIds,
  solvedMissionIds,
  searchQuery,
  focusSearchNonce = 0,
  onSearchChange,
  onSelectLesson,
}: SidebarProps) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const q = searchQuery.trim().toLowerCase();
  const totalCount = lessons.length;
  const doneCount = completedIds.size;

  useEffect(() => {
    if (focusSearchNonce > 0) {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    }
  }, [focusSearchNonce]);

  return (
    <aside className="sidebar" aria-label="課程章節目錄">
      <div className="sidebar-brand">
        <div className="brand-title">
          <BookOpen size={18} />
          <span>OpenBMC 101</span>
        </div>
        <div className="brand-sub">Upstream LF OpenBMC 互動實驗室</div>
        <div className="progress-summary">
          <span>
            學習進度：{doneCount} / {totalCount} 課
          </span>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${totalCount ? Math.round((doneCount / totalCount) * 100) : 0}%` }}
            />
          </div>
        </div>
      </div>

      <div className="sidebar-search">
        <Search size={14} />
        <input
          ref={searchInputRef}
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="搜尋課程、repo、D-Bus 介面或指令..."
          aria-label="搜尋課程"
        />
      </div>

      <nav className="chapter-nav">
        {chapters.map((chapter) => {
          const chMatches = lessons
            .filter((l) => l.chapterId === chapter.id)
            .map((l) => ({ lesson: l, search: matchesLessonSearch(l, searchQuery) }))
            .filter((item) => item.search.matched);

          if (chapter.phase === 1 && chMatches.length === 0 && q) {
            return null;
          }

          if (chapter.phase === 2) {
            const matchingPlanned = (chapter.plannedLessonTitles ?? []).filter((t) =>
              !q ? true : t.toLowerCase().includes(q) || chapter.title.toLowerCase().includes(q),
            );
            if (q && matchingPlanned.length === 0) return null;

            return (
              <div key={chapter.id} className="chapter-group is-planned">
                <div className="chapter-header">
                  <span>{chapter.title}</span>
                  <span className="phase-badge">Phase 2</span>
                </div>
                <div className="chapter-sub">{chapter.subtitle}</div>
                <ul className="planned-list">
                  {matchingPlanned.map((title) => (
                    <li key={title}>
                      <Lock size={12} />
                      <span>{title}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          }

          const chapterMission = getMissionByChapterId(chapter.id);
          const isMissionSolved = Boolean(chapterMission && solvedMissionIds?.has(chapterMission.id));

          return (
            <div key={chapter.id} className="chapter-group">
              <div className="chapter-header">
                <span>{chapter.title}</span>
                {isMissionSolved && (
                  <span className="sidebar-mission-badge" title="本章除錯關卡已通關">
                    <ShieldCheck size={12} />
                    <span>除錯通關</span>
                  </span>
                )}
              </div>
              <div className="chapter-sub">{chapter.subtitle}</div>
              <ul className="lesson-list">
                {chMatches.map(({ lesson, search }) => {
                  const isActive = lesson.id === activeLessonId;
                  const isDone = completedIds.has(lesson.id);
                  return (
                    <li key={lesson.id}>
                      <button
                        type="button"
                        className={`lesson-btn ${isActive ? 'is-active' : ''}`}
                        onClick={() => onSelectLesson(lesson.id)}
                      >
                        {isDone ? (
                          <CheckCircle2 size={15} className="icon-done" />
                        ) : (
                          <Circle size={15} className="icon-todo" />
                        )}
                        <span className="lesson-btn-content">
                          <span>{lesson.title}</span>
                          {search.matchHint && (
                            <span className="lesson-match-hint">{search.matchHint}</span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
