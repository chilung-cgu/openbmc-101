import type { LessonSpec } from '../../types/curriculum';

export const CH4_LESSONS: LessonSpec[] = [
  {
    id: 'pid-control-loop',
    chapterId: 'ch4-thermal-log',
    order: 1,
    title: '4.1 swampd PID 閉迴路調速原理',
    subtitle: 'phosphor-pid-control 如何依溫度與風扇轉速動態輸出 PWM',
    analogy: {
      title: '會看溫度計調整油門的自動駕駛',
      summary:
        'swampd 就像定速巡航控制器：它每隔固定週期看一次「目標溫度與目前溫度的差距（誤差）」，算出需要的風扇目標轉速，再把控制訊號寫進 /sys/class/hwmon/hwmon*/pwm*，讓葉片轉速平順跟上散熱需求。',
    },
    coreIdea:
      'phosphor-pid-control.service 啟動 /usr/bin/swampd，依 EntityManager 的 D-Bus 組態或 /usr/share/swampd/config.json 建立 PID 控制迴路，並透過 xyz.openbmc_project.State.FanCtrl 服務暴露 /xyz/openbmc_project/settings/fanctrl/zone0 供狀態查詢與模式切換。',
    whyDesignedThisWay:
      '單純的「幾度就幾%轉速」階梯查表（Stepwise）容易在臨界溫度附近讓風扇忽快忽慢。使用 PID（比例-積分-微分）閉迴路控制，能消除穩態誤差並抑制震盪，同時把每個散熱分區（zone0, zone1...）獨立成 D-Bus 控制物件。',
    experiments: [
      {
        title: '觀察溫度與風扇葉片轉速連動',
        actionHint: '在工作台將溫度從 30°C 逐步拉升到 70°C',
        observe: '觀察 swampd 計算出的 PWM % 如何帶動右側 2.5D 風扇葉片加速旋轉。',
      },
      {
        title: '驗證閉迴路追蹤（Target 45°C）',
        actionHint: '將溫度調整至目標溫度 45°C 附近與低於目標溫度 25°C',
        observe: '比較高於目標與低於目標時 PWM 輸出的變化幅度，理解比例與積分項的作用。',
      },
    ],
    callout: {
      kind: 'tip',
      title: '從 systemd 到 D-Bus 的完整身分鏈',
      text: '在實機追蹤風扇控制時，請記住這條身分鏈：phosphor-pid-control.service -> /usr/bin/swampd -> xyz.openbmc_project.State.FanCtrl -> /xyz/openbmc_project/settings/fanctrl/zone0。',
    },
    workbench: {
      kind: 'sensor-pid',
      defaultTempC: 48,
      warningHighC: 65,
      criticalHighC: 80,
      targetTempC: 45,
      fruPresent: true,
    },
    crossRepoGraph: {
      involvedRepoIds: ['entity-manager', 'dbus-sensors', 'phosphor-pid-control', 'linux'],
      edges: [
        {
          from: 'entity-manager',
          to: 'phosphor-pid-control',
          protocol: 'D-Bus Configuration.*',
          summary: '提供 PID Zone、感測器對應與 failsafe PWM 組態',
        },
        {
          from: 'dbus-sensors',
          to: 'phosphor-pid-control',
          protocol: 'D-Bus Sensor.Value',
          summary: '提供即時溫度與目前風扇轉速（RPM）作為 PID 回授輸入',
        },
        {
          from: 'phosphor-pid-control',
          to: 'linux',
          protocol: 'sysfs pwm*',
          summary: 'swampd 將計算後的 PWM 佔空比寫入 hwmon pwm 節點（或經 D-Bus FanPwm）',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'phosphor-pid-control',
          recipePath: 'meta-phosphor/recipes-phosphor/fans/phosphor-pid-control_git.bb',
          artifacts: ['phosphor-pid-control.service', '/usr/bin/swampd', '/usr/bin/setsensor', '/usr/share/swampd/config.json'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.State.FanCtrl',
        'xyz.openbmc_project.Control.Mode',
        'xyz.openbmc_project.Control.FanPwm',
      ],
      annotatedSnippet: {
        title: 'phosphor-pid-control_git.bb（swampd 服務、設定路徑與編譯產物）',
        sourcePath: 'meta-phosphor/recipes-phosphor/fans/phosphor-pid-control_git.bb',
        lines: [
          { code: 'SERVICE_FILE = "phosphor-pid-control.service"', note: '啟動 /usr/bin/swampd 的 systemd 服務單元' },
          { code: 'FILES:${PN} = "${bindir}/swampd ${bindir}/setsensor"', note: '核心 PID daemon (swampd) 與測試寫入工具 (setsensor)' },
          { code: 'config_datadir = "${datadir}/swampd/"', note: '靜態組態檔預設目錄（/usr/share/swampd/config.json）' },
          { code: 'EXTRA_OEMESON = "-Dtests=disabled -Dsystemd_target=\\"multi-user.target\\""', note: '在 multi-user.target 階段自動啟動風扇控制' },
        ],
      },
      cliCommands: [
        {
          cmd: 'busctl introspect xyz.openbmc_project.State.FanCtrl /xyz/openbmc_project/settings/fanctrl/zone0',
          purpose: '檢查 zone0 的目前控制模式（Manual/Auto）與 Failsafe 狀態',
          sampleOutput: 'xyz.openbmc_project.Control.Mode  interface  -\n.Manual  property  b  false\nxyz.openbmc_project.Control.ThermalMode  interface  -\n.Current  property  s  "Normal"',
        },
        {
          cmd: 'journalctl -u phosphor-pid-control -n 20',
          purpose: '觀察 swampd 載入 Zone 與 PID 迴路運算日誌',
          sampleOutput: 'swampd[410]: Zone 0: Using EntityManager configuration',
        },
      ],
    },
  },
  {
    id: 'pid-failsafe-and-manual',
    chapterId: 'ch4-thermal-log',
    order: 2,
    title: '4.2 Failsafe PWM 與手動／自動切換',
    subtitle: '當感測器失聯或需要工程調校時，swampd 如何保護硬體並交出控制權',
    analogy: {
      title: '失明時的保命全速模式，以及工程師的手動接管桿',
      summary:
        '如果溫度計突然壞掉回報不出數值，swampd 寧可把風扇拉到安全高轉速（Failsafe PWM）也不會讓晶片燒毀；而在實驗室測試時，工程師也能透過 D-Bus 或 IPMI 把 zone0 切到 Manual 模式手動鎖定轉速。',
    },
    coreIdea:
      '當必要感測器遺失或 Functional=false 時，swampd 會強制將對應 Zone 切入 Failsafe PWM；此外透過 xyz.openbmc_project.Control.Mode 的 Manual 屬性或 libmanualcmds.so，可切換手動與自動調速。',
    whyDesignedThisWay:
      '散熱控制不能有任何單點盲區。把 Failsafe 保護與 Manual override 內建在 swampd 與標準 D-Bus 介面上，既能防止感測器異常導致過熱，也能讓產線測試與 IPMI 手動調速走同一套安全檢查流程。',
    experiments: [
      {
        title: '模擬感測鏈路中斷觸發 Failsafe',
        actionHint: '在工作台關閉「FRU EEPROM 在位」模擬感測器組態遺失',
        observe: '觀察溫度讀值失效後，PWM 如何立刻跳升至 100% Failsafe 保護模式避免系統過熱。',
      },
      {
        title: '切換 Control.Mode.Manual 手動接管風扇',
        actionHint: '開啟「Control.Mode.Manual」切換鈕並調整手動 PWM 覆寫滑桿',
        observe: '確認切入 Manual=true 後 PWM 鎖定於手動目標，測試後切回 false 才會恢復自動 PID 與 Failsafe 保護。',
      },
    ],
    callout: {
      kind: 'warning',
      title: '手動測試後記得切回 Auto',
      text: '若使用 busctl 或 ipmitool（經由 libmanualcmds.so）將 zone0 的 Manual 設為 true，swampd 將停止自動調速；測試完畢務必切回 false，否則溫度升高時風扇不會自動加速。',
    },
    workbench: {
      kind: 'sensor-pid',
      defaultTempC: 55,
      warningHighC: 65,
      criticalHighC: 80,
      targetTempC: 45,
      fruPresent: false,
    },
    crossRepoGraph: {
      involvedRepoIds: ['phosphor-pid-control', 'phosphor-host-ipmid', 'dbus-sensors', 'phosphor-logging'],
      edges: [
        {
          from: 'phosphor-host-ipmid',
          to: 'phosphor-pid-control',
          protocol: 'libmanualcmds.so',
          summary: '載入 OEM IPMI provider 函式庫執行手動/自動風扇控制命令',
        },
        {
          from: 'dbus-sensors',
          to: 'phosphor-pid-control',
          protocol: 'D-Bus OperationalStatus',
          summary: '感測器離線（Functional=false）時觸發 swampd 進入 Failsafe',
        },
        {
          from: 'phosphor-pid-control',
          to: 'phosphor-logging',
          protocol: 'D-Bus Logging.Create',
          summary: '進入 Failsafe 或讀取異常時記錄散熱事件',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'phosphor-pid-control',
          recipePath: 'meta-phosphor/recipes-phosphor/fans/phosphor-pid-control_git.bb',
          artifacts: ['libmanualcmds.so', 'PACKAGECONFIG[offline-failsafe]', 'PACKAGECONFIG[handle-missing-object-paths]'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.Control.Mode',
        'xyz.openbmc_project.State.FanCtrl',
      ],
      annotatedSnippet: {
        title: 'phosphor-pid-control_git.bb（Failsafe 選項與 IPMI Provider）',
        sourcePath: 'meta-phosphor/recipes-phosphor/fans/phosphor-pid-control_git.bb',
        lines: [
          { code: 'DEPENDS += "phosphor-ipmi-host"', note: '建置期依賴 phosphor-ipmi-host 以編譯 IPMI provider' },
          { code: 'PACKAGECONFIG[offline-failsafe] = "-Doffline-failsafe-pwm=true,-Doffline-failsafe-pwm=false"', note: '控制離線狀態是否啟用 failsafe PWM' },
          { code: 'PACKAGECONFIG[handle-missing-object-paths] = "-Dhandle-missing-object-paths=true,-Dhandle-missing-object-paths=false"', note: '容許部分感測器路徑尚未就緒時仍啟動控制' },
          { code: 'HOSTIPMI_PROVIDER_LIBRARY += "libmanualcmds.so"', note: '註冊風扇手動控制的 OEM IPMI 共享函式庫' },
        ],
      },
      cliCommands: [
        {
          cmd: 'busctl set-property xyz.openbmc_project.State.FanCtrl /xyz/openbmc_project/settings/fanctrl/zone0 xyz.openbmc_project.Control.Mode Manual b true',
          purpose: '將 zone0 切換為手動控制模式（停止 PID 自動調速）',
          sampleOutput: '(成功無輸出，可再用 get-property 驗證為 true)',
        },
        {
          cmd: 'setsensor',
          purpose: '使用 phosphor-pid-control 內建工具測試寫入風扇控制值',
          sampleOutput: 'Usage: setsensor <sensor> <value>',
        },
      ],
    },
  },
  {
    id: 'phosphor-logging-sel',
    chapterId: 'ch4-thermal-log',
    order: 3,
    title: '4.3 phosphor-logging 結構化事件與 SEL',
    subtitle: '系統異常如何從 D-Bus Logging.Create 變成可查詢的事件日誌與 SEL',
    analogy: {
      title: '機場塔台的黑盒子與翻譯櫃檯',
      summary:
        '任何 daemon 遇到異常（溫度破表、開機失敗、韌體驗簽失敗），只要呼叫 phosphor-log-manager 的標準窗口（Logging.Create）遞交結構化表單，黑盒子就會存檔並附上時間與嚴重度，同時讓 Redfish 與 IPMI SEL 各自翻譯給管理員看。',
    },
    coreIdea:
      'openbmc/phosphor-logging（xyz.openbmc_project.Logging.service，執行檔 phosphor-log-manager）提供統一的 D-Bus 事件建立與持久化介面，並可搭配 rsyslog 或 IPMI SEL 轉換提供對外查詢。',
    whyDesignedThisWay:
      '如果每個 daemon 各自寫純文字 log 到 /var/log，管理軟體（Redfish / IPMI）很難精準解析事件 ID、嚴重度與受影響硬體（Callout）。透過 YAML 定義結構化事件並集中存放在 D-Bus Entry 物件，就能同時支援自動化維運與有限 Flash 容量下的上限保護（ERR_INFO_CAP）。',
    experiments: [
      {
        title: '追蹤一筆結構化錯誤日誌的流動',
        actionHint: '在協定追蹤工作台依序點擊每一個 Hop（1 -> 4）',
        observe: '觀察異常事件如何從感測器越線開始，經由 Logging.Create 寫入持久化 Entry，最後被 bmcweb 讀取呈現。',
      },
      {
        title: '比較 D-Bus Event Log 與傳統 syslog',
        actionHint: '查看最後一跳（bmcweb / phosphor-host-ipmid）的負載內容',
        observe: '理解同一筆 D-Bus Entry 如何同時對應 Redfish EventLog 與 IPMI SEL 記錄。',
      },
    ],
    callout: {
      kind: 'tip',
      title: 'Flash 容量保護上限（ERR_INFO_CAP）',
      text: '在 phosphor-logging_git.bb 中，系統會依 FLASH_SIZE 自動決定可保存的事件筆數上限（例如 <=32MB 存 10 筆、<=64MB 存 128 筆、eMMC/大容量存 256 筆），防止錯誤風暴把 BMC Flash 塞爆。',
    },
    workbench: {
      kind: 'protocol-trace',
      protocolTitle: '結構化事件日誌流（Sensor 越線 -> Logging -> Redfish / SEL）',
      requestLabel: 'Logging.Create("xyz.openbmc_project.Sensor.Threshold.Error.Critical")',
      hops: [
        {
          id: 'hop-1',
          repoId: 'dbus-sensors',
          actorLabel: 'hwmontempsensor',
          protocol: 'D-Bus Client (libphosphor_logging)',
          action: '偵測到溫度跨越 CriticalHigh，呼叫 Logging.Create',
          payload: 'Message: "Sensor Inlet_Temp crossed CriticalHigh"\nSeverity: Error\nAdditionalData: ["SENSOR_NAME=Inlet_Temp", "READING_VALUE=82.5"]',
        },
        {
          id: 'hop-2',
          repoId: 'phosphor-logging',
          actorLabel: 'phosphor-log-manager',
          protocol: 'D-Bus xyz.openbmc_project.Logging',
          action: '建立 /xyz/openbmc_project/logging/entry/1 並持久化存檔',
          payload: 'Id: 1\nTimestamp: 1733200000000\nSeverity: xyz.openbmc_project.Logging.Entry.Level.Error\nResolved: false',
        },
        {
          id: 'hop-3',
          repoId: 'phosphor-objmgr',
          actorLabel: 'ObjectMapper',
          protocol: 'D-Bus ObjectManager',
          action: '索引新增的 Logging.Entry 物件供外部介面查詢',
          payload: 'GetSubTree("/xyz/openbmc_project/logging", ["xyz.openbmc_project.Logging.Entry"])',
        },
        {
          id: 'hop-4',
          repoId: 'bmcweb',
          actorLabel: 'bmcweb (Redfish LogServices)',
          protocol: 'HTTPS GET /redfish/v1/Systems/system/LogServices/EventLog/Entries',
          action: '讀取 D-Bus Entry 屬性並轉換為標準 Redfish JSON 回傳',
          payload: '{\n  "@odata.id": "/redfish/v1/Systems/system/LogServices/EventLog/Entries/1",\n  "Severity": "Critical",\n  "Message": "Sensor Inlet_Temp crossed CriticalHigh"\n}',
        },
      ],
    },
    crossRepoGraph: {
      involvedRepoIds: ['dbus-sensors', 'phosphor-logging', 'phosphor-objmgr', 'bmcweb', 'phosphor-host-ipmid'],
      edges: [
        {
          from: 'dbus-sensors',
          to: 'phosphor-logging',
          protocol: 'D-Bus Logging.Create',
          summary: '感測器異常或越線時呼叫 Logging.Create 建立事件',
        },
        {
          from: 'phosphor-logging',
          to: 'phosphor-objmgr',
          protocol: 'D-Bus ObjectManager',
          summary: '將 Logging.Entry 物件註冊進全系統索引',
        },
        {
          from: 'phosphor-logging',
          to: 'bmcweb',
          protocol: 'D-Bus Logging.Entry',
          summary: 'Redfish LogServices 讀取並呈現事件日誌',
        },
        {
          from: 'phosphor-logging',
          to: 'phosphor-host-ipmid',
          protocol: 'D-Bus Logging.Entry / SEL',
          summary: '搭配 dynamic-storages-only 與 SEL 服務轉換為 IPMI SEL 紀錄',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'phosphor-logging',
          recipePath: 'meta-phosphor/recipes-phosphor/logging/phosphor-logging_git.bb',
          artifacts: [
            'xyz.openbmc_project.Logging.service',
            '/usr/bin/phosphor-log-manager',
            'libphosphor_logging.so.*',
            'xyz.openbmc_project.Syslog.Config.service',
          ],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.Logging.Create',
        'xyz.openbmc_project.Logging.Entry',
        'xyz.openbmc_project.Syslog.Config',
      ],
      annotatedSnippet: {
        title: 'phosphor-logging_git.bb（日誌上限計算與 D-Bus 服務註冊）',
        sourcePath: 'meta-phosphor/recipes-phosphor/logging/phosphor-logging_git.bb',
        lines: [
          { code: 'ERR_INFO_CAP:df-phosphor-mmc ?= "256"', note: 'eMMC 雙映像平台預設保留最多 256 筆詳細錯誤紀錄' },
          { code: '${bindir}/phosphor-log-manager \\', note: '主要事件日誌管理 daemon 執行檔' },
          { code: 'DBUS_SERVICE:${PN}-base += "xyz.openbmc_project.Logging.service"', note: '提供 Logging.Create 與 Entry 物件的 D-Bus 服務' },
          { code: 'DBUS_SERVICE:phosphor-rsyslog-config += "xyz.openbmc_project.Syslog.Config.service"', note: '提供遠端 rsyslog 轉送設定的 D-Bus 服務' },
        ],
      },
      cliCommands: [
        {
          cmd: 'busctl tree xyz.openbmc_project.Logging',
          purpose: '列出目前系統中所有已記錄的 Logging Entry 物件',
          sampleOutput: '└─ /xyz/openbmc_project/logging\n  └─ /xyz/openbmc_project/logging/entry/1',
        },
        {
          cmd: 'journalctl -u xyz.openbmc_project.Logging.service -n 20',
          purpose: '檢查 phosphor-log-manager 運行與寫入事件紀錄的狀態',
          sampleOutput: 'phosphor-log-manager[290]: Created log entry /xyz/openbmc_project/logging/entry/1',
        },
      ],
    },
  },
];
