import { describe, expect, it } from 'vitest';
import { CHAPTERS, LESSONS } from '../data/curriculum';
import { CORE_REPOS, CORE_REPO_LIST } from '../data/repos';
import {
  advanceFirmwareUpdate,
  computePidAndThreshold,
  computeStateTransition,
  computeYoctoImagePlan,
  simulateAcPowerRestore,
  simulateUbootBoot,
} from '../lib/simulators';
import { computeCrossRepoLayout, estimateTextWidth } from '../lib/graphLayout';
import { computeElkCrossRepoLayout } from '../lib/elkGraphLayout';
import { ALL_CORE_REPO_IDS, SYSTEM_OVERVIEW_EDGES } from '../data/systemGraph';
import { formatAppHash, parseAppHash } from '../lib/urlHash';
import { createInitialVirtualBmcState, virtualBmcReducer } from '../lib/virtualBmc';

describe('OpenBMC 101 Curriculum & Upstream Integrity', () => {
  it('covers all 15 core OpenBMC repos in registry', () => {
    expect(CORE_REPO_LIST).toHaveLength(15);
  });

  it('has 8 active chapters total with 28 lessons and unique IDs', () => {
    expect(CHAPTERS).toHaveLength(8);
    expect(CHAPTERS.every((c) => c.phase === 1)).toBe(true);
    expect(LESSONS).toHaveLength(28);
    const ids = new Set(LESSONS.map((l) => l.id));
    expect(ids.size).toBe(LESSONS.length);
  });

  it('references only valid core repo IDs and includes analogy for every lesson', () => {
    for (const lesson of LESSONS) {
      expect(lesson.analogy.title.length).toBeGreaterThan(0);
      expect(lesson.analogy.summary.length).toBeGreaterThan(0);
      expect(lesson.upstreamRef.annotatedSnippet).toBeDefined();
      expect(lesson.upstreamRef.annotatedSnippet?.lines.length).toBeGreaterThan(0);
      for (const repoId of lesson.crossRepoGraph.involvedRepoIds) {
        expect(CORE_REPOS[repoId]).toBeDefined();
      }
      for (const edge of lesson.crossRepoGraph.edges) {
        expect(CORE_REPOS[edge.from]).toBeDefined();
        expect(CORE_REPOS[edge.to]).toBeDefined();
      }
      for (const rec of lesson.upstreamRef.recipes) {
        expect(CORE_REPOS[rec.repoId]).toBeDefined();
      }
    }
  });

  it('strictly references only upstream Linux Foundation OpenBMC layers and paths', () => {
    for (const repo of CORE_REPO_LIST) {
      expect(repo.githubSlug.startsWith('openbmc/')).toBe(true);
      expect(
        repo.recipePath.startsWith('meta-phosphor/') || repo.recipePath.startsWith('meta-aspeed/'),
        `${repo.id} recipePath must be upstream`,
      ).toBe(true);
    }
    for (const lesson of LESSONS) {
      for (const rec of lesson.upstreamRef.recipes) {
        expect(
          rec.recipePath.startsWith('meta-phosphor/') || rec.recipePath.startsWith('meta-aspeed/'),
          `${lesson.id} recipe ${rec.recipePath} must be upstream`,
        ).toBe(true);
      }
      if (lesson.upstreamRef.annotatedSnippet) {
        const sp = lesson.upstreamRef.annotatedSnippet.sourcePath;
        expect(
          sp.startsWith('meta-phosphor/') || sp.startsWith('meta-aspeed/'),
          `${lesson.id} snippet sourcePath ${sp} must be upstream`,
        ).toBe(true);
      }
    }
    const serialized = JSON.stringify({ CHAPTERS, LESSONS, CORE_REPO_LIST });
    expect(serialized).not.toMatch(/\/yocto\/|\/home\/[a-z0-9_-]+/i);
  });
});

