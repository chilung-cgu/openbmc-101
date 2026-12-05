export type CoreRepoId =
  | 'openbmc'
  | 'linux'
  | 'u-boot'
  | 'phosphor-dbus-interfaces'
  | 'sdbusplus'
  | 'phosphor-objmgr'
  | 'entity-manager'
  | 'dbus-sensors'
  | 'phosphor-pid-control'
  | 'phosphor-state-manager'
  | 'phosphor-logging'
  | 'phosphor-bmc-code-mgmt'
  | 'bmcweb'
  | 'pldm'
  | 'phosphor-host-ipmid';

export type LayerId = 'bsp' | 'dbus' | 'daemons' | 'interfaces';

export interface RuntimeIdentityChain {
  systemdService: string;
  binary: string;
  dbusService?: string;
  dbusObjectPath?: string;
}

export interface CoreRepoMeta {
  id: CoreRepoId;
  name: string;
  githubSlug: string;
  layer: LayerId;
  layerLabel: string;
  recipePath: string;
  summary: string;
  keyArtifacts: string[];
  /** Paired repo when applicable, e.g. openbmc/libpldm */
  companionRepo?: string;
  runtimeChain?: RuntimeIdentityChain;
}

export type WorkbenchKind =
  | 'yocto-build'
  | 'dbus-explorer'
  | 'fru-scanner'
  | 'sensor-pid'
  | 'logging-sel'
  | 'state-targets'
  | 'protocol-trace'
  | 'fw-update';

export interface YoctoBuildConfig {
  kind: 'yocto-build';
  mode: 'layers' | 'kernel-sysfs' | 'uboot-bootside';
  defaultDistroFeatures: string[];
  defaultMachineFeatures: string[];
}

export interface DbusExplorerConfig {
  kind: 'dbus-explorer';
  mode: 'microservices' | 'yaml-interfaces' | 'sdbusplus-codegen' | 'object-mapper' | 'entity-probe';
  focusPath: string;
  focusInterface: string;
}

export interface FruScannerConfig {
  kind: 'fru-scanner';
  defaultBus: number;
  defaultAddr: string;
}

export interface LoggingSelConfig {
  kind: 'logging-sel';
}

export interface SensorPidConfig {
  kind: 'sensor-pid';
  defaultTempC: number;
  warningHighC: number;
  criticalHighC: number;
  targetTempC: number;
  fruPresent: boolean;
  showPidOscilloscope?: boolean;
}

export interface StateTargetsConfig {
  kind: 'state-targets';
  initialHostState: 'Off' | 'Running' | 'Quiesced';
  initialPowerPolicy: 'AlwaysOn' | 'AlwaysOff' | 'Restore';
}

export interface ProtocolTraceHop {
  id: string;
  repoId: CoreRepoId;
  actorLabel: string;
  protocol: string;
  action: string;
  payload: string;
}

export interface ProtocolTraceConfig {
  kind: 'protocol-trace';
  protocolTitle: string;
  requestLabel: string;
  hops: ProtocolTraceHop[];
}

export interface FwUpdateConfig {
  kind: 'fw-update';
  initialActiveSide: 'a' | 'b';
  defaultApplyTime: 'Immediate' | 'OnReset';
  showSignatureToggle?: boolean;
}

export type WorkbenchConfig =
  | YoctoBuildConfig
  | DbusExplorerConfig
  | FruScannerConfig
  | SensorPidConfig
  | LoggingSelConfig
  | StateTargetsConfig
  | ProtocolTraceConfig
  | FwUpdateConfig;

export interface ExperimentPrompt {
  title: string;
  actionHint: string;
  observe: string;
}

export interface CrossRepoEdge {
  from: CoreRepoId;
  to: CoreRepoId;
  protocol: string;
  summary: string;
}

export interface UpstreamRecipeRef {
  repoId: CoreRepoId;
  recipePath: string;
  artifacts: string[];
}

export interface CliCommandRef {
  cmd: string;
  purpose: string;
  sampleOutput: string;
}

export interface AnnotatedSnippet {
  title: string;
  sourcePath: string;
  lines: { code: string; note?: string }[];
}

export interface LessonSpec {
  id: string;
  chapterId: string;
  order: number;
  title: string;
  subtitle: string;
  analogy: {
    title: string;
    summary: string;
  };
  coreIdea: string;
  whyDesignedThisWay: string;
  experiments: ExperimentPrompt[];
  callout?: {
    kind: 'tip' | 'warning';
    title: string;
    text: string;
  };
  workbench: WorkbenchConfig;
  crossRepoGraph: {
    involvedRepoIds: CoreRepoId[];
    edges: CrossRepoEdge[];
  };
  upstreamRef: {
    recipes: UpstreamRecipeRef[];
    dbusInterfaces: string[];
    annotatedSnippet?: AnnotatedSnippet;
    cliCommands: CliCommandRef[];
  };
}

export interface ChapterMeta {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  phase: 1 | 2;
  plannedLessonTitles?: string[];
}
