import { useState } from 'react';
import { ExternalLink, Network } from 'lucide-react';
import type { CoreRepoId, CrossRepoEdge } from '../../types/curriculum';
import { CORE_REPOS } from '../../data/repos';

interface Props {
  involvedRepoIds: CoreRepoId[];
  edges: CrossRepoEdge[];
}

const LAYER_ORDER: Record<string, number> = {
  bsp: 0,
  dbus: 1,
  daemons: 2,
  interfaces: 3,
};

export function CrossRepoGraph({ involvedRepoIds, edges }: Props) {
  const [selectedRepoId, setSelectedRepoId] = useState<CoreRepoId>(involvedRepoIds[0] ?? 'openbmc');

  // Arrange involved repos cleanly by architectural layer in an SVG canvas
  const grouped = new Map<number, CoreRepoId[]>();
  for (const id of involvedRepoIds) {
    const meta = CORE_REPOS[id];
    const row = LAYER_ORDER[meta.layer] ?? 2;
    const list = grouped.get(row) ?? [];
    list.push(id);
    grouped.set(row, list);
  }

  const width = 760;
  const nodeW = 190;
  const nodeH = 54;
  const positions = new Map<CoreRepoId, { x: number; y: number }>();

  const rows = Array.from(grouped.keys()).sort((a, b) => b - a); // top = interfaces, bottom = bsp
  rows.forEach((rowKey, rowIdx) => {
    const items = grouped.get(rowKey) ?? [];
    const totalW = items.length * nodeW + Math.max(0, items.length - 1) * 24;
    const startX = Math.max(20, (width - totalW) / 2);
    const y = 26 + rowIdx * 96;
    items.forEach((id, idx) => {
      positions.set(id, { x: startX + idx * (nodeW + 24), y });
    });
  });

  const height = Math.max(260, rows.length * 96 + 44);
  const selectedRepo = CORE_REPOS[selectedRepoId] ?? CORE_REPOS[involvedRepoIds[0]];

  return (
    <div className="wb-stack">
      <div className="wb-card">
        <div className="wb-card-title">
          <Network size={16} />
          <span>本單元跨 Repo 互動拓撲（點擊節點查看詳情）</span>
        </div>

        <div className="svg-scroll-wrap">
          <svg
            viewBox={`0 0 ${width} ${height}`}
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
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#1f5ea8" />
              </marker>
            </defs>

            {edges.map((edge, idx) => {
              const p1 = positions.get(edge.from);
              const p2 = positions.get(edge.to);
              if (!p1 || !p2) return null;
              const x1 = p1.x + nodeW / 2;
              const y1 = p1.y + nodeH / 2;
              const x2 = p2.x + nodeW / 2;
              const y2 = p2.y + nodeH / 2;
              const dx = x2 - x1;
              const dy = y2 - y1;
              const len = Math.hypot(dx, dy) || 1;
              const sx = x1 + (dx / len) * 28;
              const sy = y1 + (dy / len) * 26;
              const ex = x2 - (dx / len) * 32;
              const ey = y2 - (dy / len) * 28;
              const mx = (sx + ex) / 2;
              const my = (sy + ey) / 2;
              const isHighlighted =
                edge.from === selectedRepoId || edge.to === selectedRepoId;

              return (
                <g key={`${edge.from}-${edge.to}-${idx}`}>
                  <line
                    x1={sx}
                    y1={sy}
                    x2={ex}
                    y2={ey}
                    stroke={isHighlighted ? '#1f5ea8' : '#9aa8bf'}
                    strokeWidth={isHighlighted ? 2.4 : 1.5}
                    markerEnd="url(#arrow-head)"
                  />
                  <rect
                    x={mx - 52}
                    y={my - 10}
                    width={104}
                    height={20}
                    rx={6}
                    fill="#fffdf8"
                    stroke={isHighlighted ? '#1f5ea8' : '#d8ccb8'}
                  />
                  <text
                    x={mx}
                    y={my + 4}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight={isHighlighted ? 700 : 500}
                    fill="#24304a"
                  >
                    {edge.protocol}
                  </text>
                </g>
              );
            })}

            {involvedRepoIds.map((id) => {
              const pos = positions.get(id);
              const meta = CORE_REPOS[id];
              if (!pos) return null;
              const selected = id === selectedRepoId;

              return (
                <g
                  key={id}
                  className="svg-node-group"
                  onClick={() => setSelectedRepoId(id)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x={pos.x}
                    y={pos.y}
                    width={nodeW}
                    height={nodeH}
                    rx={10}
                    fill={selected ? '#e7f0fc' : '#fffdf8'}
                    stroke={selected ? '#1f5ea8' : '#c9bba3'}
                    strokeWidth={selected ? 2.4 : 1.4}
                  />
                  <text
                    x={pos.x + nodeW / 2}
                    y={pos.y + 22}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight={700}
                    fill="#1a2438"
                  >
                    {meta.name}
                  </text>
                  <text
                    x={pos.x + nodeW / 2}
                    y={pos.y + 40}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#52607a"
                  >
                    {meta.layerLabel}
                  </text>
                </g>
              );
            })}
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
                  edge.from === selectedRepoId || edge.to === selectedRepoId ? 'is-focused' : ''
                }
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
