import { useEffect, useRef, useState } from 'react';
import { Power, Cpu, RotateCcw, Play, Pause, StepForward } from 'lucide-react';
import type { StateTargetsConfig } from '../../types/curriculum';
import { simulateAcPowerRestore } from '../../lib/simulators';
import { useVirtualBmc } from '../../context/VirtualBmcContext';
import { computeSoftOffService } from '../../lib/virtualBmc';
import './workbench-v1.css';

function formatShortUnit(unit: string): string {
  const map: Record<string, string> = {
    'phosphor-set-host-transition-to-running@0.service': 'set-host-running@0',
    'phosphor-set-chassis-transition-to-off@0.service': 'set-chassis-off@0',
    'phosphor-reset-sensor-states@0.service': 'reset-sensor-states@0',
    'phosphor-discover-system-state@0.service': 'discover-system-state@0',
  };
  return map[unit] ?? unit.replace(/\.service$|\.target$/, '');
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function StateTargetsWorkbench({ config: _config }: { config: StateTargetsConfig }) {
  const { state, dispatch } = useVirtualBmc();
  const policy = state.powerPolicy;
  const targetCount = state.activeTargets.length;
  const [playIndex, setPlayIndex] = useState<number>(Math.max(0, targetCount - 1));
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const pendingAutoPlayRef = useRef<boolean>(false);

  // Sync playIndex on activeTargets updates, preserving requested auto-play animations
  useEffect(() => {
    if (pendingAutoPlayRef.current) {
      pendingAutoPlayRef.current = false;
      setPlayIndex(0);
      setIsPlaying(state.activeTargets.length > 1);
      return;
    }
    setPlayIndex(Math.max(0, state.activeTargets.length - 1));
    setIsPlaying(false);
  }, [state.activeTargets]);

  useEffect(() => {
    if (!isPlaying || targetCount <= 1) return;
    const id = setInterval(() => {
      setPlayIndex((prev) => {
        if (prev >= targetCount - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 750);
    return () => clearInterval(id);
  }, [isPlaying, targetCount]);

  const runAction = (action: 'PowerOn' | 'GracefulShutdown' | 'ForceOff' | 'HostQuiesce') => {
    if (!prefersReducedMotion()) {
      pendingAutoPlayRef.current = true;
    }
    dispatch({ type: 'TRIGGER_HOST_TRANSITION', action });
  };

  const runApr = () => {
    const next = simulateAcPowerRestore(policy, state.lastHostRunning);
    const softOffSvc = computeSoftOffService(state);
    const targets = next.activeTargets.map((t) => (t === 'pldmSoftPowerOff.service' ? softOffSvc : t));
    if (!prefersReducedMotion() && targets.length > 1) {
      pendingAutoPlayRef.current = true;
    }
    dispatch({
      type: 'PATCH_STATE',
      patch: {
        chassisState: next.chassisState,
        hostState: next.hostState,
        lastHostRunning: next.hostState === 'Running',
        activeTargets: targets,
        stateDescription: next.description,
        journalLines: [
          ...state.journalLines.slice(-14),
          `phosphor-discover-system-state: APR (${policy}) -> CurrentHostState=${next.hostState}`,
        ],
      },
    });
  };

  const toggleSoftOffPriority = () => {
    const nextInstalled = !state.pldmSoftOffInstalled;
    dispatch({ type: 'SET_PLDM_SOFTOFF_INSTALLED', installed: nextInstalled });
    const hasSoftOff =
      state.activeTargets.includes('pldmSoftPowerOff.service') ||
      state.activeTargets.includes('xyz.openbmc_project.Ipmi.Internal.SoftPowerOff.service');
    if (hasSoftOff) {
      const replacement = nextInstalled
        ? 'pldmSoftPowerOff.service'
        : 'xyz.openbmc_project.Ipmi.Internal.SoftPowerOff.service';
      dispatch({
        type: 'PATCH_STATE',
        patch: {
          activeTargets: state.activeTargets.map((t) =>
            t === 'pldmSoftPowerOff.service' ||
            t === 'xyz.openbmc_project.Ipmi.Internal.SoftPowerOff.service'
              ? replacement
              : t,
          ),
        },
      });
    }
  };

  const isChassisOn = state.chassisState === 'On';
  const isHostRunning = state.hostState === 'Running';
  const isQuiesced = state.hostState === 'Quiesced';
  const softOffSvc = computeSoftOffService(state);
  const isSoftOff =
    state.activeTargets.includes('pldmSoftPowerOff.service') ||
    state.activeTargets.includes('xyz.openbmc_project.Ipmi.Internal.SoftPowerOff.service');
  const lastTarget = state.activeTargets[state.activeTargets.length - 1] ?? 'Done';
  const currentUnit = state.activeTargets[playIndex] ?? lastTarget;

  return (
    <div className="wb-stack">
      <div className="wb-toolbar">
        <div className="wb-chip-group">
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => runAction('PowerOn')}
          >
            <Power size={14} />
            <span>On (開機)</span>
          </button>
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => runAction('GracefulShutdown')}
          >
            <span>GracefulShutdown</span>
          </button>
          <button
            type="button"
            className="wb-action-btn is-danger"
            onClick={() => runAction('ForceOff')}
          >
            <span>ForceOff</span>
          </button>
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => runAction('HostQuiesce')}
          >
            <span>模擬 Host Quiesce</span>
          </button>
        </div>

        <div className="wb-chip-group">
          {(['AlwaysOn', 'AlwaysOff', 'Restore'] as const).map((pol) => (
            <button
              key={pol}
              type="button"
              className={`wb-toggle ${policy === pol ? 'is-active' : ''}`}
              onClick={() => dispatch({ type: 'SET_POWER_POLICY', policy: pol })}
            >
              Policy: {pol}
            </button>
          ))}
          <button type="button" className="wb-action-btn" onClick={runApr}>
            <RotateCcw size={14} />
            <span>模擬 AC 斷電恢復 (APR)</span>
          </button>
        </div>
      </div>

      {/* Timeline Playback + PLDM/IPMI SoftOff Priority */}
      <div className="wb-timeline-bar">
        <div className="wb-chip-group">
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => {
              if (playIndex >= targetCount - 1) {
                setPlayIndex(0);
              }
              setIsPlaying((p) => !p);
            }}
            disabled={targetCount <= 1}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            <span>{isPlaying ? '暫停' : '逐步播放'}</span>
          </button>
          <button
            type="button"
            className="wb-toggle"
            onClick={() => setPlayIndex((i) => Math.min(targetCount - 1, i + 1))}
            disabled={playIndex >= targetCount - 1}
          >
            <StepForward size={14} />
            <span>單步推進</span>
          </button>
          <button
            type="button"
            className="wb-toggle"
            onClick={() => {
              setIsPlaying(false);
              setPlayIndex(0);
            }}
          >
            <RotateCcw size={14} />
            <span>重播</span>
          </button>
        </div>

        <div className="wb-chip-group">
          <button
            type="button"
            className={`wb-toggle ${state.pldmSoftOffInstalled ? 'is-active' : ''}`}
            onClick={toggleSoftOffPriority}
          >
            pldmSoftPowerOff.service：{state.pldmSoftOffInstalled ? '已安裝 → 優先走 PLDM' : '已移除 → 退回 IPMI'}
          </button>
        </div>

        <span className="wb-timeline-meta">
          執行節點 {playIndex + 1}/{Math.max(1, targetCount)}：{formatShortUnit(currentUnit)}
        </span>
      </div>

      {isSoftOff && (
        <div className="wb-status-banner is-ok">
          <span>
            軟關機優先序：<code>ConditionPathExists=!/lib/systemd/system/pldmSoftPowerOff.service</code> → 目前採用{' '}
            <code>{softOffSvc}</code>
          </span>
        </div>
      )}

      <div className="lab-mat">
        <svg
          viewBox="0 0 740 236"
          className="lab-svg"
          role="img"
          aria-label="State Manager 三層狀態機與 systemd target 編排圖"
        >
          <defs>
            <marker
              id="state-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#1f5ea8" />
            </marker>
          </defs>

          {/* 3-Layer State Pods (Top Row) */}
          <rect x="28" y="24" width="204" height="66" rx="10" fill="#e4f4ee" stroke="#167c5c" strokeWidth="2" />
          <text x="130" y="47" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
            1. BMC State
          </text>
          <text x="130" y="65" textAnchor="middle" fontSize="12" fontWeight="800" fill="#167c5c">
            Ready (常駐運作)
          </text>

          <rect
            x="268"
            y="24"
            width="204"
            height="66"
            rx="10"
            fill={isChassisOn ? '#e7f0fc' : '#f0ece4'}
            stroke={isChassisOn ? '#1f5ea8' : '#b7a585'}
            strokeWidth="2"
          />
          <text x="370" y="47" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
            2. Chassis PowerState
          </text>
          <text
            x="370"
            y="65"
            textAnchor="middle"
            fontSize="12"
            fontWeight="800"
            fill={isChassisOn ? '#1f5ea8' : '#55637d'}
          >
            {state.chassisState}
          </text>

          <rect
            x="508"
            y="24"
            width="204"
            height="66"
            rx="10"
            fill={isQuiesced ? '#fbeaea' : isHostRunning ? '#e4f4ee' : '#f0ece4'}
            stroke={isQuiesced ? '#b23434' : isHostRunning ? '#167c5c' : '#b7a585'}
            strokeWidth="2"
          />
          <text x="610" y="47" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
            3. CurrentHostState
          </text>
          <text
            x="610"
            y="65"
            textAnchor="middle"
            fontSize="12"
            fontWeight="800"
            fill={isQuiesced ? '#b23434' : isHostRunning ? '#167c5c' : '#55637d'}
          >
            {state.hostState}
          </text>

          <path d="M 232 57 L 262 57" stroke="#1f5ea8" strokeWidth="2" markerEnd="url(#state-arrow)" />
          <path d="M 472 57 L 502 57" stroke="#1f5ea8" strokeWidth="2" markerEnd="url(#state-arrow)" />

          {/* systemd Target Chain (Bottom Row) */}
          <rect
            x="28"
            y="128"
            width="210"
            height="78"
            rx="10"
            fill="#24304a"
            stroke={playIndex === 0 ? '#8ce9b5' : '#4d5f7d'}
            strokeWidth={playIndex === 0 ? 2.6 : 1.8}
          />
          <text x="133" y="153" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#a8c3ea">
            Chassis Target
          </text>
          <text x="133" y="175" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fffdf8">
            {isChassisOn ? 'obmc-chassis-poweron@0.target' : 'obmc-chassis-poweroff@0.target'}
          </text>

          <path d="M 238 167 L 274 167" stroke="#1f5ea8" strokeWidth="2.4" markerEnd="url(#state-arrow)" />
          <circle cx="256" cy="167" r="4" fill="#1f5ea8" className="pulse-dot" />

          <rect
            x="280"
            y="128"
            width="206"
            height="78"
            rx="10"
            fill={isQuiesced ? '#612222' : '#24304a'}
            stroke={playIndex > 0 && playIndex < targetCount - 1 ? '#8ce9b5' : isQuiesced ? '#fca5a5' : '#4d5f7d'}
            strokeWidth={playIndex > 0 && playIndex < targetCount - 1 ? 2.6 : 1.8}
          />
          <text x="383" y="153" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#a8c3ea">
            Host Target
          </text>
          <text x="383" y="175" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fffdf8">
            {isQuiesced
              ? 'obmc-host-quiesce@0.target'
              : isHostRunning
                ? 'obmc-host-start@0.target'
                : 'obmc-host-stop@0.target'}
          </text>

          <path d="M 486 167 L 522 167" stroke="#167c5c" strokeWidth="2.4" markerEnd="url(#state-arrow)" />

          <rect
            x="528"
            y="128"
            width="184"
            height="78"
            rx="10"
            fill={isSoftOff ? '#1d5444' : isQuiesced ? '#612222' : '#2e3c54'}
            stroke={playIndex === targetCount - 1 ? '#8ce9b5' : isSoftOff ? '#4fd1a5' : '#4d5f7d'}
            strokeWidth={playIndex === targetCount - 1 ? 2.6 : 1.8}
          />
          <text x="620" y="153" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#c6d3e6">
            {isSoftOff ? 'Soft Power Off' : isQuiesced ? '保護措施' : '終點節點'}
          </text>
          <text x="620" y="175" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#fffdf8">
            {isSoftOff
              ? softOffSvc === 'pldmSoftPowerOff.service'
                ? 'pldmSoftPowerOff.service'
                : 'Ipmi.SoftPowerOff.service'
              : isQuiesced
                ? 'reset-sensor-states@0'
                : formatShortUnit(lastTarget)}
          </text>
        </svg>
      </div>

      <div className="wb-grid-2">
        <div className="wb-card">
          <div className="wb-card-title">
            <Cpu size={16} />
            <span>State Manager 三層狀態（Policy = {policy}）</span>
          </div>
          <div className="wb-kv-list">
            <div className="wb-kv">
              <span>BMC State</span>
              <code>Ready</code>
            </div>
            <div className="wb-kv">
              <span>Chassis PowerState</span>
              <code>{state.chassisState}</code>
            </div>
            <div className="wb-kv">
              <span>CurrentHostState</span>
              <code>{state.hostState}</code>
            </div>
          </div>
          <p className="wb-note">{state.stateDescription}</p>
        </div>

        <div className="wb-card">
          <div className="wb-card-title">
            <span>systemd Target 串聯順序</span>
          </div>
          <ol className="wb-step-trace">
            {state.activeTargets.map((target, idx) => (
              <li
                key={target}
                className={idx === playIndex ? 'is-current' : idx < playIndex ? 'is-pass' : ''}
              >
                <code>{target}</code>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
