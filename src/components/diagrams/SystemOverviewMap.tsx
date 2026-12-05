import { useState } from 'react';
import { ArrowLeft, Compass } from 'lucide-react';
import type { CoreRepoId } from '../../types/curriculum';
import { ALL_CORE_REPO_IDS, SYSTEM_OVERVIEW_EDGES } from '../../data/systemGraph';
import { CORE_REPOS } from '../../data/repos';
import { LESSONS } from '../../data/curriculum';
import { CrossRepoGraph } from './CrossRepoGraph';

interface SystemOverviewMapProps {
  activeLessonId: string;
  onJumpToLesson: (lessonId: string) => void;
  onClose: () => void;
}

export function SystemOverviewMap({
  activeLessonId,
  onJumpToLesson,
  onClose,
}: SystemOverviewMapProps) {
  const [selectedRepoId, setSelectedRepoId] = useState<CoreRepoId>('phosphor-objmgr');

  const selectedRepo = CORE_REPOS[selectedRepoId] ?? CORE_REPOS.openbmc;
  const relatedLessons = LESSONS.filter((lesson) =>
    lesson.crossRepoGraph.involvedRepoIds.includes(selectedRepoId),
  );

  return (
    <div className="wb-stack">
      <div className="wb-card">
        <div className="wb-card-title">
          <Compass size={17} />
          <span>全系統 15-Repo 互動總覽地圖（點擊任意儲存庫檢視上下游相依與對應課程）</span>
          <button
            type="button"
            className="nav-pill-btn"
            style={{ marginLeft: 'auto' }}
            onClick={onClose}
          >
            <ArrowLeft size={14} />
            <span>返回課程</span>
          </button>
        </div>
        <p className="wb-note">
          此總覽將 OpenBMC 四個架構層級（對外介面與 Host 通道 → 核心 Daemon → D-Bus 溝通中樞 → 建置與底層 BSP）共 15 個上游核心儲存庫整合於同一張拓撲畫布。
        </p>
      </div>

      <CrossRepoGraph
        involvedRepoIds={ALL_CORE_REPO_IDS}
        edges={SYSTEM_OVERVIEW_EDGES}
        variant="overview"
        onSelectRepoChange={setSelectedRepoId}
      />

      <div className="wb-card">
        <div className="wb-card-title">
          <span>
            相關課程一鍵跳轉 — {selectedRepo.name}（共 {relatedLessons.length} 課涉及此儲存庫）
          </span>
        </div>
        <div className="overview-jump-grid">
          {relatedLessons.map((lesson) => (
            <button
              key={lesson.id}
              type="button"
              className="overview-jump-btn"
              onClick={() => onJumpToLesson(lesson.id)}
            >
              <span className="overview-jump-title">
                {lesson.title}
                {lesson.id === activeLessonId ? '（目前所在）' : ''}
              </span>
              <span className="overview-jump-sub">{lesson.subtitle}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
