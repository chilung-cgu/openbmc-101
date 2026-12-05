import { CORE_REPOS } from '../data/repos';
import type { CoreRepoId, CrossRepoEdge, CoreRepoMeta } from '../types/curriculum';

export interface GraphNodeBox {
  id: CoreRepoId;
  meta: CoreRepoMeta;
  prefix: string;
  basename: string;
  x: number;
  y: number;
  w: number;
  h: number;
  row: number;
  col: number;
}

export interface GraphEdgeLayout {
  index: number;
  edge: CrossRepoEdge;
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

export interface CrossRepoLayoutResult {
  width: number;
  height: number;
  nodes: GraphNodeBox[];
  edges: GraphEdgeLayout[];
}

const LAYER_ORDER: Record<string, number> = {
  bsp: 0,
  dbus: 1,
  daemons: 2,
  interfaces: 3,
};

export function estimateTextWidth(text: string, fontSize: number): number {
  let w = 0;
  for (const ch of text) {
    if (/[\u3000-\u9fff\uff00-\uffef]/.test(ch)) {
      w += fontSize * 1.08;
    } else if (/[MW@#%&A-Z_]/.test(ch)) {
      w += fontSize * 0.84;
    } else if (/[ijlItf.,:;!|/ ]/.test(ch)) {
      w += fontSize * 0.44;
    } else {
      w += fontSize * 0.68;
    }
  }
  return w;
}

function wrapProtocolLabel(label: string, maxSingleWidth: number): string[] {
  if (estimateTextWidth(label, 10) <= maxSingleWidth) {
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

function intersectRectBorder(
  cx: number,
  cy: number,
  w: number,
  h: number,
  targetX: number,
  targetY: number,
  pad: number,
): { x: number; y: number } {
  const dx = targetX - cx;
  const dy = targetY - cy;
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) {
    return { x: cx, y: cy };
  }
  const hw = w / 2 + pad;
  const hh = h / 2 + pad;
  const scaleX = Math.abs(dx) > 1e-6 ? hw / Math.abs(dx) : Infinity;
  const scaleY = Math.abs(dy) > 1e-6 ? hh / Math.abs(dy) : Infinity;
  const t = Math.min(scaleX, scaleY);
  return { x: cx + dx * t, y: cy + dy * t };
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

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function aabbOverlap(a: Rect, b: Rect, padA = 0, padB = 0): { ox: number; oy: number } | null {
  const ax1 = a.x - padA;
  const ay1 = a.y - padA;
  const ax2 = a.x + a.w + padA;
  const ay2 = a.y + a.h + padA;

  const bx1 = b.x - padB;
  const by1 = b.y - padB;
  const bx2 = b.x + b.w + padB;
  const by2 = b.y + b.h + padB;

  const ox = Math.min(ax2, bx2) - Math.max(ax1, bx1);
  const oy = Math.min(ay2, by2) - Math.max(ay1, by1);
  if (ox > 0 && oy > 0) {
    return { ox, oy };
  }
  return null;
}

export function computeCrossRepoLayout(
  involvedRepoIds: CoreRepoId[],
  edges: CrossRepoEdge[],
): CrossRepoLayoutResult {
  const grouped = new Map<number, CoreRepoId[]>();
  for (const id of involvedRepoIds) {
    const meta = CORE_REPOS[id];
    if (!meta) continue;
    const layerIdx = LAYER_ORDER[meta.layer] ?? 2;
    const list = grouped.get(layerIdx) ?? [];
    list.push(id);
    grouped.set(layerIdx, list);
  }

  const sortedLayerKeys = Array.from(grouped.keys()).sort((a, b) => b - a);
  const nodeH = 72;
  const gapX = 52;
  const rowStepY = 178;

  const nodeWidths = new Map<CoreRepoId, number>();
  for (const id of involvedRepoIds) {
    const meta = CORE_REPOS[id];
    if (!meta) continue;
    const basename = meta.name.replace(/^openbmc\//, '');
    const w = Math.max(
      198,
      Math.ceil(
        Math.max(
          estimateTextWidth(basename, 11.5) * 1.06,
          estimateTextWidth(meta.layerLabel, 9.5) * 1.04,
        ),
      ) + 32,
    );
    nodeWidths.set(id, w);
  }

  let maxRowWidth = 0;
  for (const layerKey of sortedLayerKeys) {
    const items = grouped.get(layerKey) ?? [];
    const totalW =
      items.reduce((acc, id) => acc + (nodeWidths.get(id) ?? 200), 0) +
      Math.max(0, items.length - 1) * gapX;
    if (totalW > maxRowWidth) maxRowWidth = totalW;
  }

  const width = Math.max(840, maxRowWidth + 120);
  const nodeMap = new Map<CoreRepoId, GraphNodeBox>();
  const nodes: GraphNodeBox[] = [];

  sortedLayerKeys.forEach((layerKey, rowIdx) => {
    const items = grouped.get(layerKey) ?? [];
    const totalW =
      items.reduce((acc, id) => acc + (nodeWidths.get(id) ?? 200), 0) +
      Math.max(0, items.length - 1) * gapX;
    let curX = Math.round((width - totalW) / 2);
    const y = 36 + rowIdx * rowStepY;

    items.forEach((id, colIdx) => {
      const meta = CORE_REPOS[id];
      const w = nodeWidths.get(id) ?? 200;
      const box: GraphNodeBox = {
        id,
        meta,
        prefix: meta.name.startsWith('openbmc/') ? 'openbmc/' : '',
        basename: meta.name.replace(/^openbmc\//, ''),
        x: curX,
        y,
        w,
        h: nodeH,
        row: rowIdx,
        col: colIdx,
      };
      nodeMap.set(id, box);
      nodes.push(box);
      curX += w + gapX;
    });
  });

  // Track edge routing counts for clean fan-out & same-row arc tiers
  const outCountBySource = new Map<CoreRepoId, number>();
  const outSeenBySource = new Map<CoreRepoId, number>();
  const pairSeen = new Map<string, number>();

  for (const e of edges) {
    outCountBySource.set(e.from, (outCountBySource.get(e.from) ?? 0) + 1);
  }

  let sameRowMidCounter = 0;
  const sameRowDirCounts = new Map<string, number>();

  const edgeLayouts: GraphEdgeLayout[] = [];

  edges.forEach((edge, index) => {
    const src = nodeMap.get(edge.from);
    const dst = nodeMap.get(edge.to);
    if (!src || !dst) return;

    const srcTotal = outCountBySource.get(edge.from) ?? 1;
    const srcIdx = outSeenBySource.get(edge.from) ?? 0;
    outSeenBySource.set(edge.from, srcIdx + 1);

    const pairKey = [edge.from, edge.to].sort().join('::');
    const pairIdx = pairSeen.get(pairKey) ?? 0;
    pairSeen.set(pairKey, pairIdx + 1);

    const srcCx = src.x + src.w / 2;
    const srcCy = src.y + src.h / 2;
    const dstCx = dst.x + dst.w / 2;
    const dstCy = dst.y + dst.h / 2;

    let sx = srcCx;
    let sy = srcCy;
    let cx = (srcCx + dstCx) / 2;
    let cy = (srcCy + dstCy) / 2;
    let ex = dstCx;
    let ey = dstCy;
    let tMid = 0.5;

    if (src.row === dst.row) {
      // Same-row arc routed strictly outside the row so horizontal gaps stay clear
      let dir = -1;
      if (src.row === 0) {
        dir = -1;
      } else if (src.row === sortedLayerKeys.length - 1) {
        dir = 1;
      } else {
        dir = sameRowMidCounter % 2 === 0 ? -1 : 1;
        sameRowMidCounter += 1;
      }

      const dirRowKey = `${src.row}:${dir}`;
      const tier = sameRowDirCounts.get(dirRowKey) ?? 0;
      sameRowDirCounts.set(dirRowKey, tier + 1);

      const colSpan = Math.abs(src.col - dst.col);
      const lateralShift = (srcIdx - (srcTotal - 1) / 2) * 14;
      sx = srcCx + lateralShift;
      ex = dstCx - lateralShift;
      sy = dir < 0 ? src.y : src.y + src.h;
      ey = dir < 0 ? dst.y - 4 : dst.y + dst.h + 4;
      const arcDepth = 58 + (colSpan - 1) * 32 + tier * 34;
      cx = (sx + ex) / 2;
      cy = sy + dir * arcDepth * 1.35;
      tMid = 0.5;
    } else {
      // Cross-row edge
      const fanShift = (srcIdx - (srcTotal - 1) / 2) * 14;
      const pStart = intersectRectBorder(srcCx + fanShift, srcCy, src.w, src.h, dstCx, dstCy, 0);
      const pEnd = intersectRectBorder(dstCx, dstCy, dst.w, dst.h, srcCx + fanShift, srcCy, 4);
      sx = pStart.x;
      sy = pStart.y;
      ex = pEnd.x;
      ey = pEnd.y;

      const dx = ex - sx;
      const dy = ey - sy;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      let curveOffset = pairIdx > 0 ? (pairIdx % 2 === 1 ? 26 : -26) : 0;
      // Avoid intermediate row nodes when skipping >= 2 rows
      if (Math.abs(src.row - dst.row) >= 2 && curveOffset === 0) {
        curveOffset = sx <= width / 2 ? -56 : 56;
      }
      cx = (sx + ex) / 2 + nx * curveOffset;
      cy = (sy + ey) / 2 + ny * curveOffset;

      if (srcTotal >= 3) {
        const staggers = [0.38, 0.62, 0.5, 0.34, 0.66];
        tMid = staggers[srcIdx % staggers.length];
      } else if (srcTotal === 2) {
        tMid = srcIdx === 0 ? 0.43 : 0.57;
      }
    }

    const lines = wrapProtocolLabel(edge.protocol, 152);
    const maxLineW = Math.max(...lines.map((ln) => estimateTextWidth(ln, 10)));
    const pillW = Math.max(88, Math.ceil(maxLineW) + 22);
    const pillH = lines.length > 1 ? 32 : 22;

    const midPt = evalQuadBezier(sx, sy, cx, cy, ex, ey, tMid);

    edgeLayouts.push({
      index,
      edge,
      sx,
      sy,
      cx,
      cy,
      ex,
      ey,
      pathD: `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`,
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

  // Iterative 2D AABB Collision Resolution (pill vs node, pill vs pill)
  for (let pass = 0; pass < 80; pass++) {
    let moved = false;

    for (const el of edgeLayouts) {
      const pillRect: Rect = { x: el.pillX, y: el.pillY, w: el.pillW, h: el.pillH };

      // 1. Resolve pill vs nodes
      for (const node of nodes) {
        const hit = aabbOverlap(pillRect, node, 4, 10);
        if (hit) {
          moved = true;
          const pillCy = el.pillY + el.pillH / 2;
          const nodeCy = node.y + node.h / 2;
          const pillCx = el.pillX + el.pillW / 2;
          const nodeCx = node.x + node.w / 2;

          if (hit.oy <= hit.ox) {
            el.pillY += pillCy < nodeCy ? -hit.oy : hit.oy;
          } else {
            el.pillX += pillCx < nodeCx ? -hit.ox : hit.ox;
          }
          pillRect.x = el.pillX;
          pillRect.y = el.pillY;
        }
      }
    }

    // 2. Resolve pill vs pill
    for (let i = 0; i < edgeLayouts.length; i++) {
      for (let j = i + 1; j < edgeLayouts.length; j++) {
        const a = edgeLayouts[i];
        const b = edgeLayouts[j];
        const rectA: Rect = { x: a.pillX, y: a.pillY, w: a.pillW, h: a.pillH };
        const rectB: Rect = { x: b.pillX, y: b.pillY, w: b.pillW, h: b.pillH };
        const hit = aabbOverlap(rectA, rectB, 5, 5);
        if (hit) {
          moved = true;
          const aCx = a.pillX + a.pillW / 2;
          const bCx = b.pillX + b.pillW / 2;
          const aCy = a.pillY + a.pillH / 2;
          const bCy = b.pillY + b.pillH / 2;

          if (hit.ox < hit.oy * 1.35) {
            const half = hit.ox / 2 + 1;
            const dir = aCx <= bCx ? -1 : 1;
            a.pillX += dir * half;
            b.pillX -= dir * half;
          } else {
            const half = hit.oy / 2 + 1;
            const dir = aCy <= bCy ? -1 : 1;
            a.pillY += dir * half;
            b.pillY -= dir * half;
          }
        }
      }
    }

    // Keep pills inside horizontal canvas bounds
    for (const el of edgeLayouts) {
      if (el.pillX < 10) el.pillX = 10;
      if (el.pillX + el.pillW > width - 10) el.pillX = width - 10 - el.pillW;
    }

    if (!moved) break;
  }

  // Compute vertical bounds across nodes, curve apexes, and pills so nothing clips
  let minY = Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minY = Math.min(minY, n.y);
    maxY = Math.max(maxY, n.y + n.h);
  }
  for (const el of edgeLayouts) {
    const apex = evalQuadBezier(el.sx, el.sy, el.cx, el.cy, el.ex, el.ey, 0.5);
    minY = Math.min(minY, el.pillY, el.sy, el.ey, apex.y);
    maxY = Math.max(maxY, el.pillY + el.pillH, el.sy, el.ey, apex.y);
  }

  const shiftY = minY < 24 ? Math.ceil(24 - minY) : 0;
  if (shiftY !== 0) {
    for (const n of nodes) {
      n.y += shiftY;
    }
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
    el.displaced = Math.hypot(pillCx - el.anchorX, pillCy - el.anchorY) > 22;
  }

  const height = Math.max(250, Math.ceil(maxY + shiftY + 26));
  return { width, height, nodes, edges: edgeLayouts };
}
