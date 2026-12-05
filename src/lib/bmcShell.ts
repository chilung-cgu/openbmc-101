import type { LessonSpec } from '../types/curriculum';
import type { ServiceStatus, VirtualBmcAction, VirtualBmcState } from '../types/virtualBmc';
import {
  CORE_SYSTEMD_SERVICES,
  isEntityProbeMatched,
  isFruDetected,
  isInletTempOnline,
} from './virtualBmc';

export interface ShellCommandResult {
  output: string[];
  isError?: boolean;
  actions: VirtualBmcAction[];
  syncBadge?: string;
}

const UNSAFE_SHELL_PATTERN = /[;&|`]|(\$\()|</;

function tokenizeCommand(rawInput: string): string[] | null {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < rawInput.length; i += 1) {
    const ch = rawInput[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }

    if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
      continue;
    }

    current += ch;
  }

  if (quote !== null) {
    return null;
  }
  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
}

function err(message: string | string[]): ShellCommandResult {
  return {
    output: Array.isArray(message) ? message : [message],
    isError: true,
    actions: [],
  };
}

function getKnownObjects(state: VirtualBmcState): {
  path: string;
  service: string;
  active: boolean;
}[] {
  const objMapperActive = state.services['xyz.openbmc_project.ObjectMapper.service'] === 'active';
  return [
    {
      path: '/xyz/openbmc_project/sensors/temperature/inlet_temp',
      service: 'xyz.openbmc_project.HwmonTempSensor',
      active: objMapperActive && isInletTempOnline(state),
    },
    {
      path: '/xyz/openbmc_project/sensors/voltage/p12v_rail',
      service: 'xyz.openbmc_project.PSUSensor',
      active: objMapperActive && state.services['xyz.openbmc_project.PSUSensor.service'] === 'active',
    },
    {
      path: '/xyz/openbmc_project/state/host0',
      service: 'xyz.openbmc_project.State.Host',
      active: objMapperActive,
    },
    {
      path: '/xyz/openbmc_project/software/apply_time',
      service: 'xyz.openbmc_project.Settings',
      active: objMapperActive,
    },
    {
      path: '/xyz/openbmc_project/settings/fanctrl/zone0',
      service: 'xyz.openbmc_project.State.FanCtrl',
      active: objMapperActive && state.services['phosphor-pid-control.service'] === 'active',
    },
    {
      path: '/xyz/openbmc_project/inventory/system/board/Baseboard',
      service: 'xyz.openbmc_project.EntityManager',
      active: objMapperActive && isEntityProbeMatched(state),
    },
    {
      path: `/xyz/openbmc_project/FruDevice/${state.fruProductName}`,
      service: 'xyz.openbmc_project.FruDevice',
      active: objMapperActive && isFruDetected(state),
    },
    {
      path: '/xyz/openbmc_project/pldm',
      service: 'xyz.openbmc_project.PLDM',
      active: objMapperActive && state.services['pldmd.service'] === 'active',
    },
    {
      path: `/xyz/openbmc_project/software/side_${state.activeBootSide}`,
      service: 'xyz.openbmc_project.Software.BMC.Updater',
      active: objMapperActive,
    },
    ...state.loggingEntries.map((entry) => ({
      path: `/xyz/openbmc_project/logging/entry/${entry.id}`,
      service: 'xyz.openbmc_project.Logging',
      active: objMapperActive,
    })),
  ];
}

function handleHelp(): ShellCommandResult {
  return {
    output: [
      'OpenBMC 虛擬 BMC Shell（白名單指令集）：',
      '  help                                         顯示此說明',
      '  clear                                        清除終端機輸出',
      '  cat /sys/class/hwmon/hwmon0/temp1_input      讀取 hwmon 溫度（millidegree C）',
      '  cat /proc/cmdline                            查看 kernel 開機參數與 rootfs side',
      '  cat /usr/share/entity-manager/blacklist.json 查看 I2C FRU 黑名單',
      '  echo 2-0048 > /sys/bus/i2c/drivers/lm75/bind 重新綁定 lm75 溫度驅動',
      '  em-blacklist clear                           清除 EntityManager I2C 黑名單',
      '  fw_printenv [bootside]                       讀取 U-Boot 環境變數',
      '  fw_setenv bootside <a|b>                     設定下次開機目標分區',
      '  mctp link | mctp link set mctpi2c2 <up|down> 檢視或切換 MCTP 網路介面',
      '  obmcutil <state|poweron|poweroff|chassisoff|bmcreboot>',
      '  mapper get-service <objectPath>              查詢 D-Bus 物件所屬服務',
      '  mapper subtree <rootPath>                    列出指定路徑下已註冊物件',
      '  busctl list | tree <svc> | introspect <svc> <path>',
      '  busctl get-property <svc> <path> <iface> <prop>',
      '  busctl set-property <svc> <path> <iface> <prop> <sig> <val>',
      '  pldmtool base GetPLDMTypes -m <eid>          查詢遠端裝置支援的 PLDM 型別',
      '  ipmitool sel list                            列出由 phosphor-logging 轉換的 SEL 事件',
      '  systemctl <status|start|restart|stop> <unit> 管理 systemd 服務狀態',
      '  journalctl -u <unit>                         檢視服務診斷日誌',
    ],
    actions: [],
  };
}

function handleCat(args: string[], state: VirtualBmcState): ShellCommandResult {
  if (args.length !== 1) {
    return err('Usage: cat <path>');
  }
  const target = args[0];
  if (target === '/sys/class/hwmon/hwmon0/temp1_input') {
    if (!state.dtsTempEnabled) {
      return err('cat: /sys/class/hwmon/hwmon0/temp1_input: No such file or directory (ENOENT)');
    }
    return {
      output: [String(Math.round(state.rawRegTempC * 1000))],
      actions: [],
    };
  }
  if (target === '/proc/cmdline') {
    return {
      output: [
        `console=ttyS4,115200n8 root=PARTLABEL=rofs-${state.activeBootSide} rootwait rw`,
      ],
      actions: [],
    };
  }
  if (target === '/usr/share/entity-manager/blacklist.json') {
    return {
      output: [JSON.stringify({ buses: state.blacklistedBuses })],
      actions: [],
    };
  }
  return err(`cat: ${target}: No such file or directory`);
}

function handleEcho(rawTrimmed: string): ShellCommandResult {
  const normalized = rawTrimmed.replace(/\s+/g, ' ').trim();
  if (
    normalized === 'echo 2-0048 > /sys/bus/i2c/drivers/lm75/bind' ||
    normalized === 'echo "2-0048" > /sys/bus/i2c/drivers/lm75/bind' ||
    normalized === "echo '2-0048' > /sys/bus/i2c/drivers/lm75/bind"
  ) {
    return {
      output: ['[kernel] lm75 2-0048 bound -> /sys/class/hwmon/hwmon0'],
      actions: [
        { type: 'SET_DTS_TEMP', enabled: true },
        { type: 'APPEND_JOURNAL_LINE', line: 'kernel: lm75 2-0048: hwmon0 bound' },
      ],
      syncBadge: 'DTS / hwmon0 已綁定',
    };
  }
  return err('sh: unsupported echo / redirection target');
}

function handleEmBlacklist(args: string[]): ShellCommandResult {
  if (args.length === 1 && args[0] === 'clear') {
    return {
      output: [
        'Cleared /usr/share/entity-manager/blacklist.json -> {"buses":[]}',
        '提示：請執行 systemctl restart xyz.openbmc_project.EntityManager.service 重新掃描 FRU。',
      ],
      actions: [{ type: 'SET_BLACKLISTED_BUSES', buses: [] }],
      syncBadge: '已清除黑名單 (buses: [])',
    };
  }
  return err('Usage: em-blacklist clear');
}

function handleFwPrintenv(args: string[], state: VirtualBmcState): ShellCommandResult {
  if (args.length === 0) {
    return {
      output: [
        'baudrate=115200',
        `bootside=${state.bootside}`,
        `active_side=${state.activeBootSide}`,
      ],
      actions: [],
    };
  }
  if (args.length === 1 && args[0] === 'bootside') {
    return {
      output: [`bootside=${state.bootside}`],
      actions: [],
    };
  }
  return err(`## Error: "${args.join(' ')}" not defined`);
}

