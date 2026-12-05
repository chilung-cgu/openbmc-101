import { describe, expect, it } from 'vitest';
import { CHAPTERS, getLessonById } from '../data/curriculum';
import { DEBUG_MISSIONS, getMissionByChapterId } from '../data/missions';
import { executeBmcShellCommand } from '../lib/bmcShell';
import { createInitialVirtualBmcState, virtualBmcReducer } from '../lib/virtualBmc';
import type { VirtualBmcState } from '../types/virtualBmc';

import { CORE_REPOS } from '../data/repos';

function runCliSequence(initial: VirtualBmcState, cmds: string[]): VirtualBmcState {
  let state = initial;
  for (const cmd of cmds) {
    const res = executeBmcShellCommand(cmd, state);
    expect(res.isError).toBeUndefined();
    state = virtualBmcReducer(state, { type: 'RECORD_COMMAND', cmd });
    for (const action of res.actions) {
      state = virtualBmcReducer(state, action);
    }
  }
  return state;
}

describe('OpenBMC 101 Debug Missions', () => {
  it('defines 8 unique missions mapped 1-to-1 to all chapters and valid workbench lessons', () => {
    expect(DEBUG_MISSIONS).toHaveLength(8);
    const ids = new Set(DEBUG_MISSIONS.map((m) => m.id));
    expect(ids.size).toBe(8);

    for (const chapter of CHAPTERS) {
      const mission = getMissionByChapterId(chapter.id);
      expect(mission).toBeDefined();
      expect(mission?.chapterOrder).toBe(chapter.order);
      expect(getLessonById(mission!.workbenchLessonId)).toBeDefined();
    }
  });

  it('references only valid upstream OpenBMC services and paths', () => {
    const serialized = JSON.stringify(DEBUG_MISSIONS);
    expect(serialized).not.toMatch(/\/yocto\/|\/home\/[a-z0-9_-]+/i);
    for (const mission of DEBUG_MISSIONS) {
      const lesson = getLessonById(mission.workbenchLessonId)!;
      for (const repoId of lesson.crossRepoGraph.involvedRepoIds) {
        expect(CORE_REPOS[repoId].githubSlug.startsWith('openbmc/')).toBe(true);
      }
    }
  });

  it('solves all 8 missions end-to-end via executeBmcShellCommand', () => {
    const solutions: Record<string, string[]> = {
      'mission-ch1-bsp': [
        'fw_setenv bootside a',
        'echo 2-0048 > /sys/bus/i2c/drivers/lm75/bind',
      ],
      'mission-ch2-dbus': [
        'systemctl restart xyz.openbmc_project.psusensor.service',
        'mapper get-service /xyz/openbmc_project/sensors/voltage/p12v_rail',
      ],
      'mission-ch3-sensors': [
        'cat /usr/share/entity-manager/blacklist.json',
        'em-blacklist clear',
        'systemctl restart xyz.openbmc_project.EntityManager.service',
      ],
      'mission-ch4-thermal-log': [
        'busctl set-property xyz.openbmc_project.State.FanCtrl /xyz/openbmc_project/settings/fanctrl/zone0 xyz.openbmc_project.Control.Mode Manual b false',
      ],
      'mission-ch5-state': [
        'busctl set-property xyz.openbmc_project.Settings /xyz/openbmc_project/control/host0/power_restore_policy xyz.openbmc_project.Control.Power.RestorePolicy PowerRestorePolicy s Restore',
        'obmcutil poweroff',
        'obmcutil poweron',
      ],
      'mission-ch6-redfish': [
        'mapper subtree /xyz/openbmc_project/sensors',
        'systemctl start xyz.openbmc_project.hwmontempsensor.service',
      ],
      'mission-ch7-pldm-ipmi': [
        'mctp link set mctpi2c2 up',
        'systemctl start pldmd.service',
        'pldmtool base GetPLDMTypes -m 8',
      ],
      'mission-ch8-update-debug': ['obmcutil bmcreboot'],
    };

    for (const mission of DEBUG_MISSIONS) {
      const lesson = getLessonById(mission.workbenchLessonId)!;
      const initial = createInitialVirtualBmcState(lesson, mission.initialFaultPatch);
      expect(mission.checkSolved(initial).solved).toBe(false);

      const cmds = solutions[mission.id];
      expect(cmds).toBeDefined();

      const finalState = runCliSequence(initial, cmds);
      const result = mission.checkSolved(finalState);
      expect(result.solved).toBe(true);
      expect(result.passedCount).toBe(result.totalCount);
    }
  });
});
