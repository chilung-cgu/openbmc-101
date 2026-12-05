export type ServiceStatus = 'active' | 'inactive' | 'failed';

export type PowerPolicy = 'AlwaysOn' | 'AlwaysOff' | 'Restore';

export type HostState =
  | 'Off'
  | 'TransitioningToRunning'
  | 'Running'
  | 'TransitioningToOff'
  | 'Quiesced';

export interface PidParams {
  kp: number;
  ki: number;
  kd: number;
  targetTempC: number;
  loadWatts: number;
}

export interface LoggingEntryRecord {
  id: number;
  message: string;
  severity: 'Warning' | 'Critical' | 'Error';
  source: string;
  additionalData: string;
  resolved: boolean;
  timestamp: string;
}

export interface ShellHistoryEntry {
  id: string;
  cmd: string;
  output: string[];
  isError?: boolean;
  syncBadge?: string;
}

export interface VirtualBmcState {
  // BSP / Kernel
  distroFeatures: string[];
  aspeedBound: boolean;
  dtsTempEnabled: boolean;
  mctpKernelEnabled: boolean;
  mctpLinkUp: boolean;
  rawRegTempC: number;
  selectedLayer: 'oe' | 'phosphor' | 'bsp';

  // U-Boot env
  bootside: 'a' | 'b';
  sideBHealthy: boolean;
  activeBootSide: 'a' | 'b';
  bootNonce: number;

  // EntityManager / FruDevice
  fruPresent: boolean;
  fruProductName: 'Baseboard_RevA' | 'Unknown_Board';
  gpioPresent: boolean;
  blacklistedBuses: number[];

  // Services / ObjectMapper
  services: Record<string, ServiceStatus>;

  // Sensors / PID
  sensorFunctional: boolean;
  manualMode: boolean;
  manualPwm: number;
  pidParams: PidParams;
  warningHighC: number;
  criticalHighC: number;

  // State Manager
  bmcState: 'Ready' | 'Rebooting';
  chassisState: 'Off' | 'On';
  hostState: HostState;
  powerPolicy: PowerPolicy;
  lastHostRunning: boolean;
  pldmSoftOffInstalled: boolean;
  activeTargets: string[];
  stateDescription: string;

  // Firmware Update
  fwStage: 'Idle' | 'Uploaded' | 'Verified' | 'VerifyFailed' | 'Flashed' | 'Rebooted';
  fwActiveSide: 'a' | 'b';
  fwStandbySide: 'a' | 'b';
  fwActivation: 'NotReady' | 'Ready' | 'Activating' | 'Active' | 'Failed';
  fwProgress: number;
  fwApplyTime: 'Immediate' | 'OnReset';
  fwSignatureValid: boolean;
  fwLogLine: string;

  // Structured Logging / SEL
  loggingEntries: LoggingEntryRecord[];

  // D-Bus explorer / protocol & Diagnostics
  selectedSchema: 'Sensor.Value' | 'State.Host';
  extraPropAdded: boolean;
  callMode: 'async' | 'signal';
  dbusEventLog: string[];
  mapperQueryResult: string | null;
  protocolStepIndex: number;
  journalLines: string[];
  redfishAuthValid: boolean;
  lastSyncBadge: string | null;
  pldmTypesQueried: boolean;
  mapperCheckedPaths: string[];
  commandLog: string[];
}

export type VirtualBmcAction =
  | { type: 'TOGGLE_DISTRO_FEATURE'; feature: string }
  | { type: 'TOGGLE_ASPEED_BOUND' }
  | { type: 'SELECT_LAYER'; layer: 'oe' | 'phosphor' | 'bsp' }
  | { type: 'TOGGLE_DTS_TEMP' }
  | { type: 'SET_DTS_TEMP'; enabled: boolean }
  | { type: 'TOGGLE_MCTP_KERNEL' }
  | { type: 'SET_MCTP_LINK'; up: boolean }
  | { type: 'SET_RAW_REG_TEMP'; tempC: number }
  | { type: 'SET_BOOTSIDE'; side: 'a' | 'b' }
  | { type: 'TOGGLE_SIDE_B_HEALTHY' }
  | { type: 'SET_SIDE_B_HEALTHY'; healthy: boolean }
  | { type: 'TRIGGER_UBOOT_BOOT' }
  | { type: 'TOGGLE_FRU_PRESENT' }
  | { type: 'SET_FRU_PRESENT'; present: boolean }
  | { type: 'SET_FRU_PRODUCT_NAME'; productName: 'Baseboard_RevA' | 'Unknown_Board' }
  | { type: 'TOGGLE_GPIO_PRESENT' }
  | { type: 'SET_GPIO_PRESENT'; present: boolean }
  | { type: 'SET_BLACKLISTED_BUSES'; buses: number[] }
  | { type: 'SET_SERVICE_STATUS'; service: string; status: ServiceStatus }
  | { type: 'RESTART_SERVICE'; service: string }
  | { type: 'TOGGLE_SENSOR_FUNCTIONAL' }
  | { type: 'SET_SENSOR_FUNCTIONAL'; functional: boolean }
  | { type: 'SET_MANUAL_MODE'; manual: boolean }
  | { type: 'SET_MANUAL_PWM'; pwm: number }
  | { type: 'SET_PID_PARAMS'; params: Partial<PidParams> }
  | {
      type: 'TRIGGER_HOST_TRANSITION';
      action: 'PowerOn' | 'GracefulShutdown' | 'ForceOff' | 'HostQuiesce';
    }
  | { type: 'SET_POWER_POLICY'; policy: PowerPolicy }
  | { type: 'TOGGLE_LAST_HOST_RUNNING' }
  | { type: 'SET_PLDM_SOFTOFF_INSTALLED'; installed: boolean }
  | { type: 'SET_FW_APPLY_TIME'; applyTime: 'Immediate' | 'OnReset' }
  | { type: 'SET_FW_SIGNATURE_VALID'; valid: boolean }
  | { type: 'ADVANCE_FW_UPDATE' }
  | { type: 'RESET_FW_UPDATE'; initialActiveSide?: 'a' | 'b' }
  | {
      type: 'CREATE_LOGGING_ENTRY';
      message: string;
      severity: 'Warning' | 'Critical' | 'Error';
      source: string;
      additionalData: string;
    }
  | { type: 'TOGGLE_LOGGING_RESOLVED'; id: number }
  | { type: 'DELETE_LOGGING_ENTRY'; id: number }
  | { type: 'CLEAR_LOGGING_ENTRIES' }
  | { type: 'SET_SELECTED_SCHEMA'; schema: 'Sensor.Value' | 'State.Host' }
  | { type: 'TOGGLE_EXTRA_PROP' }
  | { type: 'SET_CALL_MODE'; mode: 'async' | 'signal' }
  | { type: 'APPEND_DBUS_EVENT'; line: string }
  | { type: 'SET_MAPPER_QUERY_RESULT'; result: string | null }
  | { type: 'SET_PROTOCOL_STEP'; index: number }
  | { type: 'APPEND_JOURNAL_LINE'; line: string }
  | { type: 'SET_REDFISH_AUTH_VALID'; valid: boolean }
  | { type: 'SET_LAST_SYNC_BADGE'; badge: string | null }
  | { type: 'MARK_PLDM_TYPES_QUERIED' }
  | { type: 'RECORD_MAPPER_PATH'; path: string }
  | { type: 'RECORD_COMMAND'; cmd: string }
  | { type: 'PATCH_STATE'; patch: Partial<VirtualBmcState> };