function handleFwSetenv(args: string[]): ShellCommandResult {
  if (args.length === 2 && args[0] === 'bootside' && (args[1] === 'a' || args[1] === 'b')) {
    const side = args[1];
    return {
      output: [`Updated U-Boot env: bootside=${side}`],
      actions: [{ type: 'SET_BOOTSIDE', side }],
      syncBadge: `U-Boot bootside=${side}`,
    };
  }
  return err('Usage: fw_setenv bootside <a|b>');
}

function handleMctp(args: string[], state: VirtualBmcState): ShellCommandResult {
  if (args.length === 1 && args[0] === 'link') {
    const isUp = state.mctpKernelEnabled && state.mctpLinkUp;
    return {
      output: [
        `dev mctpi2c2 index 2 address 0x10 net 1 mtu 68 ${isUp ? 'UP' : 'DOWN'}${
          state.mctpKernelEnabled ? '' : ' (kernel MCTP disabled)'
        }`,
      ],
      actions: [],
    };
  }
  if (
    args.length === 4 &&
    args[0] === 'link' &&
    args[1] === 'set' &&
    args[2] === 'mctpi2c2' &&
    (args[3] === 'up' || args[3] === 'down')
  ) {
    const wantUp = args[3] === 'up';
    if (wantUp && !state.mctpKernelEnabled) {
      return err('RTNETLINK answers: Operation not supported (MCTP kernel driver disabled)');
    }
    return {
      output: [`mctpi2c2 state set to ${wantUp ? 'UP' : 'DOWN'}`],
      actions: [{ type: 'SET_MCTP_LINK', up: wantUp }],
      syncBadge: `mctpi2c2 ${wantUp ? 'UP' : 'DOWN'}`,
    };
  }
  return err('Usage: mctp link | mctp link set mctpi2c2 <up|down>');
}

