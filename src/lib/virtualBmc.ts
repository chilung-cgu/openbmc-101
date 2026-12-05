import type { LessonSpec } from '../types/curriculum';
import type { ServiceStatus, VirtualBmcAction, VirtualBmcState } from '../types/virtualBmc';
import {
  advanceFirmwareUpdate,
  computeStateTransition,
  simulateUbootBoot,
} from './simulators';

export const CORE_SYSTEMD_SERVICES = [
  'xyz.openbmc_project.ObjectMapper.service',
  'xyz.openbmc_project.EntityManager.service',
  'xyz.openbmc_project.HwmonTempSensor.service',
  'xyz.openbmc_project.PSUSensor.service',
  'phosphor-pid-control.service',
  'bmcweb.service',
  'pldmd.service',
  'mctpd.service',
] as const;

function createDefaultServices(): Record<string, ServiceStatus> {
  const map: Record<string, ServiceStatus> = {};
  for (const svc of CORE_SYSTEMD_SERVICES) {
    map[svc] = 'active';
  }
  return map;
}

export function createInitialVirtualBmcState(
  lesson: LessonSpec,
  faultPatch?: Partial<VirtualBmcState>,
): VirtualBmcState {
  const wb = lesson.workbench;

  const defaultDistroFeatures =
    wb.kind === 'yocto-build'
      ? [...wb.defaultDistroFeatures]
      : ['phosphor-mmc', 'df-mctp', 'df-pldm'];

  const rawRegTempC = wb.kind === 'sensor-pid' ? wb.defaultTempC : 38;
  const targetTempC = wb.kind === 'sensor-pid' ? wb.targetTempC : 45;
  const warningHighC = wb.kind === 'sensor-pid' ? wb.warningHighC : 70;
  const criticalHighC = wb.kind === 'sensor-pid' ? wb.criticalHighC : 85;
  const fruPresent = wb.kind === 'sensor-pid' ? wb.fruPresent : true;

  const initialHostAction =
    wb.kind === 'state-targets' && wb.initialHostState === 'Off'
      ? 'ForceOff'
      : wb.kind === 'state-targets' && wb.initialHostState === 'Quiesced'
        ? 'HostQuiesce'
        : 'PowerOn';
  const stateInit = computeStateTransition(initialHostAction);

  const fwActiveSide = wb.kind === 'fw-update' ? wb.initialActiveSide : 'a';
  const fwStandbySide = fwActiveSide === 'a' ? 'b' : 'a';
  const fwApplyTime = wb.kind === 'fw-update' ? wb.defaultApplyTime : 'Immediate';

  const selectedSchema =
    wb.kind === 'dbus-explorer' && wb.focusInterface.includes('State.Host')
      ? 'State.Host'
      : 'Sensor.Value';

  const base: VirtualBmcState = {
    distroFeatures: defaultDistroFeatures,
    aspeedBound: true,
    dtsTempEnabled: true,
    mctpKernelEnabled: true,
    mctpLinkUp: true,
    rawRegTempC,
    selectedLayer: 'phosphor',

    bootside: 'a',
    sideBHealthy: true,
    activeBootSide: 'a',
    bootNonce: 0,

    fruPresent,
    fruProductName: 'Baseboard_RevA',
    gpioPresent: true,
    blacklistedBuses: [],

    services: createDefaultServices(),

    sensorFunctional: true,
    manualMode: false,
    manualPwm: 60,
    pidParams: {
      kp: 2.4,
      ki: 0.35,
      kd: 0.8,
      targetTempC,
      loadWatts: 60,
    },
    warningHighC,
    criticalHighC,

    bmcState: 'Ready',
    chassisState: stateInit.chassisState,
    hostState: stateInit.hostState,
    powerPolicy: wb.kind === 'state-targets' ? wb.initialPowerPolicy : 'Restore',
    lastHostRunning: stateInit.hostState === 'Running',
    pldmSoftOffInstalled: true,
    activeTargets: stateInit.activeTargets,
    stateDescription: stateInit.description,

    fwStage: 'Idle',
    fwActiveSide,
    fwStandbySide,
    fwActivation: 'NotReady',
    fwProgress: 0,
    fwApplyTime,
    fwSignatureValid: true,
    fwLogLine: '待命中：點擊「推進更新步驟」模擬一次雙映像韌體更新',

    loggingEntries: [
      {
        id: 1,
        message: 'xyz.openbmc_project.Sensor.Threshold.Error.Critical',
        severity: 'Critical',
        source: 'xyz.openbmc_project.HwmonTempSensor',
        additionalData: 'SENSOR_DATA=88.5°C THRESHOLD_HIGH=85.0°C',
        resolved: false,
        timestamp: '2026-12-05T09:10:12Z',
      },
    ],

    selectedSchema,
    extraPropAdded: false,
    callMode: 'async',
    dbusEventLog: ['boost::asio io_context 運行中（單執行緒事件迴圈保持非阻塞）'],
    mapperQueryResult: null,
    protocolStepIndex: 0,
    journalLines: [
      'systemd[1]: Started Phosphor Object Mapper.',
      'EntityManager[214]: Inventory Added: /xyz/openbmc_project/inventory/system/board/Baseboard',
      'swampd[312]: Zone 0 PID closed-loop active.',
    ],
    redfishAuthValid: true,
    lastSyncBadge: null,
    pldmTypesQueried: false,
    mapperCheckedPaths: [],
    commandLog: [],
  };

  if (!faultPatch) return base;

  return {
    ...base,
    ...faultPatch,
    services: faultPatch.services ? { ...base.services, ...faultPatch.services } : base.services,
    pidParams: faultPatch.pidParams ? { ...base.pidParams, ...faultPatch.pidParams } : base.pidParams,
  };
}