describe('Simulator Pure Functions', () => {
  it('computes Yocto image packages based on DISTRO_FEATURES', () => {
    const mmcPlan = computeYoctoImagePlan(['phosphor-mmc', 'df-mctp', 'df-pldm'], true);
    expect(mmcPlan.packages).toContain('pldm');
    expect(mmcPlan.packages).toContain('mctpd');
    expect(mmcPlan.packages).toContain('phosphor-software-manager-updater-mmc');
  });

  it('simulates U-Boot bootside=b fallback to rofs-a when side b is unhealthy', () => {
    const trace = simulateUbootBoot('b', false);
    expect(trace.fallbackTriggered).toBe(true);
    expect(trace.actualBootSide).toBe('a');
    expect(trace.rootfsLabel).toBe('rofs-a');
  });

  it('computes PID PWM and threshold / failsafe states accurately', () => {
    expect(computePidAndThreshold(40, 45, 70, 85, true).thresholdState).toBe('Normal');
    expect(computePidAndThreshold(72, 45, 70, 85, true).thresholdState).toBe('WarningHigh');
    expect(computePidAndThreshold(90, 45, 70, 85, true).thresholdState).toBe('CriticalHigh');
    const failsafe = computePidAndThreshold(40, 45, 70, 85, false);
    expect(failsafe.thresholdState).toBe('Failsafe');
    expect(failsafe.pwmPercent).toBe(100);
  });

  it('orchestrates State Manager systemd targets for PowerOn and GracefulShutdown', () => {
    const on = computeStateTransition('PowerOn');
    expect(on.hostState).toBe('Running');
    expect(on.activeTargets).toContain('obmc-host-start@0.target');

    const off = computeStateTransition('GracefulShutdown');
    expect(off.hostState).toBe('Off');
    expect(off.activeTargets).toContain('pldmSoftPowerOff.service');
  });

  it('advances dual-image firmware update and flips active side on reboot', () => {
    let fw = advanceFirmwareUpdate(
      {
        stage: 'Idle',
        activeSide: 'a',
        standbySide: 'b',
        activation: 'NotReady',
        progress: 0,
        logLine: '',
      },
      'Immediate',
    );
    fw = advanceFirmwareUpdate(fw, 'Immediate');
    fw = advanceFirmwareUpdate(fw, 'Immediate');
    fw = advanceFirmwareUpdate(fw, 'Immediate');
    expect(fw.stage).toBe('Rebooted');
    expect(fw.activeSide).toBe('b');
    expect(fw.standbySide).toBe('a');
  });

  it('simulates AC power restore policies (AlwaysOn, AlwaysOff, Restore)', () => {
    const alwaysOn = simulateAcPowerRestore('AlwaysOn', false);
    expect(alwaysOn.hostState).toBe('Running');
    expect(alwaysOn.activeTargets[0]).toBe('phosphor-discover-system-state@0.service');

    const alwaysOff = simulateAcPowerRestore('AlwaysOff', true);
    expect(alwaysOff.hostState).toBe('Off');

    const restoreOn = simulateAcPowerRestore('Restore', true);
    expect(restoreOn.hostState).toBe('Running');

    const restoreOff = simulateAcPowerRestore('Restore', false);
    expect(restoreOff.hostState).toBe('Off');
  });
});

function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return (
    Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0 &&
    Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0
  );
}