function handleObmcutil(args: string[], state: VirtualBmcState): ShellCommandResult {
  if (args.length !== 1) {
    return err('Usage: obmcutil <state|poweron|poweroff|chassisoff|bmcreboot>');
  }
  const sub = args[0];
  switch (sub) {
    case 'state':
      return {
        output: [
          `CurrentBMCState     : xyz.openbmc_project.State.BMC.BMCState.${state.bmcState}`,
          `CurrentPowerState   : xyz.openbmc_project.State.Chassis.PowerState.${state.chassisState}`,
          `CurrentHostState    : xyz.openbmc_project.State.Host.HostState.${state.hostState}`,
        ],
        actions: [],
      };
    case 'poweron':
      return {
        output: ['Starting obmc-host-start@0.target...'],
        actions: [{ type: 'TRIGGER_HOST_TRANSITION', action: 'PowerOn' }],
        syncBadge: 'Host PowerOn',
      };
    case 'poweroff':
      return {
        output: ['Starting obmc-host-shutdown@0.target...'],
        actions: [{ type: 'TRIGGER_HOST_TRANSITION', action: 'GracefulShutdown' }],
        syncBadge: 'Host GracefulShutdown',
      };
    case 'chassisoff':
      return {
        output: ['Starting obmc-chassis-hard-poweroff@0.target...'],
        actions: [{ type: 'TRIGGER_HOST_TRANSITION', action: 'ForceOff' }],
        syncBadge: 'Chassis ForceOff',
      };
    case 'bmcreboot': {
      const actions: VirtualBmcAction[] = [{ type: 'TRIGGER_UBOOT_BOOT' }];
      const output = [`Rebooting BMC -> U-Boot booting bootside=${state.bootside}...`];
      if (state.fwStage === 'Flashed') {
        const nextActive = state.bootside;
        const nextStandby = nextActive === 'a' ? 'b' : 'a';
        actions.push({
          type: 'PATCH_STATE',
          patch: {
            fwStage: 'Rebooted',
            fwActiveSide: nextActive,
            fwStandbySide: nextStandby,
            fwActivation: 'Active',
            fwProgress: 100,
            fwLogLine: `BMC 已重啟並切換至 Side ${nextActive.toUpperCase()}（Active）`,
          },
        });
        output.push(
          `Firmware update committed: active=${nextActive}, standby=${nextStandby}, Activation=Active`,
        );
      }
      return {
        output,
        actions,
        syncBadge: 'BMC Reboot -> U-Boot',
      };
    }
    default:
      return err(`obmcutil: unknown subcommand "${sub}"`);
  }
}

function handleMapper(args: string[], state: VirtualBmcState): ShellCommandResult {
  if (state.services['xyz.openbmc_project.ObjectMapper.service'] !== 'active') {
    return err('org.freedesktop.DBus.Error.ServiceUnknown: xyz.openbmc_project.ObjectMapper is inactive');
  }
  if (args.length === 2 && args[0] === 'get-service') {
    const objectPath = args[1];
    const match = getKnownObjects(state).find((obj) => obj.path === objectPath && obj.active);
    if (!match) {
      return {
        output: [`org.freedesktop.DBus.Error.FileNotFound: path or object not found: ${objectPath}`],
        isError: true,
        actions: [
          { type: 'RECORD_MAPPER_PATH', path: objectPath },
          { type: 'SET_MAPPER_QUERY_RESULT', result: `NotFound: ${objectPath}` },
        ],
      };
    }
    return {
      output: [match.service],
      actions: [
        { type: 'RECORD_MAPPER_PATH', path: objectPath },
        { type: 'SET_MAPPER_QUERY_RESULT', result: `${objectPath} -> ${match.service}` },
      ],
      syncBadge: 'ObjectMapper 查詢完成',
    };
  }
  if (args.length === 2 && args[0] === 'subtree') {
    const rootPath = args[1];
    const matches = getKnownObjects(state)
      .filter((obj) => obj.active && obj.path.startsWith(rootPath))
      .map((obj) => obj.path);
    if (matches.length === 0) {
      return {
        output: [`(no active objects under ${rootPath})`],
        actions: [{ type: 'RECORD_MAPPER_PATH', path: rootPath }],
      };
    }
    return {
      output: matches,
      actions: [{ type: 'RECORD_MAPPER_PATH', path: rootPath }],
      syncBadge: `ObjectMapper subtree (${matches.length})`,
    };
  }
  return err('Usage: mapper get-service <objectPath> | mapper subtree <rootPath>');
}

function normalizeBusctlService(svc: string): string {
  return svc === 'xyz.openbmc_project.State.Host0' ? 'xyz.openbmc_project.State.Host' : svc;
}

function normalizeBusctlPath(objectPath: string): string {
  if (objectPath.toLowerCase() === '/xyz/openbmc_project/sensors/temperature/inlet_temp') {
    return '/xyz/openbmc_project/sensors/temperature/inlet_temp';
  }
  return objectPath;
}

