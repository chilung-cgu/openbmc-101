import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Lightbulb,
  RotateCcw,
  Terminal,
  Wrench,
} from 'lucide-react';
import type { DebugMissionSpec } from '../../types/mission';
import type { LessonSpec } from '../../types/curriculum';
import { VirtualBmcProvider, useVirtualBmc } from '../../context/VirtualBmcContext';
import { getLessonById, LESSONS } from '../../data/curriculum';
import { executeBmcShellCommand } from '../../lib/bmcShell';
import { VirtualBmcShell } from '../shell/VirtualBmcShell';
import { WorkbenchHost } from '../workbench/WorkbenchHost';
import './DebugMissionPanel.css';

interface DebugMissionPanelProps {
  mission: DebugMissionSpec;
  isSolved?: boolean;
  onMissionSolved?: (missionId: string) => void;
}

interface InnerProps {
  mission: DebugMissionSpec;
  workbenchLesson: LessonSpec;
  resetNonce: number;
  isSolvedProp?: boolean;
  onReset: () => void;
  onMissionSolved?: (missionId: string) => void;
}

const HINT_STAGE_LABELS = ['方向提示', '指令提示', '完整解法'] as const;

function DebugMissionInner({
  mission,
  workbenchLesson,
  resetNonce,
  isSolvedProp,
  onReset,
  onMissionSolved,
}: InnerProps) {
  const { state, runCommand } = useVirtualBmc();
  const [revealedHints, setRevealedHints] = useState(0);
  const [showWorkbench, setShowWorkbench] = useState(true);

  const result = mission.checkSolved(state);
  const solvedNow = result.solved;

  useEffect(() => {
    setRevealedHints(0);
  }, [mission.id, resetNonce]);

  useEffect(() => {
    if (solvedNow) {
      onMissionSolved?.(mission.id);
    }
  }, [solvedNow, mission.id, onMissionSolved]);

  return (
    <div className="mission-panel">
      <div className="mission-header-card">
        <div className="mission-header-top">
          <div>
            <div className="mission-title-row">
              <h2 className="mission-title">{mission.title}</h2>
              {(solvedNow || isSolvedProp) && (
                <span className="mission-solved-badge">
                  <Award size={14} />
                  <span>關卡修復通過</span>
                </span>
              )}
            </div>
            <p className="mission-subtitle">{mission.subtitle}</p>
          </div>

          <button type="button" className="mission-reset-btn" onClick={onReset}>
            <RotateCcw size={14} />
            <span>重置故障狀態</span>
          </button>
        </div>

        <div className="mission-symptom-banner" role="status">
          <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <span className="mission-symptom-label">故障現象：</span>
            <span>{mission.symptom}</span>
          </div>
        </div>
      </div>

      {solvedNow && (
        <div className="mission-postmortem-card" role="status">
          <div className="mission-postmortem-head">
            <span>根因復盤（Postmortem）</span>
            <span className="mission-solved-badge">
              <CheckCircle2 size={14} />
              <span>關卡修復通過</span>
            </span>
          </div>
          <p className="mission-postmortem-body">{mission.postmortem}</p>
        </div>
      )}

      <div className="mission-grid-2">
        <div className="mission-card">
          <div className="mission-card-title">
            <span>
              驗收清單（{result.passedCount} / {result.totalCount}）
            </span>
          </div>
          <ul className="mission-criteria-list">
            {result.criteria.map((c) => (
              <li
                key={c.id}
                className={`mission-criterion-item ${c.passed ? 'is-passed' : ''}`}
              >
                <span className="mission-criterion-left">
                  {c.passed ? (
                    <CheckCircle2 size={15} color="#167c5c" />
                  ) : (
                    <Circle size={15} color="#8b9ab2" />
                  )}
                  <span>{c.label}</span>
                </span>
                <span
                  className={`mission-criterion-status ${
                    c.passed ? 'is-passed' : 'is-pending'
                  }`}
                >
                  {c.passed ? '通過' : '待修復'}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mission-card">
          <div className="mission-card-title">
            <span>3 段式漸進提示</span>
            <button
              type="button"
              className="mission-hint-btn"
              onClick={() => setRevealedHints((n) => Math.min(3, n + 1))}
              disabled={revealedHints >= 3}
            >
              <Lightbulb size={13} />
              <span>顯示下一段提示 ({revealedHints}/3)</span>
            </button>
          </div>

          {revealedHints === 0 ? (
            <p className="wb-note">
              建議先用下方終端機執行查驗指令定位根因；需要引導時再逐段解鎖提示。
            </p>
          ) : (
            <div className="mission-hints-list">
              {mission.hints.slice(0, revealedHints).map((hint, idx) => (
                <div key={idx} className="mission-hint-box">
                  <span className="mission-hint-step">
                    提示 {idx + 1}（{HINT_STAGE_LABELS[idx]}）：
                  </span>
                  <span>{hint}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mission-card">
        <div className="mission-card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <Terminal size={15} />
            <span>關卡快速診斷指令</span>
          </span>
        </div>
        <div className="mission-quick-cmds">
          {mission.recommendedCommands.map((qc) => (
            <button
              key={qc.cmd}
              type="button"
              className="mission-quick-cmd-chip"
              onClick={() => runCommand(qc.cmd)}
              title={qc.cmd}
            >
              {qc.label}
            </button>
          ))}
        </div>
      </div>

      <VirtualBmcShell />

      <div className="mission-card">
        <div className="mission-workbench-header">
          <div className="mission-card-title">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <Wrench size={15} />
              <span>實機聯動儀表盤（{workbenchLesson.title}）</span>
            </span>
          </div>
          <button
            type="button"
            className="mission-workbench-toggle"
            onClick={() => setShowWorkbench((v) => !v)}
          >
            {showWorkbench ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            <span>{showWorkbench ? '收合實機儀表盤' : '展開實機儀表盤'}</span>
          </button>
        </div>

        {showWorkbench && (
          <WorkbenchHost
            key={`${workbenchLesson.id}-${resetNonce}`}
            config={workbenchLesson.workbench}
          />
        )}
      </div>
    </div>
  );
}

export function DebugMissionPanel({
  mission,
  isSolved,
  onMissionSolved,
}: DebugMissionPanelProps) {
  const [resetNonce, setResetNonce] = useState(0);

  useEffect(() => {
    setResetNonce(0);
  }, [mission.id]);

  const workbenchLesson = getLessonById(mission.workbenchLessonId) ?? LESSONS[0];

  return (
    <VirtualBmcProvider
      key={`${mission.id}-${resetNonce}`}
      lesson={workbenchLesson}
      faultPatch={mission.initialFaultPatch}
      resetNonce={resetNonce}
      commandExecutor={executeBmcShellCommand}
    >
      <DebugMissionInner
        mission={mission}
        workbenchLesson={workbenchLesson}
        resetNonce={resetNonce}
        isSolvedProp={isSolved}
        onReset={() => setResetNonce((n) => n + 1)}
        onMissionSolved={onMissionSolved}
      />
    </VirtualBmcProvider>
  );
}
