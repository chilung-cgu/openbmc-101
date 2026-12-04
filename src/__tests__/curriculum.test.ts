import { describe, expect, it } from 'vitest';
import { CHAPTERS, LESSONS } from '../data/curriculum';
import { CORE_REPOS, CORE_REPO_LIST } from '../data/repos';
import {
  advanceFirmwareUpdate,
  computePidAndThreshold,
  computeStateTransition,
  computeYoctoImagePlan,
  simulateUbootBoot,
} from '../lib/simulators';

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
});