function handleBusctl(args: string[], state: VirtualBmcState): ShellCommandResult {
  if (args.length === 0) {
    return err('Usage: busctl <list|tree|introspect|get-property|set-property> ...');
  }
  const sub = args[0];

  if (sub === 'list') {
    const entries: [string, string][] = [
      ['xyz.openbmc_project.ObjectMapper', state.services['xyz.openbmc_project.ObjectMapper.service']],
      ['xyz.openbmc_project.EntityManager', state.services['xyz.openbmc_project.EntityManager.service']],
      ['xyz.openbmc_project.HwmonTempSensor', state.services['xyz.openbmc_project.HwmonTempSensor.service']],
      ['xyz.openbmc_project.PSUSensor', state.services['xyz.openbmc_project.PSUSensor.service']],
      ['xyz.openbmc_project.State.FanCtrl', state.services['phosphor-pid-control.service']],
      ['xyz.openbmc_project.PLDM', state.services['pldmd.service']],
      ['xyz.openbmc_project.Logging', 'active'],
      ['xyz.openbmc_project.State.Host', 'active'],
      ['xyz.openbmc_project.Settings', 'active'],
    ];
    return {
      output: entries.map(([name, st]) => `${name.padEnd(42, ' ')} ${st}`),
      actions: [],
    };
  }

  if (sub === 'tree' && args.length === 2) {
    const svc = normalizeBusctlService(args[1]);
    const objects = getKnownObjects(state)
      .filter((obj) => obj.service === svc && obj.active)
      .map((obj) => `└─ ${obj.path}`);
    if (objects.length === 0) {
      return err(`Failed to introspect service ${svc}: no active objects`);
    }
    return { output: objects, actions: [] };
  }

  if (sub === 'introspect' && args.length === 3) {
    const svc = normalizeBusctlService(args[1]);
    const path = normalizeBusctlPath(args[2]);
    if (
      svc === 'xyz.openbmc_project.HwmonTempSensor' &&
      path === '/xyz/openbmc_project/sensors/temperature/inlet_temp'
    ) {
      if (!isInletTempOnline(state)) {
        return err(`Failed to introspect ${path}: object not online`);
      }
      return {
        output: [
          'NAME                                                  TYPE      SIGNATURE RESULT/VALUE',
          'xyz.openbmc_project.Sensor.Value                      interface -         -',
          `.Value                                                property  d         ${state.rawRegTempC}`,
          '.Unit                                                 property  s         "xyz.openbmc_project.Sensor.Value.Unit.DegreesC"',
          'xyz.openbmc_project.State.Decorator.OperationalStatus interface -         -',
          `.Functional                                           property  b         ${state.sensorFunctional}`,
        ],
        actions: [],
      };
    }
    if (svc === 'xyz.openbmc_project.State.Host' && path === '/xyz/openbmc_project/state/host0') {
      return {
        output: [
          'NAME                           TYPE      SIGNATURE RESULT/VALUE',
          'xyz.openbmc_project.State.Host interface -         -',
          `.CurrentHostState              property  s         "xyz.openbmc_project.State.Host.HostState.${state.hostState}"`,
        ],
        actions: [],
      };
    }
    if (
      svc === 'xyz.openbmc_project.State.FanCtrl' &&
      path === '/xyz/openbmc_project/settings/fanctrl/zone0'
    ) {
      return {
        output: [
          'NAME                             TYPE      SIGNATURE RESULT/VALUE',
          'xyz.openbmc_project.Control.Mode interface -         -',
          `.Manual                          property  b         ${state.manualMode}`,
        ],
        actions: [],
      };
    }
    return err(`Failed to introspect ${svc} ${path}: unknown object`);
  }

  if (sub === 'get-property' && args.length === 5) {
    const svc = normalizeBusctlService(args[1]);
    const path = normalizeBusctlPath(args[2]);
    const iface = args[3];
    const prop = args[4];
    if (
      svc === 'xyz.openbmc_project.HwmonTempSensor' &&
      path === '/xyz/openbmc_project/sensors/temperature/inlet_temp'
    ) {
      if (!isInletTempOnline(state)) {
        return err(`Call failed: ${path} is offline`);
      }
      if (iface === 'xyz.openbmc_project.Sensor.Value' && prop === 'Value') {
        return { output: [`d ${state.rawRegTempC}`], actions: [] };
      }
      if (
        iface === 'xyz.openbmc_project.State.Decorator.OperationalStatus' &&
        prop === 'Functional'
      ) {
        return { output: [`b ${state.sensorFunctional}`], actions: [] };
      }
    }
    if (
      svc === 'xyz.openbmc_project.State.FanCtrl' &&
      path === '/xyz/openbmc_project/settings/fanctrl/zone0' &&
      iface === 'xyz.openbmc_project.Control.Mode' &&
      prop === 'Manual'
    ) {
      return { output: [`b ${state.manualMode}`], actions: [] };
    }
    if (
      svc === 'xyz.openbmc_project.State.Host' &&
      path === '/xyz/openbmc_project/state/host0' &&
      iface === 'xyz.openbmc_project.State.Host' &&
      prop === 'CurrentHostState'
    ) {
      return {
        output: [`s "xyz.openbmc_project.State.Host.HostState.${state.hostState}"`],
        actions: [],
      };
    }
    if (
      svc === 'xyz.openbmc_project.Settings' &&
      path === '/xyz/openbmc_project/control/host0/power_restore_policy' &&
      iface === 'xyz.openbmc_project.Control.Power.RestorePolicy' &&
      prop === 'PowerRestorePolicy'
    ) {
      return {
        output: [`s "xyz.openbmc_project.Control.Power.RestorePolicy.Policy.${state.powerPolicy}"`],
        actions: [],
      };
    }
    if (
      svc === 'xyz.openbmc_project.Settings' &&
      path === '/xyz/openbmc_project/software/apply_time' &&
      iface === 'xyz.openbmc_project.Software.ApplyTime' &&
      prop === 'RequestedApplyTime'
    ) {
      return {
        output: [`s "xyz.openbmc_project.Software.ApplyTime.RequestedApplyTimes.${state.fwApplyTime}"`],
        actions: [],
      };
    }
    return err(`Failed to get property ${iface}.${prop} on ${svc} ${path}`);
  }

  if (sub === 'set-property' && args.length === 7) {
    const svc = normalizeBusctlService(args[1]);
    const path = normalizeBusctlPath(args[2]);
    const iface = args[3];
    const prop = args[4];
    const sig = args[5];
    const rawVal = args[6];
    if (
      svc === 'xyz.openbmc_project.State.FanCtrl' &&
      path === '/xyz/openbmc_project/settings/fanctrl/zone0' &&
      iface === 'xyz.openbmc_project.Control.Mode' &&
      prop === 'Manual' &&
      sig === 'b' &&
      (rawVal === 'true' || rawVal === 'false')
    ) {
      const manual = rawVal === 'true';
      return {
        output: [`Set ${iface}.${prop} = ${manual}`],
        actions: [{ type: 'SET_MANUAL_MODE', manual }],
        syncBadge: `FanCtrl Manual=${manual}`,
      };
    }

    if (
      svc === 'xyz.openbmc_project.Settings' &&
      path === '/xyz/openbmc_project/control/host0/power_restore_policy' &&
      iface === 'xyz.openbmc_project.Control.Power.RestorePolicy' &&
      prop === 'PowerRestorePolicy' &&
      sig === 's'
    ) {
      const shortVal = rawVal.replace(
        /^xyz\.openbmc_project\.Control\.Power\.RestorePolicy\.Policy\./,
        '',
      );
      if (shortVal === 'AlwaysOn' || shortVal === 'AlwaysOff' || shortVal === 'Restore') {
        return {
          output: [`Set ${iface}.${prop} = ${shortVal}`],
          actions: [{ type: 'SET_POWER_POLICY', policy: shortVal }],
          syncBadge: `PowerRestorePolicy=${shortVal}`,
        };
      }
      return err(`Invalid PowerRestorePolicy value: ${rawVal}`);
    }

    if (
      svc === 'xyz.openbmc_project.Settings' &&
      path === '/xyz/openbmc_project/software/apply_time' &&
      iface === 'xyz.openbmc_project.Software.ApplyTime' &&
      prop === 'RequestedApplyTime' &&
      sig === 's'
    ) {
      const shortVal = rawVal.replace(
        /^xyz\.openbmc_project\.Software\.ApplyTime\.RequestedApplyTimes\./,
        '',
      );
      if (shortVal === 'Immediate' || shortVal === 'OnReset') {
        return {
          output: [`Set ${iface}.${prop} = ${shortVal}`],
          actions: [{ type: 'SET_FW_APPLY_TIME', applyTime: shortVal }],
          syncBadge: `RequestedApplyTime=${shortVal}`,
        };
      }
      return err(`Invalid RequestedApplyTime value: ${rawVal}`);
    }

    return err(`Failed to set property ${iface}.${prop} on ${svc} ${path}`);
  }

  return err(`busctl: invalid arguments for "${sub}"`);
}

