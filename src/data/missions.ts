import { evaluateMissionCriteria, type DebugMissionSpec, type MissionCriterion } from '../types/mission';
import { isEntityProbeMatched, isFruDetected } from '../lib/virtualBmc';

function createMission(
  spec: Omit<DebugMissionSpec, 'checkSolved'>,
): DebugMissionSpec {
  return {
    ...spec,
    checkSolved: (state) => evaluateMissionCriteria(spec.criteria, state),
  };
}

const ch1Criteria: MissionCriterion[] = [
  {
    id: 'ch1-bootside-a',
    label: 'U-Boot bootside 已切回健康的 Side A',
    check: (state) => state.bootside === 'a',
  },
  {
    id: 'ch1-dts-temp',
    label: 'lm75 溫度感測器驅動已重新綁定（hwmon0 可讀）',
    check: (state) => state.dtsTempEnabled === true,
  },
];

const ch2Criteria: MissionCriterion[] = [
  {
    id: 'ch2-psusensor-active',
    label: 'xyz.openbmc_project.PSUSensor.service 已恢復為 active',
    check: (state) => state.services['xyz.openbmc_project.PSUSensor.service'] === 'active',
  },
  {
    id: 'ch2-mapper-checked',
    label: '已透過 ObjectMapper 驗證 p12v_rail 物件路徑',
    check: (state) =>
      state.mapperCheckedPaths.includes('/xyz/openbmc_project/sensors/voltage/p12v_rail'),
  },
];

const ch3Criteria: MissionCriterion[] = [
  {
    id: 'ch3-blacklist-cleared',
    label: 'EntityManager blacklist.json 黑名單已清空',
    check: (state) => state.blacklistedBuses.length === 0,
  },
  {
    id: 'ch3-em-restarted',
    label: '已重啟 EntityManager.service 重新掃描 FRU',
    check: (state) =>
      state.commandLog.some(
        (c) => c.includes('systemctl restart') && c.toLowerCase().includes('entitymanager'),
      ),
  },
  {
    id: 'ch3-probe-matched',
    label: 'FruDevice 成功讀取 FRU 且 EntityManager Probe 匹配成功',
    check: (state) => isFruDetected(state) && isEntityProbeMatched(state),
  },
];

const ch4Criteria: MissionCriterion[] = [
  {
    id: 'ch4-auto-pid',
    label: '風扇區域已切回自動 PID 閉迴路（Control.Mode.Manual = false）',
    check: (state) => !state.manualMode,
  },
];

const ch5Criteria: MissionCriterion[] = [
  {
    id: 'ch5-power-policy',
    label: '斷電恢復策略（PowerRestorePolicy）已設為 Restore',
    check: (state) => state.powerPolicy === 'Restore',
  },
  {
    id: 'ch5-host-running',
    label: '主機已脫離 Quiesced 並恢復為 Running 狀態',
    check: (state) => state.hostState === 'Running',
  },
];

const ch6Criteria: MissionCriterion[] = [
  {
    id: 'ch6-hwmon-active',
    label: 'xyz.openbmc_project.HwmonTempSensor.service 已啟動為 active',
    check: (state) => state.services['xyz.openbmc_project.HwmonTempSensor.service'] === 'active',
  },
  {
    id: 'ch6-mapper-subtree',
    label: '已透過 mapper subtree 確認 /xyz/openbmc_project/sensors 子樹回復',
    check: (state) => state.mapperCheckedPaths.includes('/xyz/openbmc_project/sensors'),
  },
];

const ch7Criteria: MissionCriterion[] = [
  {
    id: 'ch7-mctp-up',
    label: 'MCTP 網路介面 mctpi2c2 已設為 UP',
    check: (state) => state.mctpLinkUp === true,
  },
  {
    id: 'ch7-pldmd-active',
    label: 'pldmd.service 已啟動為 active',
    check: (state) => state.services['pldmd.service'] === 'active',
  },
  {
    id: 'ch7-pldm-queried',
    label: '已透過 pldmtool base GetPLDMTypes 成功查詢遠端 EID',
    check: (state) => state.pldmTypesQueried === true,
  },
];

