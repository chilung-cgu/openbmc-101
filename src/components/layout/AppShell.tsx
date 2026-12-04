import { useCallback, useEffect, useState } from 'react';
import {
  Sliders,
  Network,
  Terminal,
  Bug,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ListTree,
  X,
} from 'lucide-react';
import { CHAPTERS, LESSONS } from '../../data/curriculum';
import { DEBUG_MISSIONS, getMissionByChapterId } from '../../data/missions';
import { VirtualBmcProvider } from '../../context/VirtualBmcContext';
import { executeBmcShellCommand } from '../../lib/bmcShell';
import { Sidebar } from './Sidebar';
import { LessonGuide } from './LessonGuide';
import { WorkbenchHost } from '../workbench/WorkbenchHost';
import { VirtualBmcShell } from '../shell/VirtualBmcShell';
import { CrossRepoGraph } from '../diagrams/CrossRepoGraph';
import { UpstreamRefPanel } from '../upstream/UpstreamRefPanel';
import { DebugMissionPanel } from '../missions/DebugMissionPanel';

type StageTab = 'workbench' | 'graph' | 'upstream' | 'mission';

export function AppShell() {
  const [activeLessonId, setActiveLessonId] = useState<string>(LESSONS[0].id);
  const [activeTab, setActiveTab] = useState<StageTab>('workbench');
  const [completedIds, setCompletedIds] = useState<Set<string>>(() => new Set());
  const [solvedMissionIds, setSolvedMissionIds] = useState<Set<string>>(() => new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [shellExpanded, setShellExpanded] = useState(true);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const activeIndex = Math.max(
    0,
    LESSONS.findIndex((l) => l.id === activeLessonId),
  );
  const lesson = LESSONS[activeIndex] ?? LESSONS[0];
  const chapter = CHAPTERS.find((c) => c.id === lesson.chapterId);
  const chapterMission = getMissionByChapterId(lesson.chapterId);

  const selectLesson = (id: string) => {
    setActiveLessonId(id);
    setActiveTab('workbench');
    setDrawerOpen(false);
  };

  const markMissionSolved = useCallback((missionId: string) => {
    setSolvedMissionIds((prev) => {
      if (prev.has(missionId)) return prev;
      const next = new Set(prev);
      next.add(missionId);
      return next;
    });
  }, []);

  const toggleComplete = () => {
    setCompletedIds((prev) => {
      const next = new Set(prev);
      if (next.has(lesson.id)) {
        next.delete(lesson.id);
      } else {
        next.add(lesson.id);
      }
      return next;
    });
  };

  return (
    <div className="app-shell-v2">
      <header className="top-nav-bar">
        <div className="top-nav-left">
          <div className="brand-inline">
            <BookOpen size={18} />
            <strong>OpenBMC 101</strong>
          </div>
          <button
            type="button"
            className="drawer-toggle-btn"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-expanded={drawerOpen}
            aria-label="切換章節目錄"
          >
            <ListTree size={15} />
            <span>章節目錄</span>
            <span className="progress-pill">
              {completedIds.size}/{LESSONS.length}
            </span>
          </button>
          <span className="mission-counter-pill" aria-label="故障除錯關卡進度">
            除錯關卡 {solvedMissionIds.size}/{DEBUG_MISSIONS.length}
          </span>
        </div>

        <div className="top-nav-right">
          <button
            type="button"
            className="nav-mini-btn"
            onClick={() => activeIndex > 0 && selectLesson(LESSONS[activeIndex - 1].id)}
            disabled={activeIndex === 0}
            aria-label="上一課"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="lesson-counter">
            {activeIndex + 1} / {LESSONS.length}
          </span>
          <button
            type="button"
            className="nav-mini-btn"
            onClick={() =>
              activeIndex < LESSONS.length - 1 && selectLesson(LESSONS[activeIndex + 1].id)
            }
            disabled={activeIndex >= LESSONS.length - 1}
            aria-label="下一課"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </header>

      {drawerOpen && (
        <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="drawer-close-btn"
              onClick={() => setDrawerOpen(false)}
              aria-label="關閉目錄"
            >
              <X size={16} />
            </button>
            <Sidebar
              chapters={CHAPTERS}
              lessons={LESSONS}
              activeLessonId={lesson.id}
              completedIds={completedIds}
              solvedMissionIds={solvedMissionIds}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onSelectLesson={selectLesson}
            />
          </div>
        </div>
      )}

      <main className="main-area">
        <div className="lesson-header-band">
          <div className="breadcrumb">{chapter?.title}</div>
          <h1 className="lesson-title">{lesson.title}</h1>
          <p className="lesson-subtitle">{lesson.subtitle}</p>
        </div>

        <VirtualBmcProvider
          key={lesson.id}
          lesson={lesson}
          commandExecutor={executeBmcShellCommand}
        >
          <div className="lesson-workspace">
            <section className="stage-pane" aria-label="互動舞台">
              <div className="stage-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'workbench'}
                  className={`stage-tab ${activeTab === 'workbench' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('workbench')}
                >
                  <Sliders size={15} />
                  <span>互動模擬工作台</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'graph'}
                  className={`stage-tab ${activeTab === 'graph' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('graph')}
                >
                  <Network size={15} />
                  <span>跨 Repo 互動圖</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'upstream'}
                  className={`stage-tab ${activeTab === 'upstream' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('upstream')}
                >
                  <Terminal size={15} />
                  <span>上游 Recipe 與實機指令</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'mission'}
                  className={`stage-tab ${activeTab === 'mission' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('mission')}
                >
                  <Bug size={15} />
                  <span>故障除錯關卡</span>
                </button>
              </div>

              <div className="stage-body">
                {activeTab === 'workbench' && (
                  <div className="wb-stack">
                    <WorkbenchHost key={lesson.id} config={lesson.workbench} />
                    <div className="wb-toolbar">
                      <button
                        type="button"
                        className={`wb-toggle ${shellExpanded ? 'is-active' : ''}`}
                        onClick={() => setShellExpanded((v) => !v)}
                        aria-expanded={shellExpanded}
                      >
                        <Terminal size={14} />
                        <span>{shellExpanded ? '收合虛擬 BMC Shell' : '展開虛擬 BMC Shell'}</span>
                      </button>
                    </div>
                    {shellExpanded && <VirtualBmcShell />}
                  </div>
                )}
                {activeTab === 'graph' && (
                  <CrossRepoGraph
                    key={lesson.id}
                    involvedRepoIds={lesson.crossRepoGraph.involvedRepoIds}
                    edges={lesson.crossRepoGraph.edges}
                  />
                )}
                {activeTab === 'upstream' && <UpstreamRefPanel key={lesson.id} lesson={lesson} />}
                {activeTab === 'mission' && chapterMission && (
                  <DebugMissionPanel
                    key={chapterMission.id}
                    mission={chapterMission}
                    isSolved={solvedMissionIds.has(chapterMission.id)}
                    onMissionSolved={markMissionSolved}
                  />
                )}
              </div>
            </section>

            <LessonGuide
              key={lesson.id}
              lesson={lesson}
              isCompleted={completedIds.has(lesson.id)}
              onToggleComplete={toggleComplete}
              hasPrev={activeIndex > 0}
              hasNext={activeIndex < LESSONS.length - 1}
              onPrev={() => activeIndex > 0 && selectLesson(LESSONS[activeIndex - 1].id)}
              onNext={() =>
                activeIndex < LESSONS.length - 1 && selectLesson(LESSONS[activeIndex + 1].id)
              }
            />
          </div>
        </VirtualBmcProvider>
      </main>
    </div>
  );
}
