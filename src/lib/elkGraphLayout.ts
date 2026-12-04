import ELK, { type ElkNode } from 'elkjs/lib/elk.bundled.js';
import { CORE_REPOS } from '../data/repos';
import type { CoreRepoId, CoreRepoMeta, CrossRepoEdge, LayerId } from '../types/curriculum';
import { estimateTextWidth } from './graphLayout';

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
  layer: LayerId;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ElkEdgeLayout {
  index: number;
  id: string;
  edge: CrossRepoEdge;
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

const LAYER_SEQUENCE: LayerId[] = ['interfaces', 'daemons', 'dbus', 'bsp'];

const LAYER_LABELS: Record<LayerId, string> = {
  interfaces: '對外介面與 Host 通道',
  daemons: '核心監控與控制 Daemon',
  dbus: 'D-Bus 溝通中樞',
  bsp: '建置與底層 BSP',
};

const NODE_HEIGHT = 84;
const LAYER_HEADER_H = 44;
const LAYER_SIDE_PAD = 32;
const LAYER_BOTTOM_PAD = 24;
const NODE_GAP_X = 64;
const LAYER_GAP_Y = 104;

const elk = new ELK();

function wrapProtocolLabel(label: string, maxSingleWidth: number): string[] {
  if (estimateTextWidth(label, 10.5) <= maxSingleWidth) {
    return [label];
  }
  const mid = Math.floor(label.length / 2);
  let bestSplit = -1;
  let bestDist = Infinity;
  for (let i = 2; i < label.length - 2; i++) {
    const ch = label[i];
    if (ch === '/' || ch === ' ' || ch === '.') {
      const dist = Math.abs(i - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestSplit = ch === '/' ? i + 1 : i;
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

function evalQuadBezier(
  p0x: number,
  p0y: number,
  cx: number,
  cy: number,
  p2x: number,
  p2y: number,
  t: number,
): { x: number; y: number } {
  const mt = 1 - t;
  return {
    x: mt * mt * p0x + 2 * mt * t * cx + t * t * p2x,
    y: mt * mt * p0y + 2 * mt * t * cy + t * t * p2y,
  };
}

function rectsOverlapWithPad(a: Rect, b: Rect, pad: number): boolean {
  return (
    Math.min(a.x + a.w, b.x + b.w + pad) - Math.max(a.x, b.x - pad) > 0 &&
    Math.min(a.y + a.h, b.y + b.h + pad) - Math.max(a.y, b.y - pad) > 0
  );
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
  for (const id of uniqueIds) {
    const meta = CORE_REPOS[id];
    const basename = meta.name.replace(/^openbmc\//, '');
    const w = Math.max(224, Math.ceil(estimateTextWidth(basename, 12.5)) + 44);
    nodeWidths.set(id, w);
  }

  // Run ELK layered layout per layer subgraph to order nodes cleanly within each layer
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
        width: nodeWidths.get(id) ?? 224,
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

  // Compute layer group widths and overall canvas width
  const groupDimensions = presentLayers.map((layer) => {
    const ids = orderedByLayer.get(layer) ?? [];
    const nodesRowW =
      ids.reduce((acc, id) => acc + (nodeWidths.get(id) ?? 224), 0) +
      Math.max(0, ids.length - 1) * NODE_GAP_X;
    const label = LAYER_LABELS[layer];
    const headerBadgeW = Math.max(160, Math.ceil(estimateTextWidth(label, 11)) + 28);
    const w = Math.max(nodesRowW + LAYER_SIDE_PAD * 2, headerBadgeW + LAYER_SIDE_PAD * 2);
    const h = LAYER_HEADER_H + NODE_HEIGHT + LAYER_BOTTOM_PAD;
    return { layer, ids, label, headerBadgeW, w, h, nodesRowW };
  });

  const maxGroupW = groupDimensions.reduce((m, g) => Math.max(m, g.w), 0);
  const canvasWidth = Math.max(880, maxGroupW + 64);

  const layerGroups: ElkLayerGroupRect[] = [];
  const nodes: ElkRepoNodeBox[] = [];
  const nodeMap = new Map<CoreRepoId, ElkRepoNodeBox>();

  let curY = 28;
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

    for (const id of gd.ids) {
      const meta = CORE_REPOS[id];
      const w = nodeWidths.get(id) ?? 224;
      const box: ElkRepoNodeBox = {
        id,
        meta,
        prefix: meta.name.startsWith('openbmc/') ? 'openbmc/' : '',
        basename: meta.name.replace(/^openbmc\//, ''),
        layer: gd.layer,
        x: curX,
        y: nodeY,
        w,
        h: NODE_HEIGHT,
      };
      nodes.push(box);
      nodeMap.set(id, box);
      curX += w + NODE_GAP_X;
    }

    curY += gd.h + LAYER_GAP_Y;
  }

  // Group edges by undirected pair for bidirectional / parallel edge separation
  const pairGroups = new Map<string, number[]>();
  edges.forEach((edge, idx) => {
    const key = [edge.from, edge.to].sort().join('::');
    const list = pairGroups.get(key) ?? [];
    list.push(idx);
    pairGroups.set(key, list);
  });

  const outCountBySource = new Map<CoreRepoId, number>();
  const outSeenBySource = new Map<CoreRepoId, number>();
  for (const e of edges) {
    outCountBySource.set(e.from, (outCountBySource.get(e.from) ?? 0) + 1);
  }

  let sameLayerCounter = 0;
  const edgeLayouts: ElkEdgeLayout[] = [];

  edges.forEach((edge, index) => {
    const src = nodeMap.get(edge.from);
    const dst = nodeMap.get(edge.to);
    if (!src || !dst) return;

    const pairKey = [edge.from, edge.to].sort().join('::');
    const pairMembers = pairGroups.get(pairKey) ?? [index];
    const pairPos = pairMembers.indexOf(index);
    const isMultiPair = pairMembers.length >= 2;

    let offsetSign = 0;
    let offsetMagnitude = 0;
    if (isMultiPair) {
      offsetSign = pairPos % 2 === 0 ? -1 : 1;
      offsetMagnitude = 40 + Math.floor(pairPos / 2) * 30;
    }

    const srcTotal = outCountBySource.get(edge.from) ?? 1;
    const srcIdx = outSeenBySource.get(edge.from) ?? 0;
    outSeenBySource.set(edge.from, srcIdx + 1);
    const fanShift = (srcIdx - (srcTotal - 1) / 2) * 16;

    const srcLayerIdx = layerIndexMap.get(src.layer) ?? 0;
    const dstLayerIdx = layerIndexMap.get(dst.layer) ?? 0;

    let sourceHandle: ElkEdgeLayout['sourceHandle'] = 'bottom';
    let targetHandle: ElkEdgeLayout['targetHandle'] = 'top';
    let sx = src.x + src.w / 2;
    let sy = src.y + src.h;
    let ex = dst.x + dst.w / 2;
    let ey = dst.y;
    let cx = (sx + ex) / 2;
    let cy = (sy + ey) / 2;
    let tMid = 0.5;

    if (srcLayerIdx === dstLayerIdx) {
      // Same-layer edge: arc above or below the row so intermediate nodes are never crossed
      const dir = isMultiPair
        ? offsetSign
        : sameLayerCounter++ % 2 === 0
          ? -1
          : 1;
      if (!isMultiPair) {
        offsetSign = dir;
        offsetMagnitude = 36;
      }

      if (dir < 0) {
        sourceHandle = 'top';
        targetHandle = 'top';
        sx = src.x + src.w / 2 + fanShift;
        sy = src.y;
        ex = dst.x + dst.w / 2 - fanShift;
        ey = dst.y;
      } else {
        sourceHandle = 'bottom';
        targetHandle = 'bottom';
        sx = src.x + src.w / 2 + fanShift;
        sy = src.y + src.h;
        ex = dst.x + dst.w / 2 - fanShift;
        ey = dst.y + dst.h;
      }

      const arcDepth = 58 + (isMultiPair ? offsetMagnitude * 0.7 : 0);
      cx = (sx + ex) / 2;
      cy = sy + dir * arcDepth * 1.4;
      tMid = isMultiPair ? (pairPos % 2 === 0 ? 0.42 : 0.58) : 0.5;
    } else {
      // Cross-layer edge
      const goingDown = srcLayerIdx < dstLayerIdx;
      sourceHandle = goingDown ? 'bottom' : 'top';
      targetHandle = goingDown ? 'top' : 'bottom';

      const handleShift = isMultiPair ? offsetSign * 18 : fanShift;
      sx = src.x + src.w / 2 + handleShift;
      sy = goingDown ? src.y + src.h : src.y;
      ex = dst.x + dst.w / 2 + (isMultiPair ? offsetSign * 18 : 0);
      ey = goingDown ? dst.y : dst.y + dst.h;

      const dx = ex - sx;
      const dy = ey - sy;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      let curveOffset = isMultiPair ? offsetSign * offsetMagnitude : 0;
      if (!isMultiPair && Math.abs(srcLayerIdx - dstLayerIdx) >= 2) {
        curveOffset = sx <= canvasWidth / 2 ? -64 : 64;
      }
      cx = (sx + ex) / 2 + nx * curveOffset;
      cy = (sy + ey) / 2 + ny * curveOffset;

      if (isMultiPair) {
        tMid = pairPos % 2 === 0 ? 0.4 : 0.6;
      } else if (srcTotal >= 3) {
        const staggers = [0.38, 0.62, 0.5, 0.34, 0.66];
        tMid = staggers[srcIdx % staggers.length];
      } else if (srcTotal === 2) {
        tMid = srcIdx === 0 ? 0.43 : 0.57;
      }
    }

    const lines = wrapProtocolLabel(edge.protocol, 156);
    const maxLineW = Math.max(...lines.map((ln) => estimateTextWidth(ln, 10.5)));
    const pillW = Math.max(92, Math.ceil(maxLineW) + 24);
    const pillH = lines.length > 1 ? 34 : 24;

    const midPt = evalQuadBezier(sx, sy, cx, cy, ex, ey, tMid);
    const pathD = `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;

    edgeLayouts.push({
      index,
      id: `edge-${index}-${edge.from}-${edge.to}`,
      edge,
      pairKey,
      offsetSign,
      offsetMagnitude,
      sourceHandle,
      targetHandle,
      sx,
      sy,
      cx,
      cy,
      ex,
      ey,
      pathD,
      anchorX: midPt.x,
      anchorY: midPt.y,
      pillX: midPt.x - pillW / 2,
      pillY: midPt.y - pillH / 2,
      pillW,
      pillH,
      lines,
      displaced: false,
    });
  });

  // Deterministic spiral displacement against repo nodes, layer header badges, and placed pills
  const headerBadgeRects: Rect[] = layerGroups.map((g) => ({
    x: g.x + 8,
    y: g.y + 6,
    w: g.headerBadgeW + 10,
    h: 28,
  }));

  const placedPills: { rect: Rect; pairKey: string }[] = [];

  for (const el of edgeLayouts) {
    const startX = el.anchorX - el.pillW / 2;
    const startY = el.anchorY - el.pillH / 2;

    const isValidPosition = (candX: number, candY: number): boolean => {
      if (candX < 8 || candX + el.pillW > canvasWidth - 8) {
        return false;
      }
      const cand: Rect = { x: candX, y: candY, w: el.pillW, h: el.pillH };

      for (const node of nodes) {
        if (rectsOverlapWithPad(cand, node, 8)) return false;
      }
      for (const badge of headerBadgeRects) {
        if (rectsOverlapWithPad(cand, badge, 4)) return false;
      }
      for (const placed of placedPills) {
        if (rectsOverlapWithPad(cand, placed.rect, 6)) return false;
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

    let chosenX = Math.max(8, Math.min(canvasWidth - 8 - el.pillW, startX));
    let chosenY = startY;

    if (!isValidPosition(chosenX, chosenY)) {
      let found = false;
      for (let step = 1; step <= 480; step++) {
        const angle = step * 0.55;
        const radius = 8 + step * 4.5;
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
        chosenX = Math.max(8, Math.min(canvasWidth - 8 - el.pillW, startX));
        chosenY = maxBottom + 16;
      }
    }

    el.pillX = chosenX;
    el.pillY = chosenY;
    placedPills.push({
      rect: { x: el.pillX, y: el.pillY, w: el.pillW, h: el.pillH },
      pairKey: el.pairKey,
    });
  }

  // Normalize vertical bounds so nothing clips above y=24
  let minY = Infinity;
  let maxY = -Infinity;
  for (const g of layerGroups) {
    minY = Math.min(minY, g.y);
    maxY = Math.max(maxY, g.y + g.h);
  }
  for (const el of edgeLayouts) {
    const apex = evalQuadBezier(el.sx, el.sy, el.cx, el.cy, el.ex, el.ey, 0.5);
    minY = Math.min(minY, el.pillY, el.sy, el.ey, apex.y);
    maxY = Math.max(maxY, el.pillY + el.pillH, el.sy, el.ey, apex.y);
  }

  const shiftY = minY < 24 ? Math.ceil(24 - minY) : 0;
  if (shiftY !== 0) {
    for (const g of layerGroups) g.y += shiftY;
    for (const n of nodes) n.y += shiftY;
    for (const el of edgeLayouts) {
      el.sy += shiftY;
      el.cy += shiftY;
      el.ey += shiftY;
      el.anchorY += shiftY;
      el.pillY += shiftY;
      el.pathD = `M ${el.sx.toFixed(1)} ${el.sy.toFixed(1)} Q ${el.cx.toFixed(1)} ${el.cy.toFixed(1)} ${el.ex.toFixed(1)} ${el.ey.toFixed(1)}`;
    }
  }

  for (const el of edgeLayouts) {
    const pillCx = el.pillX + el.pillW / 2;
    const pillCy = el.pillY + el.pillH / 2;
    el.displaced = Math.hypot(pillCx - el.anchorX, pillCy - el.anchorY) > 24;
  }

  const height = Math.max(300, Math.ceil(maxY + shiftY + 28));
  return {
    width: canvasWidth,
    height,
    layerGroups,
    nodes,
    edges: edgeLayouts,
  };
}