const ch8Criteria: MissionCriterion[] = [
  {
    id: 'ch8-active-b',
    label: 'BMC 已切換至新映像 Side B 運行（fwActiveSide = b）',
    check: (state) => state.fwActiveSide === 'b',
  },
  {
    id: 'ch8-stage-rebooted',
    label: '韌體更新狀態已推進至 Rebooted',
    check: (state) => state.fwStage === 'Rebooted',
  },
];

export const DEBUG_MISSIONS: DebugMissionSpec[] = [
  createMission({
    id: 'mission-ch1-bsp',
    chapterId: 'ch1-bsp',
    chapterOrder: 1,
    title: 'Ch1 實戰：降級備援映像與失聯的 hwmon 節點',
    subtitle: 'U-Boot bootside · Linux sysfs driver bind',
    workbenchLessonId: 'uboot-dual-image',
    symptom:
      'BMC 目前落在異常的 Side B 分區（sideBHealthy=false），且讀取 /sys/class/hwmon/hwmon0/temp1_input 回傳 ENOENT。',
    initialFaultPatch: {
      bootside: 'b',
      activeBootSide: 'b',
      sideBHealthy: false,
      dtsTempEnabled: false,
    },
    recommendedCommands: [
      { label: '查看 cmdline', cmd: 'cat /proc/cmdline' },
      { label: '查看 bootside', cmd: 'fw_printenv bootside' },
      { label: '切回 Side A', cmd: 'fw_setenv bootside a' },
      { label: '讀 hwmon', cmd: 'cat /sys/class/hwmon/hwmon0/temp1_input' },
      { label: '綁定 lm75', cmd: 'echo 2-0048 > /sys/bus/i2c/drivers/lm75/bind' },
    ],
    hints: [
      '先檢查 U-Boot 環境變數 bootside 與 /sys/class/hwmon/hwmon0/temp1_input 的讀取狀態。',
      '使用 fw_setenv bootside a 切回健康的 Side A，並將 2-0048 寫入 lm75 sysfs bind 節點。',
      '依序執行：\nfw_setenv bootside a\necho 2-0048 > /sys/bus/i2c/drivers/lm75/bind',
    ],
    postmortem:
      '雙映像架構中 U-Boot 依據 bootside 環境變數決定掛載的 rootfs 分區；當特定 I2C 感測器尚未綁定驅動時，可透過 sysfs /sys/bus/i2c/drivers/<driver>/bind 動態觸發 probe，恢復 hwmon 抽象層節點。',
    criteria: ch1Criteria,
  }),
  createMission({
    id: 'mission-ch2-dbus',
    chapterId: 'ch2-dbus',
    chapterOrder: 2,
    title: 'Ch2 實戰：失蹤的電壓感測器與 ObjectMapper 追蹤',
    subtitle: 'D-Bus Daemon · ObjectMapper · systemd',
    workbenchLessonId: 'object-mapper-discovery',
    symptom:
      '查詢 /xyz/openbmc_project/sensors/voltage/p12v_rail 出現 FileNotFound，懷疑背後的 dbus-sensors daemon 已異常中止。',
    initialFaultPatch: {
      services: {
        'xyz.openbmc_project.PSUSensor.service': 'failed',
      },
    },
    recommendedCommands: [
      { label: '查詢 p12v_rail', cmd: 'mapper get-service /xyz/openbmc_project/sensors/voltage/p12v_rail' },
      { label: '查 PSUSensor 狀態', cmd: 'systemctl status xyz.openbmc_project.psusensor.service' },
      { label: '重啟 PSUSensor', cmd: 'systemctl restart xyz.openbmc_project.psusensor.service' },
    ],
    hints: [
      '先用 mapper get-service 或 systemctl status 確認 PSUSensor 服務是否存活。',
      '將 xyz.openbmc_project.psusensor.service 重新啟動後，再用 mapper get-service 重新查詢路徑。',
      '依序執行：\nsystemctl restart xyz.openbmc_project.psusensor.service\nmapper get-service /xyz/openbmc_project/sensors/voltage/p12v_rail',
    ],
    postmortem:
      'OpenBMC 的 ObjectMapper 會動態追蹤所有上線的 D-Bus well-known name。當某個 daemon（如 PSUSensor）崩潰或進入 failed 狀態時，其擁有的物件路徑會從通訊錄移除，必須重啟服務讓物件重新註冊。',
    criteria: ch2Criteria,
  }),
  createMission({
    id: 'mission-ch3-sensors',
    chapterId: 'ch3-sensors',
    chapterOrder: 3,
    title: 'Ch3 實戰：被黑名單封鎖的 I2C FRU 探測',
    subtitle: 'FruDevice · blacklist.json · EntityManager',
    workbenchLessonId: 'entity-manager-json-probe',
    symptom:
      'EntityManager 無法匹配 Baseboard_RevA，系統中完全看不到機板組態與溫度感測器。',
    initialFaultPatch: {
      blacklistedBuses: [2],
    },
    recommendedCommands: [
      { label: '查 EM 日誌', cmd: 'journalctl -u xyz.openbmc_project.EntityManager.service' },
      { label: '檢視黑名單', cmd: 'cat /usr/share/entity-manager/blacklist.json' },
      { label: '清除黑名單', cmd: 'em-blacklist clear' },
      { label: '重啟 EntityManager', cmd: 'systemctl restart xyz.openbmc_project.EntityManager.service' },
    ],
    hints: [
      '檢視 EntityManager 的 journalctl 日誌與 /usr/share/entity-manager/blacklist.json。',
      '清除 I2C bus 2 的黑名單設定後，必須重啟 EntityManager 才會重新觸發 FRU 掃描與 Probe。',
      '依序執行：\nem-blacklist clear\nsystemctl restart xyz.openbmc_project.EntityManager.service',
    ],
    postmortem:
      'FruDevice 啟動時會讀取 /usr/share/entity-manager/blacklist.json 跳過特定 I2C bus。若目標 bus 被誤列入黑名單，FRU EEPROM 不會被讀取，導致 EntityManager 的 Probe 條件永遠無法成立；清除黑名單後需重啟服務重新探測。',
    criteria: ch3Criteria,
  }),
  createMission({
    id: 'mission-ch4-thermal-log',
    chapterId: 'ch4-thermal-log',
    chapterOrder: 4,
    title: 'Ch4 實戰：被鎖在手動低轉速的過熱風扇',
    subtitle: 'phosphor-pid-control · Control.Mode.Manual',
    workbenchLessonId: 'pid-failsafe-and-manual',
    symptom:
      '進氣溫度已飆升至 86 °C，但風扇卻鎖死在 20% 低轉速，未隨溫度升高而加速散熱。',
    initialFaultPatch: {
      manualMode: true,
      manualPwm: 20,
      rawRegTempC: 86,
    },
    recommendedCommands: [
      {
        label: '讀 Manual 屬性',
        cmd: 'busctl get-property xyz.openbmc_project.State.FanCtrl /xyz/openbmc_project/settings/fanctrl/zone0 xyz.openbmc_project.Control.Mode Manual',
      },
      {
        label: '回復自動 PID',
        cmd: 'busctl set-property xyz.openbmc_project.State.FanCtrl /xyz/openbmc_project/settings/fanctrl/zone0 xyz.openbmc_project.Control.Mode Manual b false',
      },
    ],
    hints: [
      '檢查 phosphor-pid-control（swampd）zone0 的 Control.Mode.Manual 屬性是否被開啟。',
      '透過 busctl set-property 將 xyz.openbmc_project.Control.Mode 的 Manual 設回 false。',
      '執行：\nbusctl set-property xyz.openbmc_project.State.FanCtrl /xyz/openbmc_project/settings/fanctrl/zone0 xyz.openbmc_project.Control.Mode Manual b false',
    ],
    postmortem:
      '測試人員常透過 D-Bus 將 fanctrl zone 的 Manual 設為 true 來固定風扇 PWM。若測試後忘記關閉，PID 閉迴路會保持旁路狀態，高熱負載下將造成系統過熱；設回 false 即可立即恢復自動溫控調速。',
    criteria: ch4Criteria,
  }),
  createMission({
    id: 'mission-ch5-state',
    chapterId: 'ch5-state',
    chapterOrder: 5,
    title: 'Ch5 實戰：卡在 Quiesced 與錯誤的斷電恢復策略',
    subtitle: 'phosphor-state-manager · PowerRestorePolicy',
    workbenchLessonId: 'apr-and-soft-poweroff',
    symptom:
      '主機因先前開機異常卡在 Quiesced 狀態，且系統的斷電恢復策略被設為 AlwaysOff，無法在復電後自動回復。',
    initialFaultPatch: {
      hostState: 'Quiesced',
      chassisState: 'On',
      powerPolicy: 'AlwaysOff',
    },
    recommendedCommands: [
      { label: '查看系統狀態', cmd: 'obmcutil state' },
      {
        label: '設為 Restore',
        cmd: 'busctl set-property xyz.openbmc_project.Settings /xyz/openbmc_project/control/host0/power_restore_policy xyz.openbmc_project.Control.Power.RestorePolicy PowerRestorePolicy s Restore',
      },
      { label: '關機清除 Quiesced', cmd: 'obmcutil poweroff' },
      { label: '重新開機', cmd: 'obmcutil poweron' },
    ],
    hints: [
      '先用 obmcutil state 確認目前 HostState，並檢查 PowerRestorePolicy 設定。',
      '將 PowerRestorePolicy 設為 Restore，再執行關機（脫離 Quiesced）與重新開機。',
      '依序執行：\nbusctl set-property xyz.openbmc_project.Settings /xyz/openbmc_project/control/host0/power_restore_policy xyz.openbmc_project.Control.Power.RestorePolicy PowerRestorePolicy s Restore\nobmcutil poweroff\nobmcutil poweron',
    ],
    postmortem:
      '當 Host 進入 Quiesced 安全隔離狀態時，需先下達電源關閉流程清空錯誤狀態，再重新啟動 Host target；同時在 Settings daemon 調整 PowerRestorePolicy 為 Restore，確保 AC 復電時能恢復先前的運行狀態。',
    criteria: ch5Criteria,
  }),
  createMission({
    id: 'mission-ch6-redfish',
    chapterId: 'ch6-redfish',
    chapterOrder: 6,
    title: 'Ch6 實戰：Redfish Thermal 回應缺少溫度感測器',
    subtitle: 'bmcweb · ObjectMapper · HwmonTempSensor',
    workbenchLessonId: 'redfish-to-dbus-mapping',
    symptom:
      'Redfish /redfish/v1/Chassis/chassis/Thermal 端點回傳空溫度清單，但電壓感測器 p12v_rail 卻正常顯示。',
    initialFaultPatch: {
      services: {
        'xyz.openbmc_project.HwmonTempSensor.service': 'inactive',
      },
    },
    recommendedCommands: [
      { label: '列出 sensors 子樹', cmd: 'mapper subtree /xyz/openbmc_project/sensors' },
      { label: '查 HwmonTempSensor', cmd: 'systemctl status xyz.openbmc_project.hwmontempsensor.service' },
      { label: '啟動 HwmonTempSensor', cmd: 'systemctl start xyz.openbmc_project.hwmontempsensor.service' },
    ],
    hints: [
      '使用 mapper subtree /xyz/openbmc_project/sensors 確認哪些感測器有出現在 D-Bus 上。',
      '發現缺少 temperature 節點後，啟動 xyz.openbmc_project.hwmontempsensor.service 並再次檢查子樹。',
      '依序執行：\nsystemctl start xyz.openbmc_project.hwmontempsensor.service\nmapper subtree /xyz/openbmc_project/sensors',
    ],
    postmortem:
      'bmcweb 本身不直接讀取硬體，而是透過 ObjectMapper 查詢 /xyz/openbmc_project/sensors 子樹並聚合各 daemon 的 Sensor.Value。只要負責溫度的 HwmonTempSensor.service 未啟動，Redfish Thermal 就會缺漏對應項目。',
    criteria: ch6Criteria,
  }),
  createMission({
    id: 'mission-ch7-pldm-ipmi',
    chapterId: 'ch7-pldm-ipmi',
    chapterOrder: 7,
    title: 'Ch7 實戰：中斷的 MCTP 通道與沈默的 PLDM 探索',
    subtitle: 'AF_MCTP · mctpi2c2 · pldmd',
    workbenchLessonId: 'mctp-and-libpldm',
    symptom:
      '執行 pldmtool base GetPLDMTypes -m 8 失敗，無法取得遠端裝置的 PLDM 能力清單。',
    initialFaultPatch: {
      mctpLinkUp: false,
      pldmTypesQueried: false,
      services: {
        'pldmd.service': 'inactive',
      },
    },
    recommendedCommands: [
      { label: '查 MCTP 介面', cmd: 'mctp link' },
      { label: '啟用 mctpi2c2', cmd: 'mctp link set mctpi2c2 up' },
      { label: '啟動 pldmd', cmd: 'systemctl start pldmd.service' },
      { label: '查詢 PLDM Types', cmd: 'pldmtool base GetPLDMTypes -m 8' },
    ],
    hints: [
      '先檢查 mctp link 介面狀態與 pldmd.service 是否皆為運作中。',
      '依序將 mctpi2c2 介面設為 up、啟動 pldmd.service，最後以 pldmtool 查詢 EID 8。',
      '依序執行：\nmctp link set mctpi2c2 up\nsystemctl start pldmd.service\npldmtool base GetPLDMTypes -m 8',
    ],
    postmortem:
      'PLDM 封包依賴 Linux AF_MCTP 傳輸層。必須先確保底層實體介面（如 mctpi2c2）處於 UP 狀態，且上層 pldmd.service 正常運行，pldmtool 才能成功對遠端 EID 完成 DSP0240 GetPLDMTypes 交握。',
    criteria: ch7Criteria,
  }),
  createMission({
    id: 'mission-ch8-update-debug',
    chapterId: 'ch8-update-debug',
    chapterOrder: 8,
    title: 'Ch8 實戰：等待 OnReset 生效的新韌體映像',
    subtitle: 'phosphor-bmc-code-mgmt · RequestedApplyTime · bootside',
    workbenchLessonId: 'dual-image-flash-activation',
    symptom:
      '新韌體已寫入 Side B（fwStage=Flashed），RequestedApplyTime 為 OnReset，BMC 目前仍運行在 Side A。',
    initialFaultPatch: {
      fwStage: 'Flashed',
      fwApplyTime: 'OnReset',
      bootside: 'b',
      activeBootSide: 'a',
      fwActiveSide: 'a',
      fwStandbySide: 'b',
      fwProgress: 85,
      fwActivation: 'Active',
    },
    recommendedCommands: [
      {
        label: '查看 ApplyTime',
        cmd: 'busctl get-property xyz.openbmc_project.Settings /xyz/openbmc_project/software/apply_time xyz.openbmc_project.Software.ApplyTime RequestedApplyTime',
      },
      { label: '查看 bootside', cmd: 'fw_printenv bootside' },
      { label: '重啟 BMC 生效', cmd: 'obmcutil bmcreboot' },
    ],
    hints: [
      '先用 busctl get-property 與 fw_printenv bootside 確認 ApplyTime 與下次開機目標分區。',
      '既然 ApplyTime 為 OnReset 且 bootside 已指向 b，執行 obmcutil bmcreboot 即可完成切換。',
      '執行：\nobmcutil bmcreboot',
    ],
    postmortem:
      '當 RequestedApplyTime 設為 OnReset 時，phosphor-bmc-code-mgmt 完成備用分區寫入並更新 U-Boot bootside 後，不會主動重啟系統；必須等到管理員下達 BMC 重啟（如 obmcutil bmcreboot），U-Boot 才會正式切換至 Side B 啟動。',
    criteria: ch8Criteria,
  }),
];

export function getMissionByChapterId(chapterId: string): DebugMissionSpec | undefined {
  return DEBUG_MISSIONS.find((m) => m.chapterId === chapterId);
}