export function virtualBmcReducer(
  state: VirtualBmcState,
  action: VirtualBmcAction,
): VirtualBmcState {
  switch (action.type) {
    case 'TOGGLE_DISTRO_FEATURE': {
      const exists = state.distroFeatures.includes(action.feature);
      let next = exists
        ? state.distroFeatures.filter((f) => f !== action.feature)
        : [...state.distroFeatures, action.feature];
      if (!exists && action.feature === 'phosphor-mmc') {
        next = next.filter((f) => f !== 'obmc-ubi-fs');
      } else if (!exists && action.feature === 'obmc-ubi-fs') {
        next = next.filter((f) => f !== 'phosphor-mmc');
      }
      return { ...state, distroFeatures: next };
    }
    case 'TOGGLE_ASPEED_BOUND':
      return { ...state, aspeedBound: !state.aspeedBound };
    case 'SELECT_LAYER':
      return { ...state, selectedLayer: action.layer };
    case 'TOGGLE_DTS_TEMP':
      return { ...state, dtsTempEnabled: !state.dtsTempEnabled };
    case 'SET_DTS_TEMP':
      return { ...state, dtsTempEnabled: action.enabled };
    case 'TOGGLE_MCTP_KERNEL':
      return {
        ...state,
        mctpKernelEnabled: !state.mctpKernelEnabled,
        mctpLinkUp: !state.mctpKernelEnabled ? state.mctpLinkUp : false,
      };
    case 'SET_MCTP_LINK':
      return { ...state, mctpLinkUp: action.up };
    case 'SET_RAW_REG_TEMP':
      return { ...state, rawRegTempC: action.tempC };
    case 'SET_BOOTSIDE':
      return { ...state, bootside: action.side };
    case 'TOGGLE_SIDE_B_HEALTHY':
      return { ...state, sideBHealthy: !state.sideBHealthy };
    case 'SET_SIDE_B_HEALTHY':
      return { ...state, sideBHealthy: action.healthy };
    case 'TRIGGER_UBOOT_BOOT': {
      const trace = simulateUbootBoot(state.bootside, state.sideBHealthy);
      return {
        ...state,
        activeBootSide: trace.actualBootSide,
        bootNonce: state.bootNonce + 1,
        journalLines: [
          ...state.journalLines.slice(-14),
          `u-boot: bootcmd bootside=${trace.requestedSide} -> mounted ${trace.rootfsLabel}${trace.fallbackTriggered ? ' (fallback)' : ''}`,
        ],
      };
    }
    case 'TOGGLE_FRU_PRESENT':
      return { ...state, fruPresent: !state.fruPresent };
    case 'SET_FRU_PRESENT':
      return { ...state, fruPresent: action.present };
    case 'SET_FRU_PRODUCT_NAME':
      return { ...state, fruProductName: action.productName };
    case 'TOGGLE_GPIO_PRESENT':
      return { ...state, gpioPresent: !state.gpioPresent };
    case 'SET_GPIO_PRESENT':
      return { ...state, gpioPresent: action.present };
    case 'SET_BLACKLISTED_BUSES':
      return { ...state, blacklistedBuses: action.buses };
    case 'SET_SERVICE_STATUS':
      return {
        ...state,
        services: { ...state.services, [action.service]: action.status },
      };
    case 'RESTART_SERVICE':
      return {
        ...state,
        services: { ...state.services, [action.service]: 'active' },
        journalLines: [
          ...state.journalLines.slice(-14),
          `systemd[1]: Restarted ${action.service} (active/running).`,
        ],
      };
    case 'TOGGLE_SENSOR_FUNCTIONAL':
      return { ...state, sensorFunctional: !state.sensorFunctional };
    case 'SET_SENSOR_FUNCTIONAL':
      return { ...state, sensorFunctional: action.functional };
    case 'SET_MANUAL_MODE':
      return { ...state, manualMode: action.manual };
    case 'SET_MANUAL_PWM':
      return { ...state, manualPwm: Math.max(0, Math.min(100, action.pwm)) };
    case 'SET_PID_PARAMS':
      return { ...state, pidParams: { ...state.pidParams, ...action.params } };
    case 'TRIGGER_HOST_TRANSITION': {
      const next = computeStateTransition(action.action);
      const softOffSvc = computeSoftOffService(state);
      const targets =
        action.action === 'GracefulShutdown'
          ? next.activeTargets.map((t) => (t === 'pldmSoftPowerOff.service' ? softOffSvc : t))
          : next.activeTargets;
      return {
        ...state,
        chassisState: next.chassisState,
        hostState: next.hostState,
        lastHostRunning: next.hostState === 'Running' ? true : next.hostState === 'Off' ? false : state.lastHostRunning,
        activeTargets: targets,
        stateDescription: next.description,
        journalLines: [
          ...state.journalLines.slice(-14),
          `phosphor-state-manager: ${action.action} -> CurrentHostState=${next.hostState}`,
        ],
      };
    }
    case 'SET_POWER_POLICY':
      return { ...state, powerPolicy: action.policy };
    case 'TOGGLE_LAST_HOST_RUNNING':
      return { ...state, lastHostRunning: !state.lastHostRunning };
    case 'SET_PLDM_SOFTOFF_INSTALLED':
      return { ...state, pldmSoftOffInstalled: action.installed };
    case 'SET_FW_APPLY_TIME':
      return { ...state, fwApplyTime: action.applyTime };
    case 'SET_FW_SIGNATURE_VALID':
      return { ...state, fwSignatureValid: action.valid };
    case 'ADVANCE_FW_UPDATE': {
      const next = advanceFirmwareUpdate(
        {
          stage: state.fwStage,
          activeSide: state.fwActiveSide,
          standbySide: state.fwStandbySide,
          activation: state.fwActivation,
          progress: state.fwProgress,
          logLine: state.fwLogLine,
        },
        state.fwApplyTime,
        state.fwSignatureValid,
      );
      return {
        ...state,
        fwStage: next.stage,
        fwActiveSide: next.activeSide,
        fwStandbySide: next.standbySide,
        fwActivation: next.activation,
        fwProgress: next.progress,
        fwLogLine: next.logLine,
        bootside:
          next.stage === 'Flashed'
            ? next.standbySide
            : next.stage === 'Rebooted'
              ? next.activeSide
              : state.bootside,
        activeBootSide: next.stage === 'Rebooted' ? next.activeSide : state.activeBootSide,
      };
    }
    case 'RESET_FW_UPDATE': {
      const side = action.initialActiveSide ?? 'a';
      return {
        ...state,
        fwStage: 'Idle',
        fwActiveSide: side,
        fwStandbySide: side === 'a' ? 'b' : 'a',
        fwActivation: 'NotReady',
        fwProgress: 0,
        fwLogLine: '已重置為初始狀態',
      };
    }
    case 'CREATE_LOGGING_ENTRY': {
      const nextId = state.loggingEntries.reduce((m, e) => Math.max(m, e.id), 0) + 1;
      const entry = {
        id: nextId,
        message: action.message,
        severity: action.severity,
        source: action.source,
        additionalData: action.additionalData,
        resolved: false,
        timestamp: `2026-12-05T09:${String(10 + (nextId % 49)).padStart(2, '0')}:00Z`,
      };
      return {
        ...state,
        loggingEntries: [...state.loggingEntries, entry],
        journalLines: [
          ...state.journalLines.slice(-14),
          `phosphor-log-manager: created /xyz/openbmc_project/logging/entry/${nextId} (${action.message})`,
        ],
      };
    }
    case 'TOGGLE_LOGGING_RESOLVED':
      return {
        ...state,
        loggingEntries: state.loggingEntries.map((e) =>
          e.id === action.id ? { ...e, resolved: !e.resolved } : e,
        ),
      };
    case 'DELETE_LOGGING_ENTRY':
      return {
        ...state,
        loggingEntries: state.loggingEntries.filter((e) => e.id !== action.id),
      };
    case 'CLEAR_LOGGING_ENTRIES':
      return {
        ...state,
        loggingEntries: [],
        journalLines: [
          ...state.journalLines.slice(-14),
          'phosphor-log-manager: DeleteAll invoked, cleared logging entries.',
        ],
      };
    case 'SET_SELECTED_SCHEMA':
      return { ...state, selectedSchema: action.schema };
    case 'TOGGLE_EXTRA_PROP':
      return { ...state, extraPropAdded: !state.extraPropAdded };
    case 'SET_CALL_MODE':
      return { ...state, callMode: action.mode };
    case 'APPEND_DBUS_EVENT':
      return {
        ...state,
        dbusEventLog: [...state.dbusEventLog.slice(-6), action.line],
      };
    case 'SET_MAPPER_QUERY_RESULT':
      return { ...state, mapperQueryResult: action.result };
    case 'SET_PROTOCOL_STEP':
      return { ...state, protocolStepIndex: action.index };
    case 'APPEND_JOURNAL_LINE':
      return { ...state, journalLines: [...state.journalLines.slice(-14), action.line] };
    case 'SET_REDFISH_AUTH_VALID':
      return { ...state, redfishAuthValid: action.valid };
    case 'SET_LAST_SYNC_BADGE':
      return { ...state, lastSyncBadge: action.badge };
    case 'MARK_PLDM_TYPES_QUERIED':
      return { ...state, pldmTypesQueried: true };
    case 'RECORD_MAPPER_PATH':
      return state.mapperCheckedPaths.includes(action.path)
        ? state
        : { ...state, mapperCheckedPaths: [...state.mapperCheckedPaths, action.path] };
    case 'RECORD_COMMAND':
      return { ...state, commandLog: [...state.commandLog, action.cmd] };
    case 'PATCH_STATE':
      return {
        ...state,
        ...action.patch,
        services: action.patch.services
          ? { ...state.services, ...action.patch.services }
          : state.services,
        pidParams: action.patch.pidParams
          ? { ...state.pidParams, ...action.patch.pidParams }
          : state.pidParams,
      };
  }
}

export function isFruDetected(state: VirtualBmcState): boolean {
  return state.fruPresent && !state.blacklistedBuses.includes(2);
}

export function isEntityProbeMatched(state: VirtualBmcState): boolean {
  return (
    isFruDetected(state) &&
    state.fruProductName === 'Baseboard_RevA' &&
    state.gpioPresent &&
    state.services['xyz.openbmc_project.EntityManager.service'] === 'active'
  );
}

export function isInletTempOnline(state: VirtualBmcState): boolean {
  return (
    isEntityProbeMatched(state) &&
    state.dtsTempEnabled &&
    state.sensorFunctional &&
    state.services['xyz.openbmc_project.HwmonTempSensor.service'] === 'active'
  );
}

export function computeSoftOffService(state: VirtualBmcState): string {
  return state.pldmSoftOffInstalled
    ? 'pldmSoftPowerOff.service'
    : 'xyz.openbmc_project.Ipmi.Internal.SoftPowerOff.service';
}
