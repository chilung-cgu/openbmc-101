import { useState } from 'react';
import { ExternalLink, Network } from 'lucide-react';
import type { CoreRepoId, CrossRepoEdge } from '../../types/curriculum';
import { CORE_REPOS } from '../../data/repos';
import { computeCrossRepoLayout } from '../../lib/graphLayout';

interface Props {
  involvedRepoIds: CoreRepoId[];
  edges: CrossRepoEdge[];
}

export function CrossRepoGraph({ involvedRepoIds, edges }: Props) {
  const [selectedRepoId, setSelectedRepoId] = useState<CoreRepoId>(involvedRepoIds[0] ?? 'openbmc');
  const [selectedEdgeIdx, setSelectedEdgeIdx] = useState<number | null>(null);

  const layout = computeCrossRepoLayout(involvedRepoIds, edges);
  const selectedRepo = CORE_REPOS[selectedRepoId] ?? CORE_REPOS[involvedRepoIds[0]];

  return (
    <div className="wb-stack">
      <div className="wb-card">
        <div className="wb-card-title">
          <Network size={16} />
          <span>本單元跨 Repo 互動拓撲（點擊節點或連線查看詳情）</span>
        </div>

        <div className="svg-scroll-wrap">
          <svg
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className="cross-repo-svg"
            role="img"
            aria-label="OpenBMC 跨儲存庫互動圖"
          >
            <defs>
              <marker
                id="arrow-head"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#1f5ea8" />
              </marker>
              <marker
                id="arrow-head-muted"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#8b9ab2" />
              </marker>
            </defs>

            {/* Layer 1: Edge Curves */}
            <g className="graph-edges">
              {layout.edges.map((el) => {
                const isHighlighted =
                  selectedEdgeIdx === el.index ||
                  el.edge.from === selectedRepoId ||
                  el.edge.to === selectedRepoId;

                return (
                  <path
                    key={`edge-${el.index}`}
                    d={el.pathD}
                    fill="none"
                    stroke={isHighlighted ? '#1f5ea8' : '#8b9ab2'}
                    strokeWidth={isHighlighted ? 2.4 : 1.5}
                    markerEnd={isHighlighted ? 'url(#arrow-head)' : 'url(#arrow-head-muted)'}
                  />
                );
              })}
            </g>

            {/* Layer 2: Repo Nodes */}
            <g className="graph-nodes">
              {layout.nodes.map((node) => {
                const selected = node.id === selectedRepoId;
                const cx = node.x + node.w / 2;

                return (
                  <g
                    key={node.id}
                    className="svg-node-group"
                    onClick={() => {
                      setSelectedRepoId(node.id);
                      setSelectedEdgeIdx(null);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x={node.x}
                      y={node.y}
                      width={node.w}
                      height={node.h}
                      rx={11}
                      fill={selected ? '#e7f0fc' : '#fffdf8'}
                      stroke={selected ? '#1f5ea8' : '#c9bba3'}
                      strokeWidth={selected ? 2.4 : 1.5}
                    />
                    {node.prefix && (
                      <text
                        x={cx}
                        y={node.y + 18}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight={600}
                        fill="#55637d"
                      >
                        {node.prefix}
                      </text>
                    )}
                    <text
                      x={cx}
                      y={node.y + (node.prefix ? 36 : 29)}
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight={700}
                      fill="#1a2438"
                    >
                      {node.basename}
                    </text>
                    <text
                      x={cx}
                      y={node.y + 56}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="#52607a"
                    >
                      {node.meta.layerLabel}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Layer 3: Protocol Pills (Always rendered above lines and nodes) */}
            <g className="graph-labels">
              {layout.edges.map((el) => {
                const isHighlighted =
                  selectedEdgeIdx === el.index ||
                  el.edge.from === selectedRepoId ||
                  el.edge.to === selectedRepoId;
                const pillCx = el.pillX + el.pillW / 2;
                const pillCy = el.pillY + el.pillH / 2;

                return (
                  <g
                    key={`pill-${el.index}`}
                    onClick={() => {
                      setSelectedEdgeIdx(el.index);
                      setSelectedRepoId(el.edge.from);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    {el.displaced && (
                      <line
                        x1={el.anchorX}
                        y1={el.anchorY}
                        x2={pillCx}
                        y2={pillCy}
                        stroke="#c5b89e"
                        strokeWidth="1"
                        strokeDasharray="2 2"
                      />
                    )}
                    <rect
                      x={el.pillX}
                      y={el.pillY}
                      width={el.pillW}
                      height={el.pillH}
                      rx={7}
                      fill={isHighlighted ? '#eef5ff' : '#fffdf8'}
                      stroke={isHighlighted ? '#1f5ea8' : '#d5c7af'}
                      strokeWidth={isHighlighted ? 1.7 : 1.1}
                    />
                    {el.lines.length === 1 ? (
                      <text
                        x={pillCx}
                        y={pillCy + 3.5}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight={isHighlighted ? 700 : 600}
                        fill="#24304a"
                      >
                        {el.lines[0]}
                      </text>
                    ) : (
                      <>
                        <text
                          x={pillCx}
                          y={el.pillY + 13}
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight={isHighlighted ? 700 : 600}
                          fill="#24304a"
                        >
                          {el.lines[0]}
                        </text>
                        <text
                          x={pillCx}
                          y={el.pillY + 25}
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight={isHighlighted ? 700 : 600}
                          fill="#24304a"
                        >
                          {el.lines[1]}
                        </text>
                      </>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      </div>

      <div className="wb-grid-2">
        <div className="wb-card">
          <div className="wb-card-title">
            <span>選取 Repo：{selectedRepo.name}</span>
            <a
              className="repo-ext-link"
              href={`https://github.com/${selectedRepo.githubSlug}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>GitHub</span>
              <ExternalLink size={13} />
            </a>
          </div>
          <p className="wb-note">{selectedRepo.summary}</p>
          {selectedRepo.runtimeChain && (
            <div className="runtime-chain-box">
              <div>
                systemd: <code>{selectedRepo.runtimeChain.systemdService}</code>
              </div>
              <div>
                └─ binary: <code>{selectedRepo.runtimeChain.binary}</code>
              </div>
              {selectedRepo.runtimeChain.dbusService && (
                <div>
                  &nbsp;&nbsp;&nbsp;└─ D-Bus service: <code>{selectedRepo.runtimeChain.dbusService}</code>
                </div>
              )}
              {selectedRepo.runtimeChain.dbusObjectPath && (
                <div>
                  &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;└─ path: <code>{selectedRepo.runtimeChain.dbusObjectPath}</code>
                </div>
              )}
            </div>
          )}
          <div className="wb-pill-wrap">
            {selectedRepo.keyArtifacts.map((art) => (
              <code key={art} className="wb-code-pill">
                {art}
              </code>
            ))}
          </div>
        </div>

        <div className="wb-card">
          <div className="wb-card-title">
            <span>相關跨 Repo 對話路徑</span>
          </div>
          <ul className="edge-list">
            {edges.map((edge, idx) => (
              <li
                key={`${edge.from}-${edge.to}-${idx}`}
                className={
                  selectedEdgeIdx === idx ||
                  edge.from === selectedRepoId ||
                  edge.to === selectedRepoId
                    ? 'is-focused'
                    : ''
                }
                onClick={() => {
                  setSelectedEdgeIdx(idx);
                  setSelectedRepoId(edge.from);
                }}
                style={{ cursor: 'pointer' }}
              >
                <div className="edge-head">
                  <code>{edge.from}</code> → <code>{edge.to}</code>
                  <span className="edge-proto">{edge.protocol}</span>
                </div>
                <div className="edge-desc">{edge.summary}</div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