describe('CrossRepoGraph Collision-Free Geometry Across All 28 Lessons', () => {
  it('guarantees zero node/pill overlaps, zero canvas clipping, and node text fit for every lesson', () => {
    for (const lesson of LESSONS) {
      const layout = computeCrossRepoLayout(
        lesson.crossRepoGraph.involvedRepoIds,
        lesson.crossRepoGraph.edges,
      );

      // 1. Zero node-to-node overlaps and text fits inside node width
      for (let i = 0; i < layout.nodes.length; i++) {
        const a = layout.nodes[i];
        expect(a.x, `${lesson.id} node ${a.id} left`).toBeGreaterThanOrEqual(0);
        expect(a.y, `${lesson.id} node ${a.id} top`).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w, `${lesson.id} node ${a.id} right`).toBeLessThanOrEqual(layout.width);
        expect(a.y + a.h, `${lesson.id} node ${a.id} bottom`).toBeLessThanOrEqual(layout.height);
        expect(
          estimateTextWidth(a.basename, 11.5),
          `${lesson.id} node ${a.id} basename fits`,
        ).toBeLessThanOrEqual(a.w - 16);

        for (let j = i + 1; j < layout.nodes.length; j++) {
          const b = layout.nodes[j];
          expect(rectsOverlap(a, b), `${lesson.id} nodes ${a.id} & ${b.id} overlap`).toBe(false);
        }
      }

      // 2. Zero pill-to-node and pill-to-pill overlaps, all pills inside canvas
      for (let i = 0; i < layout.edges.length; i++) {
        const ea = layout.edges[i];
        const pa = { x: ea.pillX, y: ea.pillY, w: ea.pillW, h: ea.pillH };
        expect(pa.x, `${lesson.id} pill ${i} left`).toBeGreaterThanOrEqual(0);
        expect(pa.y, `${lesson.id} pill ${i} top`).toBeGreaterThanOrEqual(0);
        expect(pa.x + pa.w, `${lesson.id} pill ${i} right`).toBeLessThanOrEqual(layout.width);
        expect(pa.y + pa.h, `${lesson.id} pill ${i} bottom`).toBeLessThanOrEqual(layout.height);

        for (const node of layout.nodes) {
          expect(
            rectsOverlap(pa, node),
            `${lesson.id} pill ${ea.edge.protocol} overlaps node ${node.id}`,
          ).toBe(false);
        }

        for (let j = i + 1; j < layout.edges.length; j++) {
          const eb = layout.edges[j];
          const pb = { x: eb.pillX, y: eb.pillY, w: eb.pillW, h: eb.pillH };
          expect(
            rectsOverlap(pa, pb),
            `${lesson.id} pill ${ea.edge.protocol} overlaps ${eb.edge.protocol}`,
          ).toBe(false);
        }
      }
    }
  });

  it('guarantees zero overlaps and zero edge-over-block crossings for the Global 15-Repo Overview Map', async () => {
    const layout = await computeElkCrossRepoLayout(ALL_CORE_REPO_IDS, SYSTEM_OVERVIEW_EDGES);
    expect(layout.nodes).toHaveLength(15);
    expect(layout.layerGroups).toHaveLength(4);

    const headerBadgeRects = layout.layerGroups.map((g) => ({
      x: g.x + 10,
      y: g.y + 6,
      w: g.headerBadgeW + 12,
      h: 30,
    }));

    for (let i = 0; i < layout.nodes.length; i++) {
      for (let j = i + 1; j < layout.nodes.length; j++) {
        expect(rectsOverlap(layout.nodes[i], layout.nodes[j])).toBe(false);
      }
    }

    for (let i = 0; i < layout.edges.length; i++) {
      const ea = layout.edges[i];
      const pa = { x: ea.pillX, y: ea.pillY, w: ea.pillW, h: ea.pillH };
      for (const node of layout.nodes) {
        expect(rectsOverlap(pa, node), `15-repo pill ${ea.edge.protocol} vs ${node.id}`).toBe(false);
      }
      for (let j = i + 1; j < layout.edges.length; j++) {
        const eb = layout.edges[j];
        const pb = { x: eb.pillX, y: eb.pillY, w: eb.pillW, h: eb.pillH };
        expect(rectsOverlap(pa, pb), `15-repo pills ${ea.edge.protocol} & ${eb.edge.protocol}`).toBe(
          false,
        );
      }
      for (let s = 0; s < ea.waypoints.length - 1; s++) {
        const p0 = ea.waypoints[s];
        const p1 = ea.waypoints[s + 1];
        for (const node of layout.nodes) {
          const isStartAttachment = s === 0 && node.id === ea.edge.from;
          const isEndAttachment = s === ea.waypoints.length - 2 && node.id === ea.edge.to;
          if (isStartAttachment || isEndAttachment) continue;
          expect(
            segmentIntersectsRect(p0.x, p0.y, p1.x, p1.y, node),
            `15-repo edge ${ea.edge.from}->${ea.edge.to} seg ${s} crosses ${node.id}`,
          ).toBe(false);
        }
        for (const badge of headerBadgeRects) {
          expect(
            segmentIntersectsRect(p0.x, p0.y, p1.x, p1.y, badge),
            `15-repo edge ${ea.edge.from}->${ea.edge.to} seg ${s} crosses badge`,
          ).toBe(false);
        }
      }
    }
  });
});