function handlePldmtool(args: string[], state: VirtualBmcState): ShellCommandResult {
  if (
    args.length === 4 &&
    args[0] === 'base' &&
    args[1] === 'GetPLDMTypes' &&
    args[2] === '-m' &&
    /^\d+$/.test(args[3])
  ) {
    if (!state.mctpKernelEnabled) {
      return err('pldmtool: failed to open MCTP socket (kernel MCTP disabled)');
    }
    if (!state.mctpLinkUp) {
      return err(`pldmtool: MCTP endpoint EID ${args[3]} unreachable (mctpi2c2 is DOWN)`);
    }
    if (state.services['pldmd.service'] !== 'active') {
      return err('pldmtool: pldmd.service is not active');
    }
    return {
      output: [
        `GetPLDMTypes (EID ${args[3]}):`,
        '  Type 0: base (DSP0240)',
        '  Type 2: platform (DSP0248)',
        '  Type 3: bios (DSP0247)',
        '  Type 4: fru (DSP0257)',
        '  Type 5: firmware-update (DSP0267)',
      ],
      actions: [{ type: 'MARK_PLDM_TYPES_QUERIED' }],
      syncBadge: 'PLDM GetPLDMTypes OK',
    };
  }
  return err('Usage: pldmtool base GetPLDMTypes -m <eid>');
}

