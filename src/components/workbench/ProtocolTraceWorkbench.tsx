import { useEffect, useState } from 'react';
import { ArrowRight, Pause, Play, RotateCcw, ShieldAlert } from 'lucide-react';
import type { ProtocolTraceConfig } from '../../types/curriculum';
import { estimateTextWidth } from '../../lib/textMetrics';
import { useVirtualBmc } from '../../context/VirtualBmcContext';
import './workbench-v1.css';

function fitBoxLabel(text: string, fontSize: number, maxWidth: number): string[] {
  if (estimateTextWidth(text, fontSize) <= maxWidth) {
    return [text];
  }
  const mid = Math.floor(text.length / 2);
  let splitIdx = -1;
  let bestDist = Infinity;
  for (let i = 2; i < text.length - 2; i++) {
    const ch = text[i];
    if (ch === '/' || ch === ' ' || ch === '-' || ch === '.') {
      const dist = Math.abs(i - mid);
      if (dist < bestDist) {
        bestDist = dist;
        splitIdx = ch === '/' || ch === '-' ? i + 1 : i;
      }
    }
  }
  const rawA = splitIdx > 0 ? text.slice(0, splitIdx).trim() : text.slice(0, mid).trim();
  const rawB = splitIdx > 0 ? text.slice(splitIdx).trim() : text.slice(mid).trim();

  const clampLine = (line: string) => {
    if (estimateTextWidth(line, fontSize) <= maxWidth) return line;
    let acc = '';
    for (const ch of line) {
      if (estimateTextWidth(`${acc}${ch}…`, fontSize) > maxWidth) {
        return `${acc}…`;
      }
      acc += ch;
    }
    return acc;
  };

  return [clampLine(rawA), clampLine(rawB)];
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function ProtocolTraceWorkbench({ config }: { config: ProtocolTraceConfig }) {
  const { state, dispatch } = useVirtualBmc();
  const hopCount = Math.max(1, config.hops.length);
  const stepIndex = Math.min(state.protocolStepIndex, hopCount - 1);
  const currentHop = config.hops[stepIndex] ?? config.hops[0];

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<'1x' | '0.5x'>('1x');

  const involvesRedfish =
    config.hops.some((h) => h.repoId === 'bmcweb') ||
    config.protocolTitle.toLowerCase().includes('redfish');
  const involvesMctp =
    config.hops.some((h) => h.repoId === 'pldm' || h.protocol.includes('MCTP')) ||
    config.protocolTitle.toLowerCase().includes('pldm') ||
    config.protocolTitle.toLowerCase().includes('mctp');

  useEffect(() => {
    if (!isPlaying || hopCount <= 1) return;
    const intervalMs = speed === '1x' ? 950 : 1850;
    const id = setInterval(() => {
      if (stepIndex >= hopCount - 1) {
        setIsPlaying(false);
        return;
      }
      dispatch({ type: 'SET_PROTOCOL_STEP', index: stepIndex + 1 });
    }, intervalMs);
    return () => clearInterval(id);
  }, [isPlaying, speed, stepIndex, hopCount, dispatch]);

  const svgWidth = Math.max(740, hopCount * 172 + 44);
  const gap = 26;
  const boxWidth = Math.min(164, Math.floor((svgWidth - 44 - (hopCount - 1) * gap) / hopCount));
  const totalWidth = hopCount * boxWidth + (hopCount - 1) * gap;
  const startX = Math.max(20, Math.floor((svgWidth - totalWidth) / 2));

  const isAuthRejected = involvesRedfish && !state.redfishAuthValid && currentHop?.repoId === 'bmcweb';
  const isMctpTimeout = involvesMctp && !state.mctpLinkUp && (currentHop?.repoId === 'pldm' || currentHop?.protocol.includes('MCTP'));

  return (
    <div className="wb-stack">
      <div className="wb-toolbar">
        <div className="wb-chip-group">
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => {
              setIsPlaying(false);
              dispatch({ type: 'SET_PROTOCOL_STEP', index: Math.max(0, stepIndex - 1) });
            }}
            disabled={stepIndex === 0}
          >
            上一步
          </button>
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => {
              setIsPlaying(false);
              dispatch({
                type: 'SET_PROTOCOL_STEP',
                index: Math.min(config.hops.length - 1, stepIndex + 1),
              });
            }}
            disabled={stepIndex >= config.hops.length - 1}
          >
            <Play size={14} />
            <span>
              下一步 ({stepIndex + 1}/{config.hops.length})
            </span>
          </button>
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => {
              setIsPlaying(false);
              dispatch({ type: 'SET_PROTOCOL_STEP', index: 0 });
            }}
          >
            <RotateCcw size={14} />
            <span>重置</span>
          </button>
        </div>

        <div className="wb-chip-group">
          <button
            type="button"
            className="wb-toggle"
            onClick={() => {
              if (prefersReducedMotion() && !isPlaying) {
                dispatch({
                  type: 'SET_PROTOCOL_STEP',
                  index: Math.min(hopCount - 1, stepIndex + 1),
                });
                return;
              }
              if (stepIndex >= hopCount - 1) {
                dispatch({ type: 'SET_PROTOCOL_STEP', index: 0 });
              }
              setIsPlaying((p) => !p);
            }}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            <span>{isPlaying ? '暫停' : '自動播放'}</span>
          </button>
          <button
            type="button"
            className={`wb-toggle ${speed === '0.5x' ? 'is-active' : ''}`}
            onClick={() => setSpeed((s) => (s === '1x' ? '0.5x' : '1x'))}
          >
            速度：{speed}
          </button>
          <button
            type="button"
            className="wb-toggle"
            onClick={() => {
              dispatch({ type: 'SET_PROTOCOL_STEP', index: 0 });
              setIsPlaying(!prefersReducedMotion());
            }}
          >
            重播
          </button>
        </div>
      </div>

      {(involvesRedfish || involvesMctp) && (
        <div className="wb-branch-bar">
          <div className="wb-chip-group">
            {involvesRedfish && (
              <button
                type="button"
                className={`wb-toggle ${state.redfishAuthValid ? 'is-active' : ''}`}
                onClick={() =>
                  dispatch({ type: 'SET_REDFISH_AUTH_VALID', valid: !state.redfishAuthValid })
                }
              >
                憑證狀態：{state.redfishAuthValid ? '200 OK (驗證通過)' : '401 Unauthorized (憑證無效)'}
              </button>
            )}
            {involvesMctp && (
              <button
                type="button"
                className={`wb-toggle ${state.mctpLinkUp ? 'is-active' : ''}`}
                onClick={() => dispatch({ type: 'SET_MCTP_LINK', up: !state.mctpLinkUp })}
              >
                MCTP 通道：{state.mctpLinkUp ? 'mctpi2c2 UP (正常)' : 'mctpi2c2 DOWN (逾時)'}
              </button>
            )}
          </div>
          <span className="wb-timeline-meta">切換異常分支以觀察協定錯誤處理</span>
        </div>
      )}

      <div className="lab-mat">
        <svg
          viewBox={`0 0 ${svgWidth} 198`}
          className="lab-svg"
          style={{ minWidth: `${Math.min(svgWidth, 720)}px` }}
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
          <line
            x1="32"
            y1="152"
            x2={svgWidth - 32}
            y2="152"
            stroke="#d5c6ab"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <text x={svgWidth / 2} y="176" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#55637d">
            協定傳輸匯流排：{currentHop?.protocol ?? 'D-Bus / MCTP'}
          </text>

          {config.hops.map((hop, idx) => {
            const x = startX + idx * (boxWidth + gap);
            const cx = x + boxWidth / 2;
            const isActive = idx === stepIndex;
            const isVisited = idx < stepIndex;
            const actorLines = fitBoxLabel(hop.actorLabel, 10.5, boxWidth - 16);
            const protoLines = fitBoxLabel(hop.protocol, 8.8, boxWidth - 16);

            return (
              <g
                key={hop.id}
                onClick={() => {
                  setIsPlaying(false);
                  dispatch({ type: 'SET_PROTOCOL_STEP', index: idx });
                }}
                style={{ cursor: 'pointer' }}
              >
                {idx < hopCount - 1 && (
                  <>
                    <line
                      x1={x + boxWidth}
                      y1="70"
                      x2={x + boxWidth + gap - 4}
                      y2="70"
                      stroke={isVisited || isActive ? '#1f5ea8' : '#c7b8a1'}
                      strokeWidth="2.2"
                      markerEnd="url(#proto-arrow)"
                    />
                    {isActive && (
                      <circle cx={x + boxWidth + gap / 2} cy="70" r="4" fill="#167c5c" className="pulse-dot" />
                    )}
                  </>
                )}

                <line
                  x1={cx}
                  y1="114"
                  x2={cx}
                  y2="152"
                  stroke={isActive ? '#1f5ea8' : '#d5c6ab'}
                  strokeWidth={isActive ? 2.2 : 1.3}
                  strokeDasharray={isActive ? undefined : '3 3'}
                />
                {isActive && <circle cx={cx} cy="152" r="5" fill="#1f5ea8" className="pulse-dot" />}

                <rect
                  x={x}
                  y="24"
                  width={boxWidth}
                  height="90"
                  rx="10"
                  fill={isActive ? '#24304a' : isVisited ? '#e4f4ee' : '#fffdf8'}
                  stroke={isActive ? '#1f5ea8' : isVisited ? '#167c5c' : '#c7b8a1'}
                  strokeWidth={isActive ? 2.4 : 1.5}
                />

                {actorLines.length === 1 ? (
                  <text
                    x={cx}
                    y="54"
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="700"
                    fill={isActive ? '#fffdf8' : '#24304a'}
                  >
                    {actorLines[0]}
                  </text>
                ) : (
                  <>
                    <text
                      x={cx}
                      y="46"
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill={isActive ? '#fffdf8' : '#24304a'}
                    >
                      {actorLines[0]}
                    </text>
                    <text
                      x={cx}
                      y="60"
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill={isActive ? '#fffdf8' : '#24304a'}
                    >
                      {actorLines[1]}
                    </text>
                  </>
                )}

                {protoLines.length === 1 ? (
                  <text
                    x={cx}
                    y="88"
                    textAnchor="middle"
                    fontSize="8.8"
                    fontWeight="700"
                    fill={isActive ? '#8ce9b5' : isVisited ? '#167c5c' : '#55637d'}
                  >
                    {protoLines[0]}
                  </text>
                ) : (
                  <>
                    <text
                      x={cx}
                      y="82"
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="700"
                      fill={isActive ? '#8ce9b5' : isVisited ? '#167c5c' : '#55637d'}
                    >
                      {protoLines[0]}
                    </text>
                    <text
                      x={cx}
                      y="95"
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="700"
                      fill={isActive ? '#8ce9b5' : isVisited ? '#167c5c' : '#55637d'}
                    >
                      {protoLines[1]}
                    </text>
                  </>
                )}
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
            onClick={() => {
              setIsPlaying(false);
              dispatch({ type: 'SET_PROTOCOL_STEP', index: idx });
            }}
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
          {isAuthRejected && (
            <div className="wb-status-banner is-warn" style={{ marginBottom: '0.6rem' }}>
              <ShieldAlert size={16} />
              <span>
                401 Unauthorized：bmcweb 驗證 mTLS / Session 失敗，請求於入口層直接攔截，不會轉發至 D-Bus！
              </span>
            </div>
          )}
          {isMctpTimeout && (
            <div className="wb-status-banner is-warn" style={{ marginBottom: '0.6rem' }}>
              <ShieldAlert size={16} />
              <span>
                MCTP 逾時：mctpi2c2 通道目前為 DOWN，pldmd 無法透過 AF_MCTP 送出封包（ETIMEDOUT / EHOSTUNREACH）。
              </span>
            </div>
          )}
          <p className="wb-note">{currentHop.action}</p>
          <pre className="wb-code-block">
            {isAuthRejected
              ? 'HTTP/1.1 401 Unauthorized\nWWW-Authenticate: Basic realm="OpenBMC"\n{"error":{"code":"Base.1.13.0.InsufficientPrivilege"}}'
              : isMctpTimeout
                ? 'pldmd: sendto(AF_MCTP, EID=8) failed: Network is down (mctpi2c2 DOWN)'
                : currentHop.payload}
          </pre>
        </div>
      )}
    </div>
  );
}
