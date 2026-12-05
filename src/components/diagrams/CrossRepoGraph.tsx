import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type EdgeTypes,
  type Node,
  type NodeProps,
  type NodeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Expand, ExternalLink, Eye, Maximize2, Minimize2, Network, RefreshCw } from 'lucide-react';
import type { CoreRepoId, CrossRepoEdge } from '../../types/curriculum';
import { CORE_REPOS } from '../../data/repos';
import { computeElkCrossRepoLayout, type ElkCrossRepoLayout } from '../../lib/elkGraphLayout';
import './CrossRepoGraph.css';

interface Props {
  involvedRepoIds: CoreRepoId[];
  edges: CrossRepoEdge[];
  variant?: 'lesson' | 'overview';
  onSelectRepoChange?: (repoId: CoreRepoId) => void;
}

interface LayerGroupData extends Record<string, unknown> {
  label: string;
}

interface RepoNodeData extends Record<string, unknown> {
  repoId: CoreRepoId;
  prefix: string;
  basename: string;
  subLabel: string;
  subLabelFull: string;
  isSelected: boolean;
  isConnected: boolean;
  isDimmed: boolean;
  onSelect: (repoId: CoreRepoId) => void;
}

interface ProtocolEdgeData extends Record<string, unknown> {
  edgeIndex: number;
  from: CoreRepoId;
  pathD: string;
  pillX: number;
  pillY: number;
  pillW: number;
  pillH: number;
  lines: string[];
  isHighlighted: boolean;
  isDimmed: boolean;
  onSelect: (edgeIndex: number, from: CoreRepoId) => void;
}

type LayerGroupNodeType = Node<LayerGroupData, 'layerGroup'>;
type RepoNodeType = Node<RepoNodeData, 'repoNode'>;
type FlowNode = LayerGroupNodeType | RepoNodeType;
type ProtocolEdgeType = Edge<ProtocolEdgeData, 'protocolEdge'>;

function mapSourceHandleId(side: 'top' | 'bottom' | 'left' | 'right'): string {
  switch (side) {
    case 'top':
      return 'top-src';
    case 'left':
      return 'left-src';
    case 'right':
      return 'right';
    case 'bottom':
    default:
      return 'bottom';
  }
}

function mapTargetHandleId(side: 'top' | 'bottom' | 'left' | 'right'): string {
  switch (side) {
    case 'top':
      return 'top';
    case 'left':
      return 'left';
    case 'right':
      return 'right-tgt';
    case 'bottom':
    default:
      return 'bottom-tgt';
  }
}

function LayerGroupNode({ data }: NodeProps<LayerGroupNodeType>) {
  return (
    <div className="cross-repo-layer-group">
      <span className="cross-repo-layer-badge">{data.label}</span>
    </div>
  );
}

function RepoNode({ data }: NodeProps<RepoNodeType>) {
  const cls = [
    'cross-repo-node',
    data.isSelected ? 'is-selected' : '',
    !data.isSelected && data.isConnected ? 'is-connected' : '',
    data.isDimmed ? 'is-dimmed' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={cls}
      onClick={() => data.onSelect(data.repoId)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          data.onSelect(data.repoId);
        }
      }}
    >
      <Handle id="top" type="target" position={Position.Top} className="cross-repo-handle" />
      <Handle id="top-src" type="source" position={Position.Top} className="cross-repo-handle" />
      <Handle id="left" type="target" position={Position.Left} className="cross-repo-handle" />
      <Handle id="left-src" type="source" position={Position.Left} className="cross-repo-handle" />
      <Handle id="right" type="source" position={Position.Right} className="cross-repo-handle" />
      <Handle id="right-tgt" type="target" position={Position.Right} className="cross-repo-handle" />

      {data.prefix && <div className="cross-repo-node-prefix">{data.prefix}</div>}
      <div className="cross-repo-node-title">{data.basename}</div>
      <div className="cross-repo-node-sub" title={data.subLabelFull}>
        {data.subLabel}
      </div>

      <Handle id="bottom" type="source" position={Position.Bottom} className="cross-repo-handle" />
      <Handle id="bottom-tgt" type="target" position={Position.Bottom} className="cross-repo-handle" />
    </div>
  );
}