const SERVICE_ALIASES: Record<string, string> = {
  swampd: 'phosphor-pid-control.service',
  'swampd.service': 'phosphor-pid-control.service',
};

export function resolveServiceUnitName(
  input: string,
  services: Record<string, ServiceStatus>,
): string | null {
  if (input in services) {
    return input;
  }

  const lower = input.toLowerCase();
  const alias = SERVICE_ALIASES[lower];
  if (alias && alias in services) {
    return alias;
  }

  const keys = Object.keys(services);
  const exactCi = keys.find((k) => k.toLowerCase() === lower);
  if (exactCi) {
    return exactCi;
  }

  if (!lower.endsWith('.service')) {
    const withSuffix = `${lower}.service`;
    const suffixCi = keys.find((k) => k.toLowerCase() === withSuffix);
    if (suffixCi) {
      return suffixCi;
    }
  }

  return null;
}

function handleSystemctl(args: string[], state: VirtualBmcState): ShellCommandResult {
  if (args.length < 2) {
    return err('Usage: systemctl <status|start|restart|stop> <unit>');
  }
  const [sub, ...unitArgs] = args;
  if (sub === 'status') {
    const output: string[] = [];
    for (const rawUnit of unitArgs) {
      const unit = resolveServiceUnitName(rawUnit, state.services);
      if (!unit) {
        return err(`Unit ${rawUnit} could not be found.`);
      }
      const currentStatus: ServiceStatus = state.services[unit];
      output.push(
        `● ${unit}`,
        `   Active: ${currentStatus === 'active' ? 'active (running)' : currentStatus}`,
      );
    }
    return { output, actions: [] };
  }

  if (unitArgs.length !== 1) {
    return err('Usage: systemctl <status|start|restart|stop> <unit>');
  }
  const rawUnit = unitArgs[0];
  const unit = resolveServiceUnitName(rawUnit, state.services);
  if (!unit) {
    return err(`Unit ${rawUnit} could not be found.`);
  }
  if (sub === 'start') {
    return {
      output: [`Started ${unit}.`],
      actions: [{ type: 'SET_SERVICE_STATUS', service: unit, status: 'active' }],
      syncBadge: `${unit} -> active`,
    };
  }
  if (sub === 'stop') {
    return {
      output: [`Stopped ${unit}.`],
      actions: [{ type: 'SET_SERVICE_STATUS', service: unit, status: 'inactive' }],
      syncBadge: `${unit} -> inactive`,
    };
  }
  if (sub === 'restart') {
    const output = [`Restarted ${unit} (active/running).`];
    if (unit === 'xyz.openbmc_project.EntityManager.service') {
      if (state.blacklistedBuses.length === 0 && isFruDetected(state)) {
        output.push('EntityManager: FRU & configuration probe refreshed.');
      } else if (state.blacklistedBuses.length > 0) {
        output.push(
          `EntityManager warning: bus [${state.blacklistedBuses.join(', ')}] still in blacklist.json`,
        );
      }
    }
    return {
      output,
      actions: [{ type: 'RESTART_SERVICE', service: unit }],
      syncBadge: `${unit} restarted`,
    };
  }
  return err(`systemctl: unknown action "${sub}"`);
}

