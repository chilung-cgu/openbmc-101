import { useState } from 'react';
import { ArrowRight, Play, RotateCcw } from 'lucide-react';
import type { ProtocolTraceConfig } from '../../types/curriculum';

export function ProtocolTraceWorkbench({ config }: { config: ProtocolTraceConfig }) {
  const [stepIndex, setStepIndex] = useState(0);
  const currentHop = config.hops[stepIndex] ?? config.hops[0];

  return (
    <div className="wb-stack">
      <div className="wb-toolbar">
        <div className="wb-chip-group">
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            disabled={stepIndex === 0}
          >
            上一步
          </button>
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => setStepIndex((i) => Math.min(config.hops.length - 1, i + 1))}
            disabled={stepIndex >= config.hops.length - 1}
          >
            <Play size={14} />
            <span>下一步 ({stepIndex + 1}/{config.hops.length})</span>
          </button>
          <button type="button" className="wb-action-btn" onClick={() => setStepIndex(0)}>
            <RotateCcw size={14} />
            <span>重置</span>
          </button>
        </div>
      </div>

      <div className="hop-strip">
        {config.hops.map((hop, idx) => (
          <button
            key={hop.id}
            type="button"
            className={`hop-pill ${idx === stepIndex ? 'is-active' : idx < stepIndex ? 'is-visited' : ''}`}
            onClick={() => setStepIndex(idx)}
          >
            <span>{hop.actorLabel}</span>
            <ArrowRight size={13} />
          </button>
        ))}
      </div>

      {currentHop && (
        <div className="wb-card">
          <div className="wb-card-title">
            <span>
              Hop {stepIndex + 1}：{currentHop.actorLabel} ({currentHop.protocol})
            </span>
          </div>
          <p className="wb-note">{currentHop.action}</p>
          <pre className="wb-code-block">{currentHop.payload}</pre>
        </div>
      )}
    </div>
  );
}
