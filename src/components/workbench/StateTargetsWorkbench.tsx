import { useState } from 'react';
import { Power, Cpu } from 'lucide-react';
import type { StateTargetsConfig } from '../../types/curriculum';
import { computeStateTransition, type StateTransitionResult } from '../../lib/simulators';

export function StateTargetsWorkbench({ config }: { config: StateTargetsConfig }) {
  const [state, setState] = useState<StateTransitionResult>(() =>
    computeStateTransition(config.initialHostState === 'Running' ? 'PowerOn' : 'ForceOff'),
  );

  return (
    <div className="wb-stack">
      <div className="wb-toolbar">
        <div className="wb-chip-group">
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => setState(computeStateTransition('PowerOn'))}
          >
            <Power size={14} />
            <span>On (開機)</span>
          </button>
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => setState(computeStateTransition('GracefulShutdown'))}
          >
            <span>GracefulShutdown</span>
          </button>
          <button
            type="button"
            className="wb-action-btn is-danger"
            onClick={() => setState(computeStateTransition('ForceOff'))}
          >
            <span>ForceOff</span>
          </button>
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => setState(computeStateTransition('HostQuiesce'))}
          >
            <span>模擬 Host Quiesce</span>
          </button>
        </div>
      </div>

      <div className="wb-grid-2">
        <div className="wb-card">
          <div className="wb-card-title">
            <Cpu size={16} />
            <span>State Manager 三層狀態</span>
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
          <p className="wb-note">{state.description}</p>
        </div>

        <div className="wb-card">
          <div className="wb-card-title">
            <span>systemd Target 串聯順序</span>
          </div>
          <ol className="wb-step-trace">
            {state.activeTargets.map((target) => (
              <li key={target} className="is-pass">
                <code>{target}</code>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