function handleJournalctl(args: string[], state: VirtualBmcState): ShellCommandResult {
  if (args.length !== 2 || args[0] !== '-u') {
    return err('Usage: journalctl -u <unit>');
  }
  const rawUnit = args[1];
  const unit = resolveServiceUnitName(rawUnit, state.services) ?? rawUnit;
  const lines: string[] = [];

  if (unit === 'xyz.openbmc_project.EntityManager.service') {
    if (state.blacklistedBuses.length > 0) {
      lines.push(
        `FruDevice: skipping blacklisted I2C bus [${state.blacklistedBuses.join(', ')}]`,
      );
    }
    if (!state.fruPresent) {
      lines.push('FruDevice: no FRU EEPROM detected on I2C bus 2');
    }
    if (state.fruProductName !== 'Baseboard_RevA') {
      lines.push(
        `EntityManager: Probe mismatch for ProductName=${state.fruProductName} (expected Baseboard_RevA)`,
      );
    }
    if (!state.gpioPresent) {
      lines.push('EntityManager: GPIO presence check failed for Baseboard_RevA');
    }
    if (lines.length === 0 && state.services[unit] === 'active') {
      lines.push(
        'EntityManager: Probe matched Baseboard_RevA -> exposed /xyz/openbmc_project/inventory/system/board/Baseboard',
      );
    }
  } else if (unit === 'xyz.openbmc_project.HwmonTempSensor.service') {
    if (!state.dtsTempEnabled) {
      lines.push('HwmonTempSensor: failed to open /sys/class/hwmon/hwmon0/temp1_input (ENOENT)');
    }
    if (!state.sensorFunctional) {
      lines.push('HwmonTempSensor: inlet_temp marked Functional=false');
    }
    if (lines.length === 0 && isInletTempOnline(state)) {
      lines.push(`HwmonTempSensor: inlet_temp reading ${state.rawRegTempC} C (Functional=true)`);
    }
  } else if (unit === 'pldmd.service' || unit === 'mctpd.service') {
    if (!state.mctpKernelEnabled) {
      lines.push(`${unit}: MCTP kernel driver disabled`);
    } else if (!state.mctpLinkUp) {
      lines.push(`${unit}: interface mctpi2c2 is DOWN`);
    } else {
      lines.push(`${unit}: MCTP link mctpi2c2 UP, ready for EID discovery`);
    }
  }

  const shortKey = unit.replace(/\.service$/, '').replace(/^xyz\.openbmc_project\./, '').toLowerCase();
  for (const line of state.journalLines) {
    if (
      line.toLowerCase().includes(shortKey) ||
      (CORE_SYSTEMD_SERVICES as readonly string[]).includes(unit) && lines.length < 2
    ) {
      lines.push(line);
    }
  }

  if (lines.length === 0) {
    lines.push(`-- No entries for ${unit} --`);
  }

  return { output: lines, actions: [] };
}

export function executeBmcShellCommand(
  rawInput: string,
  state: VirtualBmcState,
): ShellCommandResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { output: [], actions: [] };
  }

  if (UNSAFE_SHELL_PATTERN.test(trimmed)) {
    return err('sh: rejected unsafe shell metacharacters or command chaining');
  }

  if (trimmed.includes('>')) {
    return handleEcho(trimmed);
  }

  const tokens = tokenizeCommand(trimmed);
  if (!tokens || tokens.length === 0) {
    return err('sh: unterminated quote');
  }

  const [cmd, ...args] = tokens;
  switch (cmd) {
    case 'help':
      return handleHelp();
    case 'clear':
      return { output: [], actions: [] };
    case 'cat':
      return handleCat(args, state);
    case 'echo':
      return handleEcho(trimmed);
    case 'em-blacklist':
      return handleEmBlacklist(args);
    case 'fw_printenv':
      return handleFwPrintenv(args, state);
    case 'fw_setenv':
      return handleFwSetenv(args);
    case 'mctp':
      return handleMctp(args, state);
    case 'obmcutil':
      return handleObmcutil(args, state);
    case 'mapper':
      return handleMapper(args, state);
    case 'busctl':
      return handleBusctl(args, state);
    case 'pldmtool':
      return handlePldmtool(args, state);
    case 'ipmitool':
      if (args.length === 2 && args[0] === 'sel' && args[1] === 'list') {
        if (state.loggingEntries.length === 0) {
          return { output: ['SEL has no entries.'], actions: [] };
        }
        return {
          output: state.loggingEntries.map(
            (e) =>
              `   ${e.id} | ${e.timestamp.slice(0, 10)} | ${e.timestamp.slice(11, 19)} | ${e.source.replace('xyz.openbmc_project.', '')} | ${e.severity} | ${e.resolved ? 'Deasserted' : 'Asserted'}`,
          ),
          actions: [],
        };
      }
      return err('Usage: ipmitool sel list');
    case 'systemctl':
      return handleSystemctl(args, state);
    case 'journalctl':
      return handleJournalctl(args, state);
    default:
      return err(`sh: ${cmd}: command not found (輸入 help 查看支援指令)`);
  }
}

export function canRunInVirtualShell(rawInput: string, state: VirtualBmcState): boolean {
  const trimmed = rawInput.trim();
  if (!trimmed || UNSAFE_SHELL_PATTERN.test(trimmed) || /<[^>\s]+>/.test(trimmed)) {
    return false;
  }
  const probe = executeBmcShellCommand(trimmed, state);
  return !probe.isError;
}