function ProtocolEdge({ id, data, markerEnd }: EdgeProps<ProtocolEdgeType>) {
  if (!data) return null;

  const pillCx = data.pillX + data.pillW / 2;
  const pillCy = data.pillY + data.pillH / 2;
  const strokeColor = data.isHighlighted ? '#1f5ea8' : '#73859e';
  const opacity = data.isDimmed ? 0.52 : 1;

  const pillCls = [
    'cross-repo-edge-pill',
    data.isHighlighted ? 'is-highlighted' : '',
    data.isDimmed ? 'is-dimmed' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <BaseEdge
        id={id}
        path={data.pathD}
        markerEnd={markerEnd}
        className={data.isHighlighted ? 'wire-flow' : undefined}
        style={{
          stroke: strokeColor,
          strokeWidth: data.isHighlighted ? 2.4 : 1.6,
          strokeDasharray: data.isHighlighted ? '6 4' : undefined,
          opacity,
          transition: 'stroke 0.16s ease, stroke-width 0.16s ease, opacity 0.16s ease',
        }}
      />
      <EdgeLabelRenderer>
        <div
          className={`nodrag nopan ${pillCls}`}
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${pillCx}px, ${pillCy}px)`,
            minWidth: `${data.pillW}px`,
            minHeight: `${data.pillH}px`,
            pointerEvents: 'all',
          }}
          onClick={(e) => {
            e.stopPropagation();
            data.onSelect(data.edgeIndex, data.from);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              data.onSelect(data.edgeIndex, data.from);
            }
          }}
        >
          {data.lines.map((line, idx) => (
            <div key={idx}>{line}</div>
          ))}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const NODE_TYPES: NodeTypes = {
  layerGroup: LayerGroupNode,
  repoNode: RepoNode,
};

const EDGE_TYPES: EdgeTypes = {
  protocolEdge: ProtocolEdge,
};

interface InnerFlowProps {
  involvedRepoIds: CoreRepoId[];
  edges: CrossRepoEdge[];
  variant: 'lesson' | 'overview';
  selectedRepoId: CoreRepoId | null;
  selectedEdgeIdx: number | null;
  isFullscreen: boolean;
  onSelectRepo: (repoId: CoreRepoId) => void;
  onSelectEdge: (edgeIdx: number, from: CoreRepoId) => void;
  onClearFocus: () => void;
  onToggleFullscreen: () => void;
}

function CrossRepoFlowCanvas({
  involvedRepoIds,
  edges,
  variant,
  selectedRepoId,
  selectedEdgeIdx,
  isFullscreen,
  onSelectRepo,
  onSelectEdge,
  onClearFocus,
  onToggleFullscreen,
}: InnerFlowProps) {
  const { fitBounds } = useReactFlow();
  const [layout, setLayout] = useState<ElkCrossRepoLayout | null>(null);
  const [layoutNonce, setLayoutNonce] = useState(0);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    computeElkCrossRepoLayout(involvedRepoIds, edges).then((result) => {
      if (!cancelled) {
        setLayout(result);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [involvedRepoIds, edges, layoutNonce]);

  const applyFitBounds = useCallback(
    (duration = 180) => {
      if (!layout) return;
      try {
        fitBounds(
          { x: 0, y: 0, width: layout.width, height: layout.height },
          { padding: 0.05, duration },
        );
      } catch {
        // Ignore fitBounds calls before container dimensions initialize (e.g. headless JSDOM)
      }
    },
    [fitBounds, layout],
  );

  useEffect(() => {
    if (!layout) return;
    let timer = 0;
    const raf = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        applyFitBounds(180);
      }, 45);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (timer) window.clearTimeout(timer);
    };
  }, [layout, isFullscreen, applyFitBounds]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !layout || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      applyFitBounds(0);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [layout, applyFitBounds]);

  const handleResetView = useCallback(() => {
    applyFitBounds(220);
  }, [applyFitBounds]);

  const handleRelayout = useCallback(() => {
    setLayoutNonce((n) => n + 1);
  }, []);

  const hasFocus = selectedRepoId !== null || selectedEdgeIdx !== null;

  const { flowNodes, flowEdges } = useMemo(() => {
    if (!layout) {
      return { flowNodes: [] as FlowNode[], flowEdges: [] as ProtocolEdgeType[] };
    }

    const connectedNodeIds = new Set<CoreRepoId>();
    const highlightedEdgeIndices = new Set<number>();

    if (selectedEdgeIdx !== null && edges[selectedEdgeIdx]) {
      const targetEdge = edges[selectedEdgeIdx];
      highlightedEdgeIndices.add(selectedEdgeIdx);
      connectedNodeIds.add(targetEdge.from);
      connectedNodeIds.add(targetEdge.to);
    } else if (selectedRepoId !== null) {
      connectedNodeIds.add(selectedRepoId);
      edges.forEach((edge, idx) => {
        if (edge.from === selectedRepoId || edge.to === selectedRepoId) {
          highlightedEdgeIndices.add(idx);
          connectedNodeIds.add(edge.from);
          connectedNodeIds.add(edge.to);
        }
      });
    }

    const hasEdges = edges.length > 0;
    const groupNodes: LayerGroupNodeType[] = layout.layerGroups.map((group) => ({
      id: group.id,
      type: 'layerGroup',
      position: { x: group.x, y: group.y },
      style: { width: group.w, height: group.h },
      selectable: false,
      draggable: false,
      focusable: false,
      zIndex: 0,
      data: { label: group.label },
    }));

    const groupPosMap = new Map(layout.layerGroups.map((g) => [g.layer, g]));

    const repoNodes: RepoNodeType[] = layout.nodes.map((node) => {
      const parentGroup = groupPosMap.get(node.layer);
      const relX = parentGroup ? node.x - parentGroup.x : node.x;
      const relY = parentGroup ? node.y - parentGroup.y : node.y;
      const isSelected = selectedRepoId !== null && node.id === selectedRepoId && selectedEdgeIdx === null;
      const isConnected = hasFocus && connectedNodeIds.has(node.id);
      const isDimmed = hasFocus && hasEdges && !isSelected && !isConnected;

      return {
        id: node.id,
        type: 'repoNode',
        parentId: parentGroup?.id,
        extent: parentGroup ? 'parent' : undefined,
        position: { x: relX, y: relY },
        style: { width: node.w, height: node.h },
        zIndex: 10,
        data: {
          repoId: node.id,
          prefix: node.prefix,
          basename: node.basename,
          subLabel: node.subLabel,
          subLabelFull: node.meta.runtimeChain?.systemdService ?? node.meta.layerLabel,
          isSelected,
          isConnected,
          isDimmed,
          onSelect: onSelectRepo,
        },
      };
    });

    const flowEdgeList: ProtocolEdgeType[] = layout.edges.map((el) => {
      const isHighlighted = hasFocus && highlightedEdgeIndices.has(el.index);
      const isDimmed = hasFocus && hasEdges && !isHighlighted;
      return {
        id: el.id,
        type: 'protocolEdge',
        source: el.edge.from,
        target: el.edge.to,
        sourceHandle: mapSourceHandleId(el.sourceHandle),
        targetHandle: mapTargetHandleId(el.targetHandle),
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isHighlighted ? '#1f5ea8' : '#73859e',
          width: 15,
          height: 15,
        },
        zIndex: isHighlighted ? 4 : 2,
        data: {
          edgeIndex: el.index,
          from: el.edge.from,
          pathD: el.pathD,
          pillX: el.pillX,
          pillY: el.pillY,
          pillW: el.pillW,
          pillH: el.pillH,
          lines: el.lines,
          isHighlighted,
          isDimmed,
          onSelect: onSelectEdge,
        },
      };
    });

    return {
      flowNodes: [...groupNodes, ...repoNodes],
      flowEdges: flowEdgeList,
    };
  }, [layout, edges, hasFocus, selectedRepoId, selectedEdgeIdx, onSelectRepo, onSelectEdge]);

  const wrapCls = [
    'cross-repo-flow-wrap',
    variant === 'overview' ? 'is-overview' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <div className="cross-repo-toolbar">
        <div className="wb-card-title" style={{ marginBottom: 0 }}>
          <Network size={16} />
          <span>本單元跨 Repo 互動拓撲（點擊節點或連線聚焦路徑，點空白處顯示全部）</span>
        </div>
        <div className="cross-repo-toolbar-actions">
          {hasFocus && (
            <button type="button" className="cross-repo-tool-btn is-active" onClick={onClearFocus}>
              <Eye size={13} />
              <span>顯示全部</span>
            </button>
          )}
          <button type="button" className="cross-repo-tool-btn" onClick={handleResetView}>
            <Maximize2 size={13} />
            <span>重置視角</span>
          </button>
          <button type="button" className="cross-repo-tool-btn" onClick={handleRelayout}>
            <RefreshCw size={13} />
            <span>重新自動排佈</span>
          </button>
          <button
            type="button"
            className={`cross-repo-tool-btn ${isFullscreen ? 'is-active' : ''}`}
            onClick={onToggleFullscreen}
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Expand size={13} />}
            <span>{isFullscreen ? '關閉全螢幕 (Esc)' : '全螢幕展開'}</span>
          </button>
        </div>
      </div>

      <div ref={wrapRef} className={wrapCls} role="region" aria-label="OpenBMC 跨儲存庫互動圖">
        {!layout && <div className="cross-repo-flow-loading">正在計算 ELK 互動拓撲佈局…</div>}
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          minZoom={0.28}
          maxZoom={1.9}
          nodesDraggable={false}
          nodesConnectable={false}
          proOptions={{ hideAttribution: true }}
          onPaneClick={onClearFocus}
          onEdgeClick={(_event, edge) => {
            if (edge.data) {
              onSelectEdge(edge.data.edgeIndex, edge.data.from);
            }
          }}
        >
          <Background color="#ddd0b8" gap={20} size={1.2} />
          <Controls showInteractive={false} showFitView={false} />
        </ReactFlow>
      </div>
    </>
  );
}

export function CrossRepoGraph({
  involvedRepoIds,
  edges,
  variant = 'lesson',
  onSelectRepoChange,
}: Props) {
  const [selectedRepoId, setSelectedRepoId] = useState<CoreRepoId | null>(null);
  const [selectedEdgeIdx, setSelectedEdgeIdx] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    setSelectedRepoId(null);
    setSelectedEdgeIdx(null);
  }, [involvedRepoIds]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  const handleSelectRepo = useCallback(
    (repoId: CoreRepoId) => {
      if (selectedRepoId === repoId && selectedEdgeIdx === null) {
        setSelectedRepoId(null);
        setSelectedEdgeIdx(null);
        return;
      }
      setSelectedRepoId(repoId);
      setSelectedEdgeIdx(null);
      onSelectRepoChange?.(repoId);
    },
    [onSelectRepoChange, selectedEdgeIdx, selectedRepoId],
  );

  const handleSelectEdge = useCallback(
    (edgeIdx: number, from: CoreRepoId) => {
      setSelectedEdgeIdx(edgeIdx);
      setSelectedRepoId(from);
      onSelectRepoChange?.(from);
    },
    [onSelectRepoChange],
  );

  const handleClearFocus = useCallback(() => {
    setSelectedRepoId(null);
    setSelectedEdgeIdx(null);
  }, []);

  const detailRepoId = selectedRepoId ?? involvedRepoIds[0] ?? 'openbmc';
  const selectedRepo = CORE_REPOS[detailRepoId] ?? CORE_REPOS.openbmc;

  const canvasCard = (
    <div
      className={isFullscreen ? 'wb-card cross-repo-fullscreen-modal' : 'wb-card'}
      role={isFullscreen ? 'dialog' : undefined}
      aria-modal={isFullscreen ? true : undefined}
      aria-label={isFullscreen ? '跨 Repo 互動圖全螢幕檢視' : undefined}
      onClick={isFullscreen ? (e) => e.stopPropagation() : undefined}
    >
      <ReactFlowProvider>
        <CrossRepoFlowCanvas
          involvedRepoIds={involvedRepoIds}
          edges={edges}
          variant={variant}
          selectedRepoId={selectedRepoId}
          selectedEdgeIdx={selectedEdgeIdx}
          isFullscreen={isFullscreen}
          onSelectRepo={handleSelectRepo}
          onSelectEdge={handleSelectEdge}
          onClearFocus={handleClearFocus}
          onToggleFullscreen={() => setIsFullscreen((v) => !v)}
        />
      </ReactFlowProvider>
    </div>
  );

  return (
    <div className="wb-stack">
      {isFullscreen ? (
        <div
          className="cross-repo-fullscreen-backdrop"
          onClick={() => setIsFullscreen(false)}
        >
          {canvasCard}
        </div>
      ) : (
        canvasCard
      )}

      <div className="wb-grid-2">
        <div className="wb-card">
          <div className="wb-card-title">
            <span>
              {selectedRepoId ? '選取 Repo：' : '主要 Repo 焦點：'}
              {selectedRepo.name}
            </span>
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
                  (selectedRepoId !== null &&
                    (edge.from === selectedRepoId || edge.to === selectedRepoId))
                    ? 'is-focused'
                    : ''
                }
                onClick={() => handleSelectEdge(idx, edge.from)}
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
