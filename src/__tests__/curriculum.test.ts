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

  it('strictly excludes any company-internal or proprietary platform names', () => {
    const serialized = JSON.stringify({ CHAPTERS, LESSONS, CORE_REPO_LIST }).toLowerCase();
    for (const forbidden of ['vendor-example', 'board-example', 'downstream-example', 'meta-downstream-example']) {
      expect(serialized).not.toContain(forbidden);
    }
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
});