export function getQuickCommandsForLesson(lesson: LessonSpec): { label: string; cmd: string }[] {
  const wb = lesson.workbench;
  switch (wb.kind) {
    case 'yocto-build':
      if (wb.mode === 'uboot-bootside') {
        return [
          { label: '查看 cmdline', cmd: 'cat /proc/cmdline' },
          { label: '查看 bootside', cmd: 'fw_printenv bootside' },
          { label: '切換至 b', cmd: 'fw_setenv bootside b' },
          { label: '重啟 BMC', cmd: 'obmcutil bmcreboot' },
        ];
      }
      if (wb.mode === 'kernel-sysfs') {
        return [
          { label: '讀 hwmon', cmd: 'cat /sys/class/hwmon/hwmon0/temp1_input' },
          { label: '綁定 lm75', cmd: 'echo 2-0048 > /sys/bus/i2c/drivers/lm75/bind' },
          { label: '查 HwmonTempSensor', cmd: 'journalctl -u xyz.openbmc_project.HwmonTempSensor.service' },
        ];
      }
      return [
        { label: '查看 cmdline', cmd: 'cat /proc/cmdline' },
        { label: '列出服務', cmd: 'busctl list' },
        { label: '說明', cmd: 'help' },
      ];

    case 'dbus-explorer':
      if (wb.mode === 'entity-probe') {
        return [
          { label: '讀 blacklist', cmd: 'cat /usr/share/entity-manager/blacklist.json' },
          { label: '清除黑名單', cmd: 'em-blacklist clear' },
          { label: '重啟 EntityManager', cmd: 'systemctl restart xyz.openbmc_project.EntityManager.service' },
          { label: '查 EM 日誌', cmd: 'journalctl -u xyz.openbmc_project.EntityManager.service' },
        ];
      }
      if (wb.mode === 'object-mapper') {
        return [
          { label: '查詢 inlet_temp', cmd: 'mapper get-service /xyz/openbmc_project/sensors/temperature/inlet_temp' },
          { label: '查詢 p12v_rail', cmd: 'mapper get-service /xyz/openbmc_project/sensors/voltage/p12v_rail' },
          { label: '列出 sensors 子樹', cmd: 'mapper subtree /xyz/openbmc_project/sensors' },
        ];
      }
      return [
        { label: '列出服務', cmd: 'busctl list' },
        { label: '內省 inlet_temp', cmd: 'busctl introspect xyz.openbmc_project.HwmonTempSensor /xyz/openbmc_project/sensors/temperature/inlet_temp' },
        { label: '查詢 host0', cmd: 'mapper get-service /xyz/openbmc_project/state/host0' },
      ];

    case 'fru-scanner':
      return [
        { label: '讀 blacklist', cmd: 'cat /usr/share/entity-manager/blacklist.json' },
        { label: '清除黑名單', cmd: 'em-blacklist clear' },
        { label: '重啟 EntityManager', cmd: 'systemctl restart xyz.openbmc_project.EntityManager.service' },
        { label: '查 FRU 物件', cmd: 'mapper get-service /xyz/openbmc_project/inventory/system/board/Baseboard' },
      ];

    case 'logging-sel':
      return [
        { label: '查看 Logging 樹', cmd: 'busctl tree xyz.openbmc_project.Logging' },
        { label: '查看 SEL 紀錄', cmd: 'ipmitool sel list' },
        { label: '查 Oem/Logging 服務', cmd: 'busctl list' },
      ];

    case 'sensor-pid':
      return [
        { label: '讀 hwmon', cmd: 'cat /sys/class/hwmon/hwmon0/temp1_input' },
        { label: '讀 Sensor Value', cmd: 'busctl get-property xyz.openbmc_project.HwmonTempSensor /xyz/openbmc_project/sensors/temperature/inlet_temp xyz.openbmc_project.Sensor.Value Value' },
        { label: '切換手動風扇', cmd: 'busctl set-property xyz.openbmc_project.State.FanCtrl /xyz/openbmc_project/settings/fanctrl/zone0 xyz.openbmc_project.Control.Mode Manual b true' },
        { label: '回復自動 PID', cmd: 'busctl set-property xyz.openbmc_project.State.FanCtrl /xyz/openbmc_project/settings/fanctrl/zone0 xyz.openbmc_project.Control.Mode Manual b false' },
      ];

    case 'state-targets':
      return [
        { label: '查 Host 狀態', cmd: 'obmcutil state' },
        { label: '開機', cmd: 'obmcutil poweron' },
        { label: '優雅關機', cmd: 'obmcutil poweroff' },
        { label: '設 AlwaysOn', cmd: 'busctl set-property xyz.openbmc_project.Settings /xyz/openbmc_project/control/host0/power_restore_policy xyz.openbmc_project.Control.Power.RestorePolicy PowerRestorePolicy s AlwaysOn' },
      ];

    case 'protocol-trace':
      return [
        { label: '查 MCTP 介面', cmd: 'mctp link' },
        { label: '啟用 mctpi2c2', cmd: 'mctp link set mctpi2c2 up' },
        { label: '查詢 PLDM Types', cmd: 'pldmtool base GetPLDMTypes -m 10' },
        { label: '查 pldmd 日誌', cmd: 'journalctl -u pldmd.service' },
      ];

    case 'fw-update':
      return [
        { label: '查看 ApplyTime', cmd: 'busctl get-property xyz.openbmc_project.Settings /xyz/openbmc_project/software/apply_time xyz.openbmc_project.Software.ApplyTime RequestedApplyTime' },
        { label: '設為 OnReset', cmd: 'busctl set-property xyz.openbmc_project.Settings /xyz/openbmc_project/software/apply_time xyz.openbmc_project.Software.ApplyTime RequestedApplyTime s OnReset' },
        { label: '查看 bootside', cmd: 'fw_printenv bootside' },
        { label: '重啟 BMC', cmd: 'obmcutil bmcreboot' },
      ];
  }
}
