import ELK, { type ElkNode } from 'elkjs/lib/elk.bundled.js';
import { CORE_REPOS } from '../data/repos';
import type { CoreRepoId, CoreRepoMeta, CrossRepoEdge, LayerId } from '../types/curriculum';
import { estimateTextWidth } from './textMetrics';

export interface Point2D {
  x: number;
  y: number;
}

export interface ElkLayerGroupRect {
  id: string;
  layer: LayerId;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  headerH: number;
  headerBadgeW: number;
}

export interface ElkRepoNodeBox {
  id: CoreRepoId;
  meta: CoreRepoMeta;
  prefix: string;
  basename: string;
  subLabel: string;
  layer: LayerId;
  col: number;
  layerCount: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type EdgeRouteKind = 'same-layer-adjacent' | 'same-layer' | 'adjacent-layer' | 'skip-layer';

export interface ElkEdgeLayout {
  index: number;
  id: string;
  edge: CrossRepoEdge;
  routeKind: EdgeRouteKind;
  pairKey: string;
  offsetSign: number;
  offsetMagnitude: number;
  sourceHandle: 'top' | 'bottom' | 'left' | 'right';
  targetHandle: 'top' | 'bottom' | 'left' | 'right';
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  ex: number;
  ey: number;
  waypoints: Point2D[];
  pathD: string;
  anchorX: number;
  anchorY: number;
  pillX: number;
  pillY: number;
  pillW: number;
  pillH: number;
  lines: string[];
  displaced: boolean;
}

export interface ElkCrossRepoLayout {
  width: number;
  height: number;
  layerGroups: ElkLayerGroupRect[];
  nodes: ElkRepoNodeBox[];
  edges: ElkEdgeLayout[];
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Side = 'top' | 'bottom' | 'left' | 'right';

const LAYER_SEQUENCE: LayerId[] = ['interfaces', 'daemons', 'dbus', 'bsp'];

const LAYER_LABELS: Record<LayerId, string> = {
  interfaces: '對外介面與 Host 通道',
  daemons: '核心監控與控制 Daemon',
  dbus: 'D-Bus 溝通中樞',
  bsp: '建置與底層 BSP',
};

const NODE_HEIGHT = 72;
const LAYER_HEADER_H = 38;
const LAYER_SIDE_PAD = 26;
const LAYER_BOTTOM_PAD = 20;
const NODE_GAP_X = 64;
const LAYER_GAP_Y = 82;
const OUTER_CORRIDOR_MARGIN = 110;

const elk = new ELK();

export function formatRepoSubLabel(meta: CoreRepoMeta): string {
  const raw = meta.runtimeChain?.systemdService;
  if (!raw) return meta.layerLabel;
  if (raw.length <= 24) return raw;
  return raw.replace(/^xyz\.openbmc_project\./, '').replace(/\.service$/, '');
}

function wrapProtocolLabel(label: string, maxSingleWidth: number): string[] {
  if (estimateTextWidth(label, 11) * 1.1 <= maxSingleWidth) {
    return [label];
  }
  const mid = Math.floor(label.length / 2);
  let bestSplit = -1;
  let bestDist = Infinity;
  for (let i = 2; i < label.length - 2; i++) {
    const ch = label[i];
    if (ch === '/' || ch === ' ' || ch === '.' || ch === '_') {
      const dist = Math.abs(i - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestSplit = ch === '/' || ch === '_' ? i + 1 : i;
      }
    }
  }
  if (bestSplit > 0) {
    const first = label.slice(0, bestSplit).trim();
    const second = label.slice(bestSplit).trim();
    if (first.length > 0 && second.length > 0) {
      return [first, second];
    }
  }
  return [label.slice(0, mid).trim(), label.slice(mid).trim()];
}

export function buildRoundedOrthogonalPath(waypoints: Point2D[], radius = 10): string {
  if (waypoints.length === 0) return '';
  if (waypoints.length === 1) {
    return `M ${waypoints[0].x.toFixed(1)} ${waypoints[0].y.toFixed(1)}`;
  }

  // Deduplicate consecutive identical points
  const pts: Point2D[] = [waypoints[0]];
  for (let i = 1; i < waypoints.length; i++) {
    const prev = pts[pts.length - 1];
    const cur = waypoints[i];
    if (Math.hypot(cur.x - prev.x, cur.y - prev.y) > 0.5) {
      pts.push(cur);
    }
  }
  if (pts.length <= 2) {
    return pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
  }

  const cmds: string[] = [`M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`];

  for (let i = 1; i < pts.length - 1; i++) {
    const pPrev = pts[i - 1];
    const pCurr = pts[i];
    const pNext = pts[i + 1];

    const v1x = pCurr.x - pPrev.x;
    const v1y = pCurr.y - pPrev.y;
    const v2x = pNext.x - pCurr.x;
    const v2y = pNext.y - pCurr.y;

    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 1 || len2 < 1) {
      cmds.push(`L ${pCurr.x.toFixed(1)} ${pCurr.y.toFixed(1)}`);
      continue;
    }

    // Collinear check
    const cross = Math.abs(v1x * v2y - v1y * v2x);
    if (cross < 1e-3) {
      cmds.push(`L ${pCurr.x.toFixed(1)} ${pCurr.y.toFixed(1)}`);
      continue;
    }

    const r = Math.min(radius, len1 * 0.42, len2 * 0.42);
    const inX = pCurr.x - (v1x / len1) * r;
    const inY = pCurr.y - (v1y / len1) * r;
    const outX = pCurr.x + (v2x / len2) * r;
    const outY = pCurr.y + (v2y / len2) * r;

    cmds.push(`L ${inX.toFixed(1)} ${inY.toFixed(1)}`);
    cmds.push(`Q ${pCurr.x.toFixed(1)} ${pCurr.y.toFixed(1)} ${outX.toFixed(1)} ${outY.toFixed(1)}`);
  }