describe('v1.1.0 Firmware Signature Failure, Logging Reducer, and URL Hash Whitelist', () => {
  it('blocks firmware flash on invalid RSA signature verification', () => {
    const uploaded = advanceFirmwareUpdate(
      {
        stage: 'Idle',
        activeSide: 'a',
        standbySide: 'b',
        activation: 'NotReady',
        progress: 0,
        logLine: '',
      },
      'Immediate',
      false,
    );
    expect(uploaded.stage).toBe('Uploaded');

    const failed = advanceFirmwareUpdate(uploaded, 'Immediate', false);
    expect(failed.stage).toBe('VerifyFailed');
    expect(failed.activation).toBe('Failed');
    expect(failed.activeSide).toBe('a');
  });

  it('creates, resolves, and deletes structured logging entries in virtualBmcReducer', () => {
    let st = createInitialVirtualBmcState(LESSONS[0]);
    const initialCount = st.loggingEntries.length;
    st = virtualBmcReducer(st, {
      type: 'CREATE_LOGGING_ENTRY',
      message: 'xyz.openbmc_project.State.Host.Error.Timeout',
      severity: 'Error',
      source: 'xyz.openbmc_project.State.Host',
      additionalData: 'TIMEOUT=120',
    });
    expect(st.loggingEntries).toHaveLength(initialCount + 1);
    const createdId = st.loggingEntries[st.loggingEntries.length - 1].id;
    st = virtualBmcReducer(st, { type: 'TOGGLE_LOGGING_RESOLVED', id: createdId });
    expect(st.loggingEntries.find((e) => e.id === createdId)?.resolved).toBe(true);
    st = virtualBmcReducer(st, { type: 'DELETE_LOGGING_ENTRY', id: createdId });
    expect(st.loggingEntries).toHaveLength(initialCount);
  });

  it('validates and formats URL hashes safely using whitelists', () => {
    const validIds = new Set(LESSONS.map((l) => l.id));
    expect(parseAppHash('#view=map', validIds)).toEqual({ view: 'map', tab: 'workbench' });
    expect(parseAppHash('#lesson=pid-control-loop&tab=mission', validIds)).toEqual({
      view: 'lesson',
      lessonId: 'pid-control-loop',
      tab: 'mission',
    });
    expect(parseAppHash('#lesson=<script>bad&tab=unknown', validIds)).toEqual({
      view: 'lesson',
      lessonId: undefined,
      tab: 'workbench',
    });
    expect(formatAppHash({ showOverviewMap: true, lessonId: 'a', tab: 'workbench' })).toBe('#view=map');
  });
});

