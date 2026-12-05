import type { CoreRepoId, CrossRepoEdge } from '../types/curriculum';
import { CORE_REPO_LIST } from './repos';

export const ALL_CORE_REPO_IDS: CoreRepoId[] = CORE_REPO_LIST.map((r) => r.id);

export const SYSTEM_OVERVIEW_EDGES: CrossRepoEdge[] = [
  {
    from: 'openbmc',
    to: 'linux',
    protocol: 'Yocto Recipe',
    summary: 'meta-aspeed / meta-phosphor 編譯 fitImage 與核心 Device Tree。',
  },
  {
    from: 'openbmc',
    to: 'u-boot',
    protocol: 'Yocto Recipe',
    summary: '打包 SPL / U-Boot 與雙映像 bootside 環境變數定義。',
  },
  {
    from: 'linux',
    to: 'dbus-sensors',
    protocol: 'hwmon sysfs',
    summary: '核心驅動透過 /sys/class/hwmon/* 將硬體讀值提供給使用者態感測器服務。',
  },
  {
    from: 'linux',
    to: 'pldm',
    protocol: 'AF_MCTP',
    summary: 'MCTP 核心網路子系統提供 socket(AF_MCTP) 傳送與接收 PLDM 封包。',
  },
  {
    from: 'u-boot',
    to: 'phosphor-bmc-code-mgmt',
    protocol: 'fw_setenv',
    summary: '韌體更新完成後呼叫 fw_setenv 切換 bootside=a/b 並於重啟時檢查。',
  },
  {
    from: 'phosphor-dbus-interfaces',
    to: 'sdbusplus',
    protocol: 'sdbus++ YAML',
    summary: '從 YAML 介面契約於建置期生成 C++ Server/Client 標頭與序列化碼。',
  },
  {
    from: 'sdbusplus',
    to: 'phosphor-objmgr',
    protocol: 'ObjectManager',
    summary: '各服務透過 sdbusplus 發佈 InterfacesAdded 供 ObjectMapper 動態索引。',
  },
  {
    from: 'phosphor-objmgr',
    to: 'bmcweb',
    protocol: 'GetSubTree',
    summary: 'bmcweb 向 ObjectMapper 反查動態 D-Bus path 與對應服務名稱。',
  },
  {
    from: 'entity-manager',
    to: 'dbus-sensors',
    protocol: 'Configuration.*',
    summary: 'FruDevice / EntityManager 探測到板卡後發佈動態感測器 JSON 組態。',
  },
  {
    from: 'dbus-sensors',
    to: 'phosphor-pid-control',
    protocol: 'Sensor.Value',
    summary: 'swampd 讀取 D-Bus Sensor.Value 計算 PID 閉迴路風扇 PWM 需求。',
  },
  {
    from: 'dbus-sensors',
    to: 'phosphor-logging',
    protocol: 'Logging.Create',
    summary: '感測器跨越 Critical / Warning 門檻時上報結構化錯誤事件。',
  },
  {
    from: 'phosphor-state-manager',
    to: 'pldm',
    protocol: 'SoftPowerOff',
    summary: 'obmc-host-shutdown@0.target 透過 pldmSoftPowerOff.service 通知 Host 關機。',
  },
  {
    from: 'phosphor-state-manager',
    to: 'phosphor-host-ipmid',
    protocol: 'SoftPowerOff',
    summary: '當未安裝 PLDM 軟關機服務時，ConditionPathExists 退回由 IPMI 觸發軟關機。',
  },
  {
    from: 'bmcweb',
    to: 'phosphor-state-manager',
    protocol: 'D-Bus State.Host',
    summary: 'Redfish ComputerSystem.Reset 將目標轉換寫入 RequestedHostTransition。',
  },
  {
    from: 'bmcweb',
    to: 'phosphor-bmc-code-mgmt',
    protocol: 'UpdateService',
    summary: 'Redfish MultipartUpdate 上傳韌體映像至 /tmp/images 觸發驗簽與燒錄。',
  },
  {
    from: 'bmcweb',
    to: 'phosphor-logging',
    protocol: 'LogServices',
    summary: 'Redfish EventLog 即時轉換 /xyz/openbmc_project/logging/entry/* 輸出 JSON。',
  },
  {
    from: 'phosphor-host-ipmid',
    to: 'phosphor-logging',
    protocol: 'IPMI SEL',
    summary: 'ipmitool sel list 將 D-Bus Logging.Entry 轉換為標準 IPMI SEL 紀錄。',
  },
];