  const last = pts[pts.length - 1];
  cmds.push(`L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`);
  return cmds.join(' ');
}

function rectsOverlapWithPad(a: Rect, b: Rect, pad: number): boolean {
  return (
    Math.min(a.x + a.w, b.x + b.w + pad) - Math.max(a.x, b.x - pad) > 0 &&
    Math.min(a.y + a.h, b.y + b.h + pad) - Math.max(a.y, b.y - pad) > 0
  );
}

interface PendingEdgeRoute {
  index: number;
  edge: CrossRepoEdge;
  src: ElkRepoNodeBox;
  dst: ElkRepoNodeBox;
  srcLayerIdx: number;
  dstLayerIdx: number;
  pairKey: string;
  pairPos: number;
  isMultiPair: boolean;
  offsetSign: number;
  offsetMagnitude: number;
  sourceSide: Side;
  targetSide: Side;
  routeKind: 'same-layer-adjacent' | 'same-layer' | 'adjacent-layer' | 'skip-layer';
  sameLayerDir: -1 | 1;
  bypassSide: 'left' | 'right';
}

export async function computeElkCrossRepoLayout(
  involvedRepoIds: CoreRepoId[],
  edges: CrossRepoEdge[],
): Promise<ElkCrossRepoLayout> {
  const uniqueIds = Array.from(new Set(involvedRepoIds)).filter((id) => Boolean(CORE_REPOS[id]));

  const byLayer = new Map<LayerId, CoreRepoId[]>();
  for (const layer of LAYER_SEQUENCE) {
    byLayer.set(layer, []);
  }
  for (const id of uniqueIds) {
    const meta = CORE_REPOS[id];
    byLayer.get(meta.layer)?.push(id);
  }

  const presentLayers = LAYER_SEQUENCE.filter((layer) => (byLayer.get(layer)?.length ?? 0) > 0);
  const layerIndexMap = new Map<LayerId, number>();
  presentLayers.forEach((layer, idx) => layerIndexMap.set(layer, idx));

  const nodeWidths = new Map<CoreRepoId, number>();
  const nodeSubLabels = new Map<CoreRepoId, string>();
  for (const id of uniqueIds) {
    const meta = CORE_REPOS[id];
    const basename = meta.name.replace(/^openbmc\//, '');
    const subLabel = formatRepoSubLabel(meta);
    nodeSubLabels.set(id, subLabel);
    const w = Math.max(
      196,
      Math.ceil(estimateTextWidth(basename, 13.5) * 1.12) + 40,
      Math.ceil(estimateTextWidth(subLabel, 11) * 1.08) + 32,
    );
    nodeWidths.set(id, w);
  }

  // Group edges by unordered pair up front so adjacent horizontal spacing knows single vs multi-pair edges
  const pairGroups = new Map<string, number[]>();
  edges.forEach((edge, idx) => {
    const key = [edge.from, edge.to].sort().join('::');
    const list = pairGroups.get(key) ?? [];
    list.push(idx);
    pairGroups.set(key, list);
  });

  // Order nodes cleanly within each layer using ELK
  const orderedByLayer = new Map<LayerId, CoreRepoId[]>();
  for (const layer of presentLayers) {
    const ids = byLayer.get(layer) ?? [];
    if (ids.length <= 1) {
      orderedByLayer.set(layer, ids);
      continue;
    }

    const idSet = new Set(ids);
    const intraEdges = edges
      .map((e, idx) => ({ e, idx }))
      .filter(({ e }) => idSet.has(e.from) && idSet.has(e.to) && e.from !== e.to);

    const elkGraph: ElkNode = {
      id: `layer-${layer}`,
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': 'RIGHT',
        'elk.spacing.nodeNode': String(NODE_GAP_X),
      },
      children: ids.map((id) => ({
        id,
        width: nodeWidths.get(id) ?? 248,
        height: NODE_HEIGHT,
      })),
      edges: intraEdges.map(({ e, idx }) => ({
        id: `intra-${idx}`,
        sources: [e.from],
        targets: [e.to],
      })),
    };

    const laidOut = await elk.layout(elkGraph);
    const sorted = [...(laidOut.children ?? [])].sort((a, b) => (a.x ?? 0) - (b.x ?? 0));
    orderedByLayer.set(
      layer,
      sorted.map((c) => c.id as CoreRepoId),
    );
  }

  const groupDimensions = presentLayers.map((layer) => {
    const ids = orderedByLayer.get(layer) ?? [];
    const label = LAYER_LABELS[layer];
    const headerBadgeW = Math.max(132, Math.ceil(estimateTextWidth(label, 11) * 1.04) + 22);
    if (ids.length > 0) {
      const firstId = ids[0];
      nodeWidths.set(firstId, Math.max(nodeWidths.get(firstId) ?? 196, headerBadgeW + 40));
    }

    const colGaps: number[] = [];
    for (let col = 0; col < ids.length - 1; col++) {
      const aId = ids[col];
      const bId = ids[col + 1];
      const pairKey = [aId, bId].sort().join('::');
      const members = pairGroups.get(pairKey) ?? [];
      let gap = NODE_GAP_X;
      if (members.length === 1) {
        const adjEdge = edges[members[0]];
        const lines = wrapProtocolLabel(adjEdge.protocol, 168);
        const maxLineW = Math.max(...lines.map((ln) => estimateTextWidth(ln, 11)));
        const pillW = Math.max(96, Math.ceil(maxLineW * 1.1) + 32);
        gap = Math.max(NODE_GAP_X, pillW + 44);
      }
      colGaps.push(gap);
    }

    const nodesRowW =
      ids.reduce((acc, id) => acc + (nodeWidths.get(id) ?? 196), 0) +
      colGaps.reduce((acc, g) => acc + g, 0);
    const w = Math.max(nodesRowW + LAYER_SIDE_PAD * 2, headerBadgeW + LAYER_SIDE_PAD * 2);
    const h = LAYER_HEADER_H + NODE_HEIGHT + LAYER_BOTTOM_PAD;
    return { layer, ids, colGaps, label, headerBadgeW, w, h, nodesRowW };
  });

  const maxGroupW = groupDimensions.reduce((m, g) => Math.max(m, g.w), 0);
  const canvasWidth = Math.max(780, maxGroupW + OUTER_CORRIDOR_MARGIN * 2);

  const layerGroups: ElkLayerGroupRect[] = [];
  const nodes: ElkRepoNodeBox[] = [];
  const nodeMap = new Map<CoreRepoId, ElkRepoNodeBox>();

  let curY = 36;
  for (const gd of groupDimensions) {
    const groupX = Math.round((canvasWidth - gd.w) / 2);
    const groupRect: ElkLayerGroupRect = {
      id: `layer-${gd.layer}`,
      layer: gd.layer,
      label: gd.label,
      x: groupX,
      y: curY,
      w: gd.w,
      h: gd.h,
      headerH: LAYER_HEADER_H,
      headerBadgeW: gd.headerBadgeW,
    };
    layerGroups.push(groupRect);

    let curX = groupX + Math.round((gd.w - gd.nodesRowW) / 2);
    const nodeY = curY + LAYER_HEADER_H;

    gd.ids.forEach((id, colIdx) => {
      const meta = CORE_REPOS[id];
      const w = nodeWidths.get(id) ?? 196;
      const box: ElkRepoNodeBox = {
        id,
        meta,
        prefix: meta.name.startsWith('openbmc/') ? 'openbmc/' : '',
        basename: meta.name.replace(/^openbmc\//, ''),
        subLabel: nodeSubLabels.get(id) ?? meta.layerLabel,
        layer: gd.layer,
        col: colIdx,
        layerCount: gd.ids.length,
        x: curX,
        y: nodeY,
        w,
        h: NODE_HEIGHT,
      };
      nodes.push(box);
      nodeMap.set(id, box);
      curX += w + (gd.colGaps[colIdx] ?? NODE_GAP_X);
    });

    curY += gd.h + LAYER_GAP_Y;
  }

  const headerBadgeRects: Rect[] = layerGroups.map((g) => ({
    x: g.x + 10,
    y: g.y + 6,
    w: g.headerBadgeW + 12,
    h: 30,
  }));
  const headerBadgeByLayer = new Map<LayerId, Rect>();
  layerGroups.forEach((g, idx) => headerBadgeByLayer.set(g.layer, headerBadgeRects[idx]));

  const minGroupX = Math.min(...layerGroups.map((g) => g.x));
  const maxGroupRight = Math.max(...layerGroups.map((g) => g.x + g.w));

  // Pass 1: Classify every edge's route geometry and handles
  const pendingEdges: PendingEdgeRoute[] = [];
  let sameLayerMidCounter = 0;

  edges.forEach((edge, index) => {
    const src = nodeMap.get(edge.from);
    const dst = nodeMap.get(edge.to);
    if (!src || !dst) return;

    const srcLayerIdx = layerIndexMap.get(src.layer) ?? 0;
    const dstLayerIdx = layerIndexMap.get(dst.layer) ?? 0;

    const pairKey = [edge.from, edge.to].sort().join('::');
    const pairMembers = pairGroups.get(pairKey) ?? [index];
    const pairPos = pairMembers.indexOf(index);
    const isMultiPair = pairMembers.length >= 2;
    const offsetSign = isMultiPair ? (pairPos % 2 === 0 ? -1 : 1) : 0;
    const offsetMagnitude = isMultiPair ? 36 + Math.floor(pairPos / 2) * 28 : 0;

    let routeKind: PendingEdgeRoute['routeKind'] = 'adjacent-layer';
    let sameLayerDir: -1 | 1 = -1;
    let bypassSide: 'left' | 'right' = 'left';
    let sourceSide: Side = 'bottom';
    let targetSide: Side = 'top';

    if (srcLayerIdx === dstLayerIdx) {
      if (Math.abs(src.col - dst.col) === 1 && !isMultiPair) {
        routeKind = 'same-layer-adjacent';
        if (src.col < dst.col) {
          sourceSide = 'right';
          targetSide = 'left';
        } else {
          sourceSide = 'left';
          targetSide = 'right';
        }
      } else {
        routeKind = 'same-layer';
        if (isMultiPair) {
          sameLayerDir = pairPos % 2 === 0 ? -1 : 1;
        } else if (srcLayerIdx === 0) {
          sameLayerDir = -1;
        } else if (srcLayerIdx === presentLayers.length - 1) {
          sameLayerDir = 1;
        } else {
          sameLayerDir = sameLayerMidCounter++ % 2 === 0 ? -1 : 1;
        }
        sourceSide = sameLayerDir < 0 ? 'top' : 'bottom';
        targetSide = sameLayerDir < 0 ? 'top' : 'bottom';
      }
    } else if (Math.abs(srcLayerIdx - dstLayerIdx) === 1) {
      routeKind = 'adjacent-layer';
      const goingDown = srcLayerIdx < dstLayerIdx;
      sourceSide = goingDown ? 'bottom' : 'top';
      targetSide = goingDown ? 'top' : 'bottom';
    } else {
      routeKind = 'skip-layer';
      const avgCx = (src.x + src.w / 2 + (dst.x + dst.w / 2)) / 2;
      bypassSide = avgCx <= canvasWidth / 2 ? 'left' : 'right';

      const goingDown = srcLayerIdx < dstLayerIdx;
      if (bypassSide === 'left' && src.col === 0) {
        sourceSide = 'left';
      } else if (bypassSide === 'right' && src.col === src.layerCount - 1) {
        sourceSide = 'right';
      } else {
        sourceSide = goingDown ? 'bottom' : 'top';
      }

      if (bypassSide === 'left' && dst.col === 0) {
        targetSide = 'left';
      } else if (bypassSide === 'right' && dst.col === dst.layerCount - 1) {
        targetSide = 'right';
      } else {
        targetSide = goingDown ? 'top' : 'bottom';
      }
    }

    pendingEdges.push({
      index,
      edge,
      src,
      dst,
      srcLayerIdx,
      dstLayerIdx,
      pairKey,
      pairPos,
      isMultiPair,
      offsetSign,
      offsetMagnitude,
      sourceSide,
      targetSide,
      routeKind,
      sameLayerDir,
      bypassSide,
    });
  });

  // Pass 2: Distribute ports cleanly along each (nodeId, side) without touching layer header badges
  interface PortSlot {
    edgeIdx: number;
    role: 'src' | 'dst';
    sortKey: number;
  }
  const portMap = new Map<string, PortSlot[]>();
  const registerPort = (nodeId: CoreRepoId, side: Side, slot: PortSlot) => {
    const key = `${nodeId}::${side}`;
    const list = portMap.get(key) ?? [];
    list.push(slot);
    portMap.set(key, list);
  };

  for (const pe of pendingEdges) {
    registerPort(pe.src.id, pe.sourceSide, {
      edgeIdx: pe.index,
      role: 'src',
      sortKey: pe.dst.x + pe.dst.w / 2 + pe.index * 0.01,
    });
    registerPort(pe.dst.id, pe.targetSide, {
      edgeIdx: pe.index,
      role: 'dst',
      sortKey: pe.src.x + pe.src.w / 2 + pe.index * 0.01,
    });
  }

  const assignedPorts = new Map<string, Point2D>();
  for (const [key, slots] of portMap.entries()) {
    const [nodeId, side] = key.split('::') as [CoreRepoId, Side];
    const node = nodeMap.get(nodeId);
    if (!node) continue;

    slots.sort((a, b) => a.sortKey - b.sortKey);

    if (side === 'top' || side === 'bottom') {
      let minPortX = node.x + 24;
      const maxPortX = node.x + node.w - 18;

      if (side === 'top') {
        // Avoid intersecting layer header badge above leftmost node
        const badge = headerBadgeByLayer.get(node.layer);
        if (badge) {
          const safeAfterBadge = badge.x + badge.w + 12;
          if (node.x - 4 < safeAfterBadge && safeAfterBadge < maxPortX) {
            minPortX = Math.max(minPortX, safeAfterBadge);
          }
        }
      }

      const span = Math.max(0, maxPortX - minPortX);
      slots.forEach((slot, pos) => {
        const px =
          slots.length === 1
            ? (minPortX + maxPortX) / 2
            : minPortX + (pos / (slots.length - 1)) * span;
        const py = side === 'top' ? node.y : node.y + node.h;
        assignedPorts.set(`${slot.edgeIdx}:${slot.role}`, { x: px, y: py });
      });
    } else {
      const minPortY = node.y + 20;
      const maxPortY = node.y + node.h - 20;
      const span = Math.max(0, maxPortY - minPortY);
      slots.forEach((slot, pos) => {
        const px = side === 'left' ? node.x : node.x + node.w;
        const py =
          slots.length === 1
            ? (minPortY + maxPortY) / 2
            : minPortY + (pos / (slots.length - 1)) * span;
        assignedPorts.set(`${slot.edgeIdx}:${slot.role}`, { x: px, y: py });
      });
    }
  }

  // Pass 3: Allocate non-overlapping orthogonal corridor lanes
  const adjGapBuckets = new Map<string, PendingEdgeRoute[]>();
  const sameLayerBuckets = new Map<string, PendingEdgeRoute[]>();
  const leftCorridorList: PendingEdgeRoute[] = [];
  const rightCorridorList: PendingEdgeRoute[] = [];

  for (const pe of pendingEdges) {
    if (pe.routeKind === 'same-layer-adjacent') {
      continue;
    }
    if (pe.routeKind === 'same-layer') {
      const key = `${pe.srcLayerIdx}:${pe.sameLayerDir}`;
      const list = sameLayerBuckets.get(key) ?? [];
      list.push(pe);
      sameLayerBuckets.set(key, list);
    } else if (pe.routeKind === 'adjacent-layer') {
      const minL = Math.min(pe.srcLayerIdx, pe.dstLayerIdx);
      const maxL = Math.max(pe.srcLayerIdx, pe.dstLayerIdx);
      const key = `${minL}-${maxL}`;
      const list = adjGapBuckets.get(key) ?? [];
      list.push(pe);
      adjGapBuckets.set(key, list);
    } else {
      if (pe.bypassSide === 'left') {
        leftCorridorList.push(pe);
      } else {
        rightCorridorList.push(pe);
      }
      // Reserve entry/exit lanes inside the two boundary gaps touched by vertical bypass
      const goingDown = pe.srcLayerIdx < pe.dstLayerIdx;
      const srcGapMin = goingDown ? pe.srcLayerIdx : pe.srcLayerIdx - 1;
      const dstGapMin = goingDown ? pe.dstLayerIdx - 1 : pe.dstLayerIdx;
      if (pe.sourceSide === 'top' || pe.sourceSide === 'bottom') {
        const key = `${srcGapMin}-${srcGapMin + 1}`;
        const list = adjGapBuckets.get(key) ?? [];
        list.push(pe);
        adjGapBuckets.set(key, list);
      }
      if (pe.targetSide === 'top' || pe.targetSide === 'bottom') {
        const key = `${dstGapMin}-${dstGapMin + 1}`;
        const list = adjGapBuckets.get(key) ?? [];
        list.push(pe);
        adjGapBuckets.set(key, list);
      }
    }
  }

  // Assign staggered same-layer U-channels strictly outside layer group bounds
  const sameLayerChannelY = new Map<number, number>();
  const gapReservedTop = new Map<number, number>();
  const gapReservedBot = new Map<number, number>();
  for (const [key, list] of sameLayerBuckets.entries()) {
    const [layerIdxStr, dirStr] = key.split(':');
    const layerIdx = Number(layerIdxStr);
    const dir = Number(dirStr);
    const group = layerGroups[layerIdx];
    if (!group) continue;

    list.forEach((pe, idx) => {
      const offset = 24 + idx * 30;
      const y = dir < 0 ? group.y - offset : group.y + group.h + offset;
      sameLayerChannelY.set(pe.index, y);
      if (dir > 0 && layerIdx < layerGroups.length - 1) {
        gapReservedTop.set(layerIdx, Math.max(gapReservedTop.get(layerIdx) ?? 0, y + 18));
      } else if (dir < 0 && layerIdx > 0) {
        const gapTopIdx = layerIdx - 1;
        const prevBot = gapReservedBot.get(gapTopIdx);
        gapReservedBot.set(gapTopIdx, prevBot === undefined ? y - 18 : Math.min(prevBot, y - 18));
      }
    });
  }

  // Assign staggered Y lanes in every inter-layer gap (respecting any U-channel inside that gap)
  const edgeGapLaneY = new Map<string, number>();
  for (const [gapKey, list] of adjGapBuckets.entries()) {
    const [topIdxStr] = gapKey.split('-');
    const topIdx = Number(topIdxStr);
    const topGroup = layerGroups[topIdx];
    const botGroup = layerGroups[topIdx + 1];
    if (!topGroup || !botGroup) continue;

    const gapTop = Math.max(topGroup.y + topGroup.h + 14, gapReservedTop.get(topIdx) ?? -Infinity);
    const gapBot = Math.min(botGroup.y - 14, gapReservedBot.get(topIdx) ?? Infinity);
    const midY = (gapTop + gapBot) / 2;

    list.forEach((pe, idx) => {
      const y =
        list.length === 1
          ? midY
          : gapTop + (idx / Math.max(1, list.length - 1)) * Math.max(8, gapBot - gapTop);
      edgeGapLaneY.set(`${pe.index}:${gapKey}`, y);
    });
  }

  // Assign tight local skip-layer outer X lanes around actual intermediate obstacles
  const bypassCorridorX = new Map<number, number>();
  const placedLeftLanes: { x: number; minL: number; maxL: number }[] = [];
  const placedRightLanes: { x: number; minL: number; maxL: number }[] = [];

  const sortedLeft = [...leftCorridorList].sort(
    (a, b) =>
      Math.abs(a.srcLayerIdx - a.dstLayerIdx) - Math.abs(b.srcLayerIdx - b.dstLayerIdx) ||
      a.index - b.index,
  );
  for (const pe of sortedLeft) {
    const minL = Math.min(pe.srcLayerIdx, pe.dstLayerIdx);
    const maxL = Math.max(pe.srcLayerIdx, pe.dstLayerIdx);
    let localMinX = Infinity;
    for (let k = minL + 1; k < maxL; k++) {
      localMinX = Math.min(localMinX, layerGroups[k].x);
    }
    if (pe.sourceSide === 'left') localMinX = Math.min(localMinX, pe.src.x);
    if (pe.targetSide === 'left') localMinX = Math.min(localMinX, pe.dst.x);
    if (!Number.isFinite(localMinX)) localMinX = minGroupX;

    let candX = localMinX - 38;
    let adjusted = true;
    while (adjusted) {
      adjusted = false;
      for (const lane of placedLeftLanes) {
        const spansTouch = Math.min(maxL, lane.maxL) >= Math.max(minL, lane.minL);
        if (spansTouch && Math.abs(candX - lane.x) < 38) {
          candX = Math.min(candX, lane.x - 40);
          adjusted = true;
        }
      }
    }
    placedLeftLanes.push({ x: candX, minL, maxL });
    bypassCorridorX.set(pe.index, candX);
  }

  const sortedRight = [...rightCorridorList].sort(
    (a, b) =>
      Math.abs(a.srcLayerIdx - a.dstLayerIdx) - Math.abs(b.srcLayerIdx - b.dstLayerIdx) ||
      a.index - b.index,
  );
  for (const pe of sortedRight) {
    const minL = Math.min(pe.srcLayerIdx, pe.dstLayerIdx);
    const maxL = Math.max(pe.srcLayerIdx, pe.dstLayerIdx);
    let localMaxRight = -Infinity;
    for (let k = minL + 1; k < maxL; k++) {
      localMaxRight = Math.max(localMaxRight, layerGroups[k].x + layerGroups[k].w);
    }
    if (pe.sourceSide === 'right') localMaxRight = Math.max(localMaxRight, pe.src.x + pe.src.w);
    if (pe.targetSide === 'right') localMaxRight = Math.max(localMaxRight, pe.dst.x + pe.dst.w);
    if (!Number.isFinite(localMaxRight)) localMaxRight = maxGroupRight;

    let candX = localMaxRight + 38;
    let adjusted = true;
    while (adjusted) {
      adjusted = false;
      for (const lane of placedRightLanes) {
        const spansTouch = Math.min(maxL, lane.maxL) >= Math.max(minL, lane.minL);
        if (spansTouch && Math.abs(candX - lane.x) < 38) {
          candX = Math.max(candX, lane.x + 40);
          adjusted = true;
        }
      }
    }
    placedRightLanes.push({ x: candX, minL, maxL });
    bypassCorridorX.set(pe.index, candX);
  }

  // Pass 4: Build orthogonal waypoints & anchor candidate on longest clear segment
  const edgeLayouts: ElkEdgeLayout[] = [];

  for (const pe of pendingEdges) {
    const startPt = assignedPorts.get(`${pe.index}:src`) ?? {
      x: pe.src.x + pe.src.w / 2,
      y: pe.src.y + pe.src.h,
    };
    const endPt = assignedPorts.get(`${pe.index}:dst`) ?? {
      x: pe.dst.x + pe.dst.w / 2,
      y: pe.dst.y,
    };

    const sx = startPt.x;
    const sy = startPt.y;
    const ex = endPt.x;
    const ey = endPt.y;

    let waypoints: Point2D[];
    let anchorX = (sx + ex) / 2;
    let anchorY = (sy + ey) / 2;

    if (pe.routeKind === 'same-layer-adjacent') {
      if (Math.abs(sy - ey) <= 0.5) {
        const y = (sy + ey) / 2;
        waypoints = [
          { x: sx, y },
          { x: ex, y },
        ];
        anchorX = (sx + ex) / 2;
        anchorY = y;
      } else {
        const midX = (sx + ex) / 2;
        waypoints = [
          { x: sx, y: sy },
          { x: midX, y: sy },
          { x: midX, y: ey },
          { x: ex, y: ey },
        ];
        anchorX = midX;
        anchorY = (sy + ey) / 2;
      }
    } else if (pe.routeKind === 'same-layer') {
      const channelY = sameLayerChannelY.get(pe.index) ?? (pe.sameLayerDir < 0 ? sy - 42 : sy + 42);
      waypoints = [
        { x: sx, y: sy },
        { x: sx, y: channelY },
        { x: ex, y: channelY },
        { x: ex, y: ey },
      ];
      const frac = pe.isMultiPair ? (pe.pairPos % 2 === 0 ? 0.42 : 0.58) : 0.5;
      anchorX = sx + (ex - sx) * frac;
      anchorY = channelY;
    } else if (pe.routeKind === 'adjacent-layer') {
      const minL = Math.min(pe.srcLayerIdx, pe.dstLayerIdx);
      const gapKey = `${minL}-${minL + 1}`;
      const laneY = edgeGapLaneY.get(`${pe.index}:${gapKey}`) ?? (sy + ey) / 2;
      waypoints = [
        { x: sx, y: sy },
        { x: sx, y: laneY },
        { x: ex, y: laneY },
        { x: ex, y: ey },
      ];
      if (Math.abs(ex - sx) > 84) {
        const frac = pe.isMultiPair ? (pe.pairPos % 2 === 0 ? 0.4 : 0.6) : 0.5;
        anchorX = sx + (ex - sx) * frac;
        anchorY = laneY;
      } else {
        anchorX = (sx + ex) / 2;
        anchorY = laneY;
      }
    } else {
      // Skip-layer outer corridor bypass (never crosses intermediate layers!)
      const corridorX =
        bypassCorridorX.get(pe.index) ??
        (pe.bypassSide === 'left' ? minGroupX - 52 : maxGroupRight + 52);

      const goingDown = pe.srcLayerIdx < pe.dstLayerIdx;
      const srcGapMin = goingDown ? pe.srcLayerIdx : pe.srcLayerIdx - 1;
      const dstGapMin = goingDown ? pe.dstLayerIdx - 1 : pe.dstLayerIdx;
      const srcGapKey = `${srcGapMin}-${srcGapMin + 1}`;
      const dstGapKey = `${dstGapMin}-${dstGapMin + 1}`;

      const pts: Point2D[] = [{ x: sx, y: sy }];
      let entryY = sy;
      if (pe.sourceSide === 'top' || pe.sourceSide === 'bottom') {
        entryY =
          edgeGapLaneY.get(`${pe.index}:${srcGapKey}`) ??
          (pe.sourceSide === 'top' ? sy - 44 : sy + 44);
        pts.push({ x: sx, y: entryY });
      }
      pts.push({ x: corridorX, y: entryY });

      let exitY = ey;
      if (pe.targetSide === 'top' || pe.targetSide === 'bottom') {
        exitY =
          edgeGapLaneY.get(`${pe.index}:${dstGapKey}`) ??
          (pe.targetSide === 'top' ? ey - 44 : ey + 44);
      }
      pts.push({ x: corridorX, y: exitY });
      if (pe.targetSide === 'top' || pe.targetSide === 'bottom') {
        pts.push({ x: ex, y: exitY });
      }
      pts.push({ x: ex, y: ey });

      waypoints = pts;
      const frac = pe.isMultiPair ? (pe.pairPos % 2 === 0 ? 0.38 : 0.62) : 0.5;
      anchorX = corridorX;
      anchorY = entryY + (exitY - entryY) * frac;
    }

    const lines = wrapProtocolLabel(pe.edge.protocol, 168);
    const maxLineW = Math.max(...lines.map((ln) => estimateTextWidth(ln, 11)));
    const pillW = Math.max(96, Math.ceil(maxLineW * 1.1) + 32);
    const pillH = lines.length > 1 ? 38 : 26;

    const pathD = buildRoundedOrthogonalPath(waypoints, 10);

    edgeLayouts.push({
      index: pe.index,
      id: `edge-${pe.index}-${pe.edge.from}-${pe.edge.to}`,
      edge: pe.edge,
      routeKind: pe.routeKind,
      pairKey: pe.pairKey,
      offsetSign: pe.offsetSign,
      offsetMagnitude: pe.offsetMagnitude,
      sourceHandle: pe.sourceSide,
      targetHandle: pe.targetSide,
      sx,
      sy,
      cx: anchorX,
      cy: anchorY,
      ex,
      ey,
      waypoints,
      pathD,
      anchorX,
      anchorY,
      pillX: anchorX - pillW / 2,
      pillY: anchorY - pillH / 2,
      pillW,
      pillH,
      lines,
      displaced: false,
    });
  }

  // Pass 5: Deterministic spiral displacement for edge label pills
  let routeMinX = Math.min(...layerGroups.map((g) => g.x));
  let routeMaxX = Math.max(...layerGroups.map((g) => g.x + g.w));
  for (const el of edgeLayouts) {
    for (const pt of el.waypoints) {
      routeMinX = Math.min(routeMinX, pt.x);
      routeMaxX = Math.max(routeMaxX, pt.x);
    }
  }
  const pillMinBoundX = routeMinX - 180;
  const pillMaxBoundX = routeMaxX + 180;

  const placedPills: { rect: Rect; pairKey: string }[] = [];

  for (const el of edgeLayouts) {
    const startX = el.anchorX - el.pillW / 2;
    const startY = el.anchorY - el.pillH / 2;

    const isValidPosition = (candX: number, candY: number): boolean => {
      if (candX < pillMinBoundX || candX + el.pillW > pillMaxBoundX) {
        return false;
      }
      const cand: Rect = { x: candX, y: candY, w: el.pillW, h: el.pillH };

      for (const node of nodes) {
        if (rectsOverlapWithPad(cand, node, 10)) return false;
      }
      for (const badge of headerBadgeRects) {
        if (rectsOverlapWithPad(cand, badge, 8)) return false;
      }
      for (const placed of placedPills) {
        if (rectsOverlapWithPad(cand, placed.rect, 8)) return false;
        if (placed.pairKey === el.pairKey) {
          const cxA = cand.x + cand.w / 2;
          const cyA = cand.y + cand.h / 2;
          const cxB = placed.rect.x + placed.rect.w / 2;
          const cyB = placed.rect.y + placed.rect.h / 2;
          if (Math.hypot(cxA - cxB, cyA - cyB) < 24) return false;
        }
      }
      return true;
    };

    let chosenX = Math.max(pillMinBoundX, Math.min(pillMaxBoundX - el.pillW, startX));
    let chosenY = startY;

    if (!isValidPosition(chosenX, chosenY)) {
      let found = false;
      for (let step = 1; step <= 520; step++) {
        const angle = step * 0.52;
        const radius = 8 + step * 4.2;
        const testX = startX + Math.cos(angle) * radius;
        const testY = startY + Math.sin(angle) * radius;
        if (isValidPosition(testX, testY)) {
          chosenX = testX;
          chosenY = testY;
          found = true;
          break;
        }
      }
      if (!found) {
        const maxBottom = Math.max(
          ...layerGroups.map((g) => g.y + g.h),
          ...placedPills.map((p) => p.rect.y + p.rect.h),
        );
        chosenX = Math.max(pillMinBoundX, Math.min(pillMaxBoundX - el.pillW, startX));
        chosenY = maxBottom + 18;
      }
    }

    el.pillX = chosenX;
    el.pillY = chosenY;
    placedPills.push({
      rect: { x: el.pillX, y: el.pillY, w: el.pillW, h: el.pillH },
      pairKey: el.pairKey,
    });
  }

  // Pass 6: Normalize horizontal & vertical bounds tightly around actual content
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const g of layerGroups) {
    minX = Math.min(minX, g.x);
    maxX = Math.max(maxX, g.x + g.w);
    minY = Math.min(minY, g.y);
    maxY = Math.max(maxY, g.y + g.h);
  }
  for (const el of edgeLayouts) {
    minX = Math.min(minX, el.pillX);
    maxX = Math.max(maxX, el.pillX + el.pillW);
    minY = Math.min(minY, el.pillY);
    maxY = Math.max(maxY, el.pillY + el.pillH);
    for (const pt of el.waypoints) {
      minX = Math.min(minX, pt.x);
      maxX = Math.max(maxX, pt.x);
      minY = Math.min(minY, pt.y);
      maxY = Math.max(maxY, pt.y);
    }
  }

  const shiftX = Math.round(24 - minX);
  const shiftY = Math.round(24 - minY);

  if (shiftX !== 0 || shiftY !== 0) {
    for (const g of layerGroups) {
      g.x += shiftX;
      g.y += shiftY;
    }
    for (const n of nodes) {
      n.x += shiftX;
      n.y += shiftY;
    }
    for (const el of edgeLayouts) {
      el.sx += shiftX;
      el.sy += shiftY;
      el.cx += shiftX;
      el.cy += shiftY;
      el.ex += shiftX;
      el.ey += shiftY;
      el.anchorX += shiftX;
      el.anchorY += shiftY;
      el.pillX += shiftX;
      el.pillY += shiftY;
      el.waypoints = el.waypoints.map((pt) => ({ x: pt.x + shiftX, y: pt.y + shiftY }));
      el.pathD = buildRoundedOrthogonalPath(el.waypoints, 10);
    }
  }

  for (const el of edgeLayouts) {
    const pillCx = el.pillX + el.pillW / 2;
    const pillCy = el.pillY + el.pillH / 2;
    el.displaced = Math.hypot(pillCx - el.anchorX, pillCy - el.anchorY) > 24;
  }

  const finalWidth = Math.max(360, Math.ceil(maxX + shiftX + 24));
  const finalHeight = Math.max(220, Math.ceil(maxY + shiftY + 24));

  return {
    width: finalWidth,
    height: finalHeight,
    layerGroups,
    nodes,
    edges: edgeLayouts,
  };
}