function wrapProtocolHopLabelForTest(text: string, fontSize: number, maxWidth: number): string[] {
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

function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r: { x: number; y: number; w: number; h: number },
): boolean {
  // Liang-Barsky / parametric slab intersection for segment vs closed rect
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [x1 - r.x, r.x + r.w - x1, y1 - r.y, r.y + r.h - y1];
  for (let k = 0; k < 4; k++) {
    if (Math.abs(p[k]) < 1e-9) {
      if (q[k] < 0) return false;
    } else {
      const t = q[k] / p[k];
      if (p[k] < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

describe('ELK CrossRepoGraph Collision-Free Geometry Across All 28 Lessons', () => {
  it('guarantees zero node/group/pill overlaps, zero edge-over-block crossings, and bidirectional pill separation', async () => {
    for (const lesson of LESSONS) {
      const layout = await computeElkCrossRepoLayout(
        lesson.crossRepoGraph.involvedRepoIds,
        lesson.crossRepoGraph.edges,
      );

      const groupByLayer = new Map(layout.layerGroups.map((g) => [g.layer, g]));

      // 1. Zero layer group overlaps
      for (let i = 0; i < layout.layerGroups.length; i++) {
        const ga = layout.layerGroups[i];
        expect(ga.x, `${lesson.id} group ${ga.id} x`).toBeGreaterThanOrEqual(0);
        expect(ga.y, `${lesson.id} group ${ga.id} y`).toBeGreaterThanOrEqual(0);
        expect(ga.x + ga.w, `${lesson.id} group ${ga.id} right`).toBeLessThanOrEqual(layout.width);
        expect(ga.y + ga.h, `${lesson.id} group ${ga.id} bottom`).toBeLessThanOrEqual(layout.height);
        for (let j = i + 1; j < layout.layerGroups.length; j++) {
          const gb = layout.layerGroups[j];
          expect(rectsOverlap(ga, gb), `${lesson.id} groups ${ga.id} & ${gb.id} overlap`).toBe(false);
        }
      }

      // 2. Zero repo-node overlaps, strict parent group containment, and basename fit
      for (let i = 0; i < layout.nodes.length; i++) {
        const a = layout.nodes[i];
        const parentGroup = groupByLayer.get(a.layer);
        expect(parentGroup, `${lesson.id} node ${a.id} has parent group`).toBeDefined();
        if (parentGroup) {
          expect(a.x, `${lesson.id} node ${a.id} inside group left`).toBeGreaterThanOrEqual(parentGroup.x);
          expect(a.y, `${lesson.id} node ${a.id} inside group top`).toBeGreaterThanOrEqual(
            parentGroup.y + parentGroup.headerH,
          );
          expect(a.x + a.w, `${lesson.id} node ${a.id} inside group right`).toBeLessThanOrEqual(
            parentGroup.x + parentGroup.w,
          );
          expect(a.y + a.h, `${lesson.id} node ${a.id} inside group bottom`).toBeLessThanOrEqual(
            parentGroup.y + parentGroup.h,
          );
        }

        expect(
          estimateTextWidth(a.basename, 13.5),
          `${lesson.id} node ${a.id} basename fits`,
        ).toBeLessThanOrEqual(a.w - 24);

        for (let j = i + 1; j < layout.nodes.length; j++) {
          const b = layout.nodes[j];
          expect(rectsOverlap(a, b), `${lesson.id} nodes ${a.id} & ${b.id} overlap`).toBe(false);
        }
      }

      // 3. Zero pill-to-node, pill-to-badge, and pill-to-pill overlaps; edge segments avoid all non-endpoint blocks and badges
      const headerBadgeRects = layout.layerGroups.map((g) => ({
        x: g.x + 10,
        y: g.y + 6,
        w: g.headerBadgeW + 12,
        h: 30,
      }));

      for (let i = 0; i < layout.edges.length; i++) {
        const ea = layout.edges[i];
        const pa = { x: ea.pillX, y: ea.pillY, w: ea.pillW, h: ea.pillH };
        expect(pa.x, `${lesson.id} pill ${i} left`).toBeGreaterThanOrEqual(0);
        expect(pa.y, `${lesson.id} pill ${i} top`).toBeGreaterThanOrEqual(0);
        expect(pa.x + pa.w, `${lesson.id} pill ${i} right`).toBeLessThanOrEqual(layout.width);
        expect(pa.y + pa.h, `${lesson.id} pill ${i} bottom`).toBeLessThanOrEqual(layout.height);

        for (const line of ea.lines) {
          expect(
            estimateTextWidth(line, 11),
            `${lesson.id} edge pill line "${line}" fits`,
          ).toBeLessThanOrEqual(ea.pillW - 18);
        }

        for (const node of layout.nodes) {
          expect(
            rectsOverlap(pa, node),
            `${lesson.id} pill ${ea.edge.protocol} overlaps node ${node.id}`,
          ).toBe(false);
        }

        for (const badge of headerBadgeRects) {
          expect(
            rectsOverlap(pa, badge),
            `${lesson.id} pill ${ea.edge.protocol} overlaps layer header badge`,
          ).toBe(false);
        }

        // Verify every waypoint segment has ZERO intersections with non-endpoint nodes or layer header badges
        for (let s = 0; s < ea.waypoints.length - 1; s++) {
          const p0 = ea.waypoints[s];
          const p1 = ea.waypoints[s + 1];

          for (const node of layout.nodes) {
            const isStartAttachment = s === 0 && node.id === ea.edge.from;
            const isEndAttachment = s === ea.waypoints.length - 2 && node.id === ea.edge.to;
            if (isStartAttachment || isEndAttachment) continue;

            expect(
              segmentIntersectsRect(p0.x, p0.y, p1.x, p1.y, node),
              `${lesson.id} edge ${ea.edge.from}->${ea.edge.to} segment ${s} crosses block ${node.id}`,
            ).toBe(false);
          }

          for (const badge of headerBadgeRects) {
            expect(
              segmentIntersectsRect(p0.x, p0.y, p1.x, p1.y, badge),
              `${lesson.id} edge ${ea.edge.from}->${ea.edge.to} segment ${s} crosses layer header badge`,
            ).toBe(false);
          }
        }

        for (let j = i + 1; j < layout.edges.length; j++) {
          const eb = layout.edges[j];
          const pb = { x: eb.pillX, y: eb.pillY, w: eb.pillW, h: eb.pillH };
          expect(
            rectsOverlap(pa, pb),
            `${lesson.id} pill ${ea.edge.protocol} overlaps ${eb.edge.protocol}`,
          ).toBe(false);

          if (ea.pairKey === eb.pairKey) {
            const dist = Math.hypot(
              pa.x + pa.w / 2 - (pb.x + pb.w / 2),
              pa.y + pa.h / 2 - (pb.y + pb.h / 2),
            );
            expect(
              dist,
              `${lesson.id} bidirectional pills ${ea.edge.protocol} & ${eb.edge.protocol} separated`,
            ).toBeGreaterThanOrEqual(20);
          }
        }
      }

      // 4. Protocol-trace hop labels wrap cleanly within boxWidth - 16
      if (lesson.workbench.kind === 'protocol-trace') {
        const hopCount = Math.max(1, lesson.workbench.hops.length);
        const svgWidth = Math.max(740, hopCount * 172 + 44);
        const gap = 26;
        const boxWidth = Math.min(164, Math.floor((svgWidth - 44 - (hopCount - 1) * gap) / hopCount));
        const maxLabelW = boxWidth - 16;

        for (const hop of lesson.workbench.hops) {
          const actorLines = wrapProtocolHopLabelForTest(hop.actorLabel, 10.5, maxLabelW);
          const protoLines = wrapProtocolHopLabelForTest(hop.protocol, 8.8, maxLabelW);
          for (const line of actorLines) {
            expect(estimateTextWidth(line, 10.5), `${lesson.id} hop ${hop.id} actor line`).toBeLessThanOrEqual(
              maxLabelW + 0.01,
            );
          }
          for (const line of protoLines) {
            expect(estimateTextWidth(line, 8.8), `${lesson.id} hop ${hop.id} proto line`).toBeLessThanOrEqual(
              maxLabelW + 0.01,
            );
          }
        }
      }
    }
  });

  it('guarantees zero overlaps and zero edge-over-block crossings for the Global 15-Repo Overview Map', async () => {
    const layout = await computeElkCrossRepoLayout(ALL_CORE_REPO_IDS, SYSTEM_OVERVIEW_EDGES);
    expect(layout.nodes).toHaveLength(15);
    expect(layout.layerGroups).toHaveLength(4);

    const headerBadgeRects = layout.layerGroups.map((g) => ({
      x: g.x + 10,
      y: g.y + 6,
      w: g.headerBadgeW + 12,
      h: 30,
    }));

    for (let i = 0; i < layout.nodes.length; i++) {
      for (let j = i + 1; j < layout.nodes.length; j++) {
        expect(rectsOverlap(layout.nodes[i], layout.nodes[j])).toBe(false);
      }
    }

    for (let i = 0; i < layout.edges.length; i++) {
      const ea = layout.edges[i];
      const pa = { x: ea.pillX, y: ea.pillY, w: ea.pillW, h: ea.pillH };
      for (const node of layout.nodes) {
        expect(rectsOverlap(pa, node), `15-repo pill ${ea.edge.protocol} vs ${node.id}`).toBe(false);
      }
      for (let j = i + 1; j < layout.edges.length; j++) {
        const eb = layout.edges[j];
        const pb = { x: eb.pillX, y: eb.pillY, w: eb.pillW, h: eb.pillH };
        expect(rectsOverlap(pa, pb), `15-repo pills ${ea.edge.protocol} & ${eb.edge.protocol}`).toBe(
          false,
        );
      }
      for (let s = 0; s < ea.waypoints.length - 1; s++) {
        const p0 = ea.waypoints[s];
        const p1 = ea.waypoints[s + 1];
        for (const node of layout.nodes) {
          const isStartAttachment = s === 0 && node.id === ea.edge.from;
          const isEndAttachment = s === ea.waypoints.length - 2 && node.id === ea.edge.to;
          if (isStartAttachment || isEndAttachment) continue;
          expect(
            segmentIntersectsRect(p0.x, p0.y, p1.x, p1.y, node),
            `15-repo edge ${ea.edge.from}->${ea.edge.to} seg ${s} crosses ${node.id}`,
          ).toBe(false);
        }
        for (const badge of headerBadgeRects) {
          expect(
            segmentIntersectsRect(p0.x, p0.y, p1.x, p1.y, badge),
            `15-repo edge ${ea.edge.from}->${ea.edge.to} seg ${s} crosses badge`,
          ).toBe(false);
        }
      }
    }
  });
});

describe('v1.1.0 Firmware Signature Failure, Logging Reducer, and URL Hash Whitelist', () => {
  it('blocks firmware flash on invalid RSA signature verification', () => {
    const uploaded = advanceFirmwareUpdate(
      {
        stage: 'Idle',
        activeSide: 'a',
        standbySide: 'b',
        activation: 'NotReady',
        progress: 0,
        logLine: '',
      },
      'Immediate',
      false,
    );
    expect(uploaded.stage).toBe('Uploaded');

    const failed = advanceFirmwareUpdate(uploaded, 'Immediate', false);
    expect(failed.stage).toBe('VerifyFailed');
    expect(failed.activation).toBe('Failed');
    expect(failed.activeSide).toBe('a');
  });

  it('creates, resolves, and deletes structured logging entries in virtualBmcReducer', () => {
    let st = createInitialVirtualBmcState(LESSONS[0]);
    const initialCount = st.loggingEntries.length;
    st = virtualBmcReducer(st, {
      type: 'CREATE_LOGGING_ENTRY',
      message: 'xyz.openbmc_project.State.Host.Error.Timeout',
      severity: 'Error',
      source: 'xyz.openbmc_project.State.Host',
      additionalData: 'TIMEOUT=120',
    });
    expect(st.loggingEntries).toHaveLength(initialCount + 1);
    const createdId = st.loggingEntries[st.loggingEntries.length - 1].id;
    st = virtualBmcReducer(st, { type: 'TOGGLE_LOGGING_RESOLVED', id: createdId });
    expect(st.loggingEntries.find((e) => e.id === createdId)?.resolved).toBe(true);
    st = virtualBmcReducer(st, { type: 'DELETE_LOGGING_ENTRY', id: createdId });
    expect(st.loggingEntries).toHaveLength(initialCount);
  });

  it('validates and formats URL hashes safely using whitelists', () => {
    const validIds = new Set(LESSONS.map((l) => l.id));
    expect(parseAppHash('#view=map', validIds)).toEqual({ view: 'map', tab: 'workbench' });
    expect(parseAppHash('#lesson=pid-control-loop&tab=mission', validIds)).toEqual({
      view: 'lesson',
      lessonId: 'pid-control-loop',
      tab: 'mission',
    });
    expect(parseAppHash('#lesson=<script>bad&tab=unknown', validIds)).toEqual({
      view: 'lesson',
      lessonId: undefined,
      tab: 'workbench',
    });
    expect(formatAppHash({ showOverviewMap: true, lessonId: 'a', tab: 'workbench' })).toBe('#view=map');
  });
});
