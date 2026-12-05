import type { WorkbenchConfig } from '../../types/curriculum';
import { FruScannerWorkbench } from './FruScannerWorkbench';
import { LoggingSelWorkbench } from './LoggingSelWorkbench';
import { YoctoBuildWorkbench } from './YoctoBuildWorkbench';
import { DbusExplorerWorkbench } from './DbusExplorerWorkbench';
import { SensorPidWorkbench } from './SensorPidWorkbench';
import { StateTargetsWorkbench } from './StateTargetsWorkbench';
import { ProtocolTraceWorkbench } from './ProtocolTraceWorkbench';
import { FirmwareUpdateWorkbench } from './FirmwareUpdateWorkbench';

export function WorkbenchHost({ config }: { config: WorkbenchConfig }) {
  switch (config.kind) {
    case 'yocto-build':
      return <YoctoBuildWorkbench config={config} />;
    case 'dbus-explorer':
      return <DbusExplorerWorkbench config={config} />;
    case 'fru-scanner':
      return <FruScannerWorkbench config={config} />;
    case 'sensor-pid':
      return <SensorPidWorkbench config={config} />;
    case 'logging-sel':
      return <LoggingSelWorkbench />;
    case 'state-targets':
      return <StateTargetsWorkbench config={config} />;
    case 'protocol-trace':
      return <ProtocolTraceWorkbench config={config} />;
    case 'fw-update':
      return <FirmwareUpdateWorkbench config={config} />;
  }
}
