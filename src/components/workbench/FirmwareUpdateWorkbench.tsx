import { useState } from 'react';
import { UploadCloud, RotateCcw } from 'lucide-react';
import type { FwUpdateConfig } from '../../types/curriculum';
import { advanceFirmwareUpdate, type FirmwareStepState } from '../../lib/simulators';

export function FirmwareUpdateWorkbench({ config }: { config: FwUpdateConfig }) {
  const [applyTime, setApplyTime] = useState<'Immediate' | 'OnReset'>(config.defaultApplyTime);
  const [state, setState] = useState<FirmwareStepState>({
    stage: 'Idle',
    activeSide: config.initialActiveSide,
    standbySide: config.initialActiveSide === 'a' ? 'b' : 'a',
    activation: 'NotReady',
    progress: 0,
    logLine: '待命中：點擊「推進更新步驟」模擬一次雙映像韌體更新',
  });

  return (
    <div className="wb-stack">
      <div className="wb-toolbar">
        <div className="wb-chip-group">
          <button
            type="button"
            className={`wb-toggle ${applyTime === 'Immediate' ? 'is-active' : ''}`}
            onClick={() => setApplyTime('Immediate')}
          >
            ApplyTime: Immediate
          </button>
          <button
            type="button"
            className={`wb-toggle ${applyTime === 'OnReset' ? 'is-active' : ''}`}
            onClick={() => setApplyTime('OnReset')}
          >
            ApplyTime: OnReset
          </button>
        </div>

        <div className="wb-chip-group">
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => setState((prev) => advanceFirmwareUpdate(prev, applyTime))}
          >
            <UploadCloud size={14} />
            <span>{state.stage === 'Rebooted' ? '重置流程' : '推進更新步驟'}</span>
          </button>
          <button
            type="button"
            className="wb-action-btn"
            onClick={() =>
              setState({
                stage: 'Idle',
                activeSide: config.initialActiveSide,
                standbySide: config.initialActiveSide === 'a' ? 'b' : 'a',
                activation: 'NotReady',
                progress: 0,
                logLine: '已重置為初始狀態',
              })
            }
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      <div className="wb-card">
        <div className="wb-card-title">
          <span>
            雙映像更新進度：{state.stage} ({state.progress}%) · Active Side = {state.activeSide}
          </span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${state.progress}%` }} />
        </div>
        <div className="wb-kv-list" style={{ marginTop: '0.75rem' }}>
          <div className="wb-kv">
            <span>D-Bus Activation</span>
            <code>{state.activation}</code>
          </div>
          <div className="wb-kv">
            <span>當前動作紀錄</span>
            <code>{state.logLine}</code>
          </div>
        </div>
      </div>
    </div>
  );
}
