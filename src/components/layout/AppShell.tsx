import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  Sliders,
  Network,
  Terminal,
  Bug,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ListTree,
  Compass,
  Link2,
  Check,
  X,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import { CHAPTERS, LESSONS } from '../../data/curriculum';
import { DEBUG_MISSIONS, getMissionByChapterId } from '../../data/missions';
import { VirtualBmcProvider } from '../../context/VirtualBmcContext';
import { executeBmcShellCommand } from '../../lib/bmcShell';
import { formatAppHash, parseAppHash, type StageTab } from '../../lib/urlHash';
import { Sidebar } from './Sidebar';
import { LessonGuide } from './LessonGuide';
import { WorkbenchHost } from '../workbench/WorkbenchHost';
import { VirtualBmcShell } from '../shell/VirtualBmcShell';
import { UpstreamRefPanel } from '../upstream/UpstreamRefPanel';
import { DebugMissionPanel } from '../missions/DebugMissionPanel';

const LazyCrossRepoGraph = lazy(() =>
  import('../diagrams/CrossRepoGraph').then((m) => ({ default: m.CrossRepoGraph })),
);
const LazySystemOverviewMap = lazy(() =>
  import('../diagrams/SystemOverviewMap').then((m) => ({ default: m.SystemOverviewMap })),
);

const VALID_LESSON_IDS = new Set(LESSONS.map((l) => l.id));

export function AppShell() {
  const initialRoute =
    typeof window !== 'undefined'
      ? parseAppHash(window.location.hash, VALID_LESSON_IDS)
      : { view: 'lesson' as const, tab: 'workbench' as const };

  const [activeLessonId, setActiveLessonId] = useState<string>(
    initialRoute.lessonId ?? LESSONS[0].id,
  );
  const [activeTab, setActiveTab] = useState<StageTab>(initialRoute.tab);
  const [showOverviewMap, setShowOverviewMap] = useState<boolean>(initialRoute.view === 'map');
  const [copiedLink, setCopiedLink] = useState(false);
  const [completedIds, setCompletedIds] = useState<Set<string>>(() => new Set());
  const [solvedMissionIds, setSolvedMissionIds] = useState<Set<string>>(() => new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [focusSearchNonce, setFocusSearchNonce] = useState(0);
  const [shellExpanded, setShellExpanded] = useState(true);
  const [wideStage, setWideStage] = useState(false);

  // Sync URL hash for deep-link sharing and refresh persistence (zero localStorage)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextHash = formatAppHash({ showOverviewMap, lessonId: activeLessonId, tab: activeTab });
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash);
    }
  }, [showOverviewMap, activeLessonId, activeTab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => {
      const parsed = parseAppHash(window.location.hash, VALID_LESSON_IDS);
      setShowOverviewMap(parsed.view === 'map');
      if (parsed.lessonId) {
        setActiveLessonId(parsed.lessonId);
      }
      setActiveTab(parsed.tab);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setDrawerOpen(true);
        setFocusSearchNonce((n) => n + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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
    setShowOverviewMap(false);
    setDrawerOpen(false);
  };

  const handleCopyShareLink = async () => {
    try {
      if (typeof window === 'undefined' || !navigator.clipboard?.writeText) return;
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1500);
    } catch {
      // Ignore clipboard failures quietly without alert()
    }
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
            <kbd className="nav-kbd">Ctrl+K</kbd>
            <span className="progress-pill">
              {completedIds.size}/{LESSONS.length}
            </span>
          </button>
          <span className="mission-counter-pill" aria-label="故障除錯關卡進度">
            除錯關卡 {solvedMissionIds.size}/{DEBUG_MISSIONS.length}
          </span>
          <button
            type="button"
            className={`nav-pill-btn ${showOverviewMap ? 'is-active' : ''}`}
            onClick={() => setShowOverviewMap((v) => !v)}
            aria-pressed={showOverviewMap}
          >
            <Compass size={14} />
            <span>15-Repo 總覽地圖</span>
          </button>
        </div>

        <div className="top-nav-right">
          <button
            type="button"
            className="nav-pill-btn"
            onClick={handleCopyShareLink}
            aria-label="複製本課連結"
          >
            {copiedLink ? <Check size={14} /> : <Link2 size={14} />}
            <span>{copiedLink ? '已複製連結' : '複製本課連結'}</span>
          </button>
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
              focusSearchNonce={focusSearchNonce}
              onSearchChange={setSearchQuery}
              onSelectLesson={selectLesson}
            />
          </div>
        </div>
      )}

      <main className="main-area">
        {showOverviewMap ? (
          <Suspense fallback={<div className="cross-repo-flow-loading">載入全系統 15-Repo 互動地圖中…</div>}>
            <LazySystemOverviewMap
              activeLessonId={lesson.id}
              onJumpToLesson={selectLesson}
              onClose={() => setShowOverviewMap(false)}
            />
          </Suspense>
        ) : (
          <>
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
              <div className={wideStage ? 'lesson-workspace is-wide-stage' : 'lesson-workspace'}>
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
                    <button
                      type="button"
                      className={`stage-tab stage-tab-wide ${wideStage ? 'is-active' : ''}`}
                      onClick={() => setWideStage((v) => !v)}
                      aria-pressed={wideStage}
                    >
                      {wideStage ? <PanelRightOpen size={15} /> : <PanelRightClose size={15} />}
                      <span>{wideStage ? '顯示右側導讀' : '寬螢幕舞台'}</span>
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
                      <Suspense
                        fallback={
                          <div className="cross-repo-flow-loading">載入互動架構圖引擎中…</div>
                        }
                      >
                        <LazyCrossRepoGraph
                          key={lesson.id}
                          involvedRepoIds={lesson.crossRepoGraph.involvedRepoIds}
                          edges={lesson.crossRepoGraph.edges}
                        />
                      </Suspense>
                    )}
                    {activeTab === 'upstream' && (
                      <UpstreamRefPanel
                        key={lesson.id}
                        lesson={lesson}
                        onRunInShell={() => {
                          setShellExpanded(true);
                          setActiveTab('workbench');
                        }}
                      />
                    )}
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

                {!wideStage && (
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
                )}
              </div>
            </VirtualBmcProvider>
          </>
        )}
      </main>
    </div>
  );
}
