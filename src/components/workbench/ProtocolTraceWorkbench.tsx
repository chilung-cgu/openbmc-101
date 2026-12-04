import { useState } from 'react';
import { ArrowRight, Play, RotateCcw } from 'lucide-react';
import type { ProtocolTraceConfig } from '../../types/curriculum';

export function ProtocolTraceWorkbench({ config }: { config: ProtocolTraceConfig }) {
  const [stepIndex, setStepIndex] = useState(0);
  const currentHop = config.hops[stepIndex] ?? config.hops[0];

  const hopCount = Math.max(1, config.hops.length);
  const boxWidth = Math.min(148, Math.floor((680 - (hopCount - 1) * 26) / hopCount));
  const totalWidth = hopCount * boxWidth + (hopCount - 1) * 26;
  const startX = Math.max(20, Math.floor((740 - totalWidth) / 2));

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
            <span>
              下一步 ({stepIndex + 1}/{config.hops.length})
            </span>
          </button>
          <button type="button" className="wb-action-btn" onClick={() => setStepIndex(0)}>
            <RotateCcw size={14} />
            <span>重置</span>
          </button>
        </div>
      </div>

      <div className="lab-mat">
        <svg
          viewBox="0 0 740 186"
          className="lab-svg"
          role="img"
          aria-label="跨儲存庫協定封包傳遞時序圖"
        >
          <defs>
            <marker
              id="proto-arrow"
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

          {/* Bus Backbone */}
          <line x1="32" y1="142" x2="708" y2="142" stroke="#d5c6ab" strokeWidth="3" strokeLinecap="round" />
          <text x="370" y="166" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#55637d">
            協定傳輸匯流排：{currentHop?.protocol ?? 'D-Bus / MCTP'}
          </text>

          {config.hops.map((hop, idx) => {
            const x = startX + idx * (boxWidth + 26);
            const cx = x + boxWidth / 2;
            const isActive = idx === stepIndex;
            const isVisited = idx < stepIndex;

            return (
              <g key={hop.id} onClick={() => setStepIndex(idx)} style={{ cursor: 'pointer' }}>
                {idx < hopCount - 1 && (
                  <>
                    <line
                      x1={x + boxWidth}
                      y1="66"
                      x2={x + boxWidth + 22}
                      y2="66"
                      stroke={isVisited || isActive ? '#1f5ea8' : '#c7b8a1'}
                      strokeWidth="2.2"
                      markerEnd="url(#proto-arrow)"
                    />
                    {isActive && (
                      <circle cx={x + boxWidth + 11} cy="66" r="4" fill="#167c5c" className="pulse-dot" />
                    )}
                  </>
                )}

                {/* Vertical drop to bus */}
                <line
                  x1={cx}
                  y1="102"
                  x2={cx}
                  y2="142"
                  stroke={isActive ? '#1f5ea8' : '#d5c6ab'}
                  strokeWidth={isActive ? 2.2 : 1.3}
                  strokeDasharray={isActive ? undefined : '3 3'}
                />
                {isActive && <circle cx={cx} cy="142" r="5" fill="#1f5ea8" className="pulse-dot" />}

                <rect
                  x={x}
                  y="28"
                  width={boxWidth}
                  height="74"
                  rx="10"
                  fill={isActive ? '#24304a' : isVisited ? '#e4f4ee' : '#fffdf8'}
                  stroke={isActive ? '#1f5ea8' : isVisited ? '#167c5c' : '#c7b8a1'}
                  strokeWidth={isActive ? 2.4 : 1.5}
                />
                <text
                  x={cx}
                  y="56"
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill={isActive ? '#fffdf8' : '#24304a'}
                >
                  {hop.actorLabel.length > 16 ? `${hop.actorLabel.slice(0, 15)}…` : hop.actorLabel}
                </text>
                <text
                  x={cx}
                  y="78"
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill={isActive ? '#8ce9b5' : isVisited ? '#167c5c' : '#55637d'}
                >
                  {hop.protocol.length > 18 ? `${hop.protocol.slice(0, 17)}…` : hop.protocol}
                </text>
              </g>
            );
          })}
        </svg>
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
