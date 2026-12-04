import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LESSONS } from '../data/curriculum';
import { executeBmcShellCommand, getQuickCommandsForLesson } from '../lib/bmcShell';
import { createInitialVirtualBmcState, virtualBmcReducer } from '../lib/virtualBmc';
import { VirtualBmcProvider } from '../context/VirtualBmcContext';
import { VirtualBmcShell } from '../components/shell/VirtualBmcShell';
import type { VirtualBmcState } from '../types/virtualBmc';

function applyActions(
  initial: VirtualBmcState,
  actions: ReturnType<typeof executeBmcShellCommand>['actions'],
): VirtualBmcState {
  return actions.reduce((acc, act) => virtualBmcReducer(acc, act), initial);
}

describe('bmcShell command executor', () => {
  it('supports help, cat /proc/cmdline, and cat hwmon temp1_input', () => {
    const base = createInitialVirtualBmcState(LESSONS[0]);

    const helpRes = executeBmcShellCommand('help', base);
    expect(helpRes.isError).toBeUndefined();
    expect(helpRes.output.some((l) => l.includes('obmcutil'))).toBe(true);

    const cmdlineRes = executeBmcShellCommand('cat /proc/cmdline', base);
    expect(cmdlineRes.output[0]).toContain('root=PARTLABEL=rofs-a');

    const tempRes = executeBmcShellCommand('cat /sys/class/hwmon/hwmon0/temp1_input', base);
    expect(tempRes.output).toEqual([String(base.rawRegTempC * 1000)]);

    const disabledState = virtualBmcReducer(base, { type: 'SET_DTS_TEMP', enabled: false });
    const enoentRes = executeBmcShellCommand(
      'cat /sys/class/hwmon/hwmon0/temp1_input',
      disabledState,
    );
    expect(enoentRes.isError).toBe(true);
    expect(enoentRes.output[0]).toContain('ENOENT');

    const bindRes = executeBmcShellCommand(
      'echo 2-0048 > /sys/bus/i2c/drivers/lm75/bind',
      disabledState,
    );
    expect(bindRes.isError).toBeUndefined();
    const rebound = applyActions(disabledState, bindRes.actions);
    expect(rebound.dtsTempEnabled).toBe(true);
  });

  it('handles em-blacklist clear, cat blacklist.json, and systemctl restart', () => {
    const base = createInitialVirtualBmcState(LESSONS[0], {
      blacklistedBuses: [2],
    });

    const catBl = executeBmcShellCommand('cat /usr/share/entity-manager/blacklist.json', base);
    expect(catBl.output[0]).toBe('{"buses":[2]}');

    const clearRes = executeBmcShellCommand('em-blacklist clear', base);
    const cleared = applyActions(base, clearRes.actions);
    expect(cleared.blacklistedBuses).toEqual([]);

    const restartRes = executeBmcShellCommand(
      'systemctl restart xyz.openbmc_project.EntityManager.service',
      cleared,
    );
    expect(restartRes.isError).toBeUndefined();
    expect(restartRes.output[0]).toContain('Restarted');
  });

  it('resolves lowercase dbus-sensors unit names and short service aliases in systemctl and journalctl', () => {
    const base = createInitialVirtualBmcState(LESSONS[0], {
      dtsTempEnabled: false,
    });

    const psuRestart = executeBmcShellCommand(
      'systemctl restart xyz.openbmc_project.psusensor.service',
      base,
    );
    expect(psuRestart.isError).toBeUndefined();
    expect(psuRestart.actions).toContainEqual({
      type: 'RESTART_SERVICE',
      service: 'xyz.openbmc_project.PSUSensor.service',
    });

    const hwmonStatus = executeBmcShellCommand(
      'systemctl status xyz.openbmc_project.hwmontempsensor.service',
      base,
    );
    expect(hwmonStatus.isError).toBeUndefined();
    expect(hwmonStatus.output[0]).toContain('xyz.openbmc_project.HwmonTempSensor.service');

    const hwmonLog = executeBmcShellCommand(
      'journalctl -u xyz.openbmc_project.hwmontempsensor.service',
      base,
    );
    expect(hwmonLog.output.some((l) => l.includes('ENOENT'))).toBe(true);

    const swampdStop = executeBmcShellCommand('systemctl stop swampd', base);
    expect(swampdStop.isError).toBeUndefined();
    expect(swampdStop.actions).toContainEqual({
      type: 'SET_SERVICE_STATUS',
      service: 'phosphor-pid-control.service',
      status: 'inactive',
    });

    const pldmdStatus = executeBmcShellCommand('systemctl status pldmd', base);
    expect(pldmdStatus.isError).toBeUndefined();
    expect(pldmdStatus.output[0]).toContain('pldmd.service');
  });

  it('handles fw_printenv, fw_setenv, and obmcutil bmcreboot with firmware commit', () => {
    const base = createInitialVirtualBmcState(LESSONS[0], {
      fwStage: 'Flashed',
      fwActiveSide: 'a',
      fwStandbySide: 'b',
      bootside: 'b',
    });

    const printRes = executeBmcShellCommand('fw_printenv bootside', base);
    expect(printRes.output).toEqual(['bootside=b']);

    const setRes = executeBmcShellCommand('fw_setenv bootside a', base);
    expect(setRes.isError).toBeUndefined();
    const afterSet = applyActions(base, setRes.actions);
    expect(afterSet.bootside).toBe('a');

    const rebootRes = executeBmcShellCommand('obmcutil bmcreboot', base);
    const afterReboot = applyActions(base, rebootRes.actions);
    expect(afterReboot.activeBootSide).toBe('b');
    expect(afterReboot.fwStage).toBe('Rebooted');
    expect(afterReboot.fwActiveSide).toBe('b');
    expect(afterReboot.fwActivation).toBe('Active');
    expect(afterReboot.fwProgress).toBe(100);
  });

  it('handles mctp link and pldmtool base GetPLDMTypes', () => {
    const downState = createInitialVirtualBmcState(LESSONS[0], {
      mctpKernelEnabled: true,
      mctpLinkUp: false,
    });

    const failPldm = executeBmcShellCommand('pldmtool base GetPLDMTypes -m 10', downState);
    expect(failPldm.isError).toBe(true);

    const upRes = executeBmcShellCommand('mctp link set mctpi2c2 up', downState);
    const upState = applyActions(downState, upRes.actions);
    expect(upState.mctpLinkUp).toBe(true);

    const okPldm = executeBmcShellCommand('pldmtool base GetPLDMTypes -m 10', upState);
    expect(okPldm.isError).toBeUndefined();
    const queried = applyActions(upState, okPldm.actions);
    expect(queried.pldmTypesQueried).toBe(true);
  });

  it('handles mapper get-service, mapper subtree, and busctl get/set-property', () => {
    const base = createInitialVirtualBmcState(LESSONS[0]);

    const mapRes = executeBmcShellCommand(
      'mapper get-service /xyz/openbmc_project/sensors/temperature/inlet_temp',
      base,
    );
    expect(mapRes.output).toEqual(['xyz.openbmc_project.HwmonTempSensor']);
    const afterMap = applyActions(base, mapRes.actions);
    expect(afterMap.mapperCheckedPaths).toContain(
      '/xyz/openbmc_project/sensors/temperature/inlet_temp',
    );

    const subRes = executeBmcShellCommand('mapper subtree /xyz/openbmc_project/sensors', base);
    expect(subRes.output).toContain('/xyz/openbmc_project/sensors/temperature/inlet_temp');
    expect(subRes.output).toContain('/xyz/openbmc_project/sensors/voltage/p12v_rail');

    const setManual = executeBmcShellCommand(
      'busctl set-property xyz.openbmc_project.State.FanCtrl /xyz/openbmc_project/settings/fanctrl/zone0 xyz.openbmc_project.Control.Mode Manual b true',
      base,
    );
    const manualState = applyActions(base, setManual.actions);
    expect(manualState.manualMode).toBe(true);

    const setPolicy = executeBmcShellCommand(
      'busctl set-property xyz.openbmc_project.Settings /xyz/openbmc_project/control/host0/power_restore_policy xyz.openbmc_project.Control.Power.RestorePolicy PowerRestorePolicy s xyz.openbmc_project.Control.Power.RestorePolicy.Policy.AlwaysOn',
      base,
    );
    const policyState = applyActions(base, setPolicy.actions);
    expect(policyState.powerPolicy).toBe('AlwaysOn');

    const setApplyTime = executeBmcShellCommand(
      'busctl set-property xyz.openbmc_project.Settings /xyz/openbmc_project/software/apply_time xyz.openbmc_project.Software.ApplyTime RequestedApplyTime s OnReset',
      base,
    );
    const applyState = applyActions(base, setApplyTime.actions);
    expect(applyState.fwApplyTime).toBe('OnReset');
  });

  it('handles journalctl contextual diagnostics and rejects unsafe shell injection', () => {
    const faulted = createInitialVirtualBmcState(LESSONS[0], {
      blacklistedBuses: [2],
    });
    const jRes = executeBmcShellCommand(
      'journalctl -u xyz.openbmc_project.EntityManager.service',
      faulted,
    );
    expect(jRes.output.some((l) => l.includes('blacklisted I2C bus [2]'))).toBe(true);

    const inj1 = executeBmcShellCommand('obmcutil state; rm -rf /', faulted);
    expect(inj1.isError).toBe(true);

    const inj2 = executeBmcShellCommand('echo $(whoami)', faulted);
    expect(inj2.isError).toBe(true);

    const inj3 = executeBmcShellCommand('eval("alert(1)")', faulted);
    expect(inj3.isError).toBe(true);
  });

  it('provides quick commands for every lesson', () => {
    for (const lesson of LESSONS) {
      const chips = getQuickCommandsForLesson(lesson);
      expect(chips.length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('VirtualBmcShell component', () => {
  it('renders prompt and executes commands via VirtualBmcProvider', () => {
    render(
      createElement(
        VirtualBmcProvider,
        { lesson: LESSONS[0], commandExecutor: executeBmcShellCommand, children: createElement(VirtualBmcShell) },
      ),
    );

    const input = screen.getByLabelText('虛擬 BMC Shell 指令輸入') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'obmcutil state' } });
    fireEvent.submit(input.closest('form')!);

    expect(screen.getByText(/CurrentHostState/)).toBeInTheDocument();
  });
});
