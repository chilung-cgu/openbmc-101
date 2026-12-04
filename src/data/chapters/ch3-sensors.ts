import type { LessonSpec } from '../../types/curriculum';

export const CH3_LESSONS: LessonSpec[] = [
  {
    id: 'fru-device-eeprom',
    chapterId: 'ch3-sensors',
    order: 1,
    title: '3.1 FruDevice 掃描 I2C EEPROM',
    subtitle: 'entity-manager 如何透過 fru-device 讀取板卡身分並放上 D-Bus',
    analogy: {
      title: '插上硬體就自動報到讀出身分證',
      summary:
        '每張主機板或背板上都焊有一顆 I2C EEPROM（FRU），裡面記錄廠商與型號。FruDevice 就像櫃檯報到機，BMC 一開機就掃描 I2C 匯流排，把讀到的身分證資料轉成 D-Bus 物件，供後續服務辨識這台機器裝了什麼硬體。',
    },
    coreIdea:
      'openbmc/entity-manager 套件中的 fru-device（xyz.openbmc_project.FruDevice.service）會掃描允許的 I2C 匯流排上的 EEPROM，將 IPMI FRU 格式解析為 D-Bus 屬性。',
    whyDesignedThisWay:
      '同一份 BMC 韌體往往需要支援多種板卡排列組合。與其把板卡型號寫死在程式裡，不如由 FruDevice 在開機時動態掃描硬體 EEPROM（並搭配 blacklist.json 避開不該掃的匯流排），讓上層能依實際硬體自動組態。',
    experiments: [
      {
        title: '切換 FRU EEPROM 在位狀態',
        actionHint: '在工作台切換「FRU EEPROM 在位：Present / Removed」開關',
        observe: '觀察 EntityManager 與 dbus-sensors 之間的組態鏈路如何隨 FRU 存在與否而啟用或停用。',
      },
      {
        title: '模擬溫度上升檢視感測器啟動後的反應',
        actionHint: '保持 FRU 在位並拉高溫度滑桿',
        observe: '確認 FRU 身分確認後，hwmon 感測器數值才會被對應的感測器服務採集並送入風扇控制。',
      },
    ],
    callout: {
      kind: 'tip',
      title: '避開危險的 I2C Bus',
      text: '某些 I2C 匯流排上的裝置不支援任意讀取 probe（可能造成鎖死）。entity-manager_git.bb 會安裝 blocklist.json 到 /usr/share/entity-manager/blacklist.json，用來排除不應掃描的 bus。',
    },
    workbench: {
      kind: 'sensor-pid',
      defaultTempC: 36,
      warningHighC: 65,
      criticalHighC: 80,
      targetTempC: 45,
      fruPresent: true,
    },
    crossRepoGraph: {
      involvedRepoIds: ['linux', 'entity-manager', 'sdbusplus', 'phosphor-objmgr'],
      edges: [
        {
          from: 'linux',
          to: 'entity-manager',
          protocol: 'I2C / sysfs',
          summary: '提供 /dev/i2c-* 與 EEPROM 節點給 fru-device 掃描讀取',
        },
        {
          from: 'entity-manager',
          to: 'sdbusplus',
          protocol: 'sd-bus',
          summary: '透過 sdbusplus 將解析後的 FRU 欄位發布至 xyz.openbmc_project.FruDevice',
        },
        {
          from: 'entity-manager',
          to: 'phosphor-objmgr',
          protocol: 'D-Bus ObjectManager',
          summary: '讓 ObjectMapper 索引新出現的 FRU 物件路徑',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'entity-manager',
          recipePath: 'meta-phosphor/recipes-phosphor/configuration/entity-manager_git.bb',
          artifacts: ['xyz.openbmc_project.FruDevice.service', '/usr/bin/fru-device', '/usr/share/entity-manager/blacklist.json'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.FruDevice',
        'xyz.openbmc_project.Inventory.Decorator.Asset',
      ],
      annotatedSnippet: {
        title: 'entity-manager_git.bb（FRU 掃描套件與 blacklist 安裝）',
        sourcePath: 'meta-phosphor/recipes-phosphor/configuration/entity-manager_git.bb',
        lines: [
          { code: 'PACKAGECONFIG ??= "ipmi-fru gpio-presence"', note: '預設啟用 IPMI FRU 掃描與 GPIO 在位偵測' },
          { code: 'PACKAGECONFIG[ipmi-fru] = "-Dfru-device=true, -Dfru-device=false, i2c-tools"', note: '啟用 fru-device 並依賴 i2c-tools' },
          { code: 'SYSTEMD_SERVICE:fru-device = "xyz.openbmc_project.FruDevice.service"', note: '註冊獨立的 FruDevice systemd 服務' },
          { code: 'install -D ${UNPACKDIR}/blocklist.json ${D}${datadir}/${BPN}/blacklist.json', note: '安裝 I2C 掃描黑名單避免誤觸敏感裝置' },
        ],
      },
      cliCommands: [
        {
          cmd: 'busctl tree xyz.openbmc_project.FruDevice',
          purpose: '查看 FruDevice 掃描到的所有 I2C FRU 物件路徑',
          sampleOutput: '└─ /xyz/openbmc_project/FruDevice\n  └─ /xyz/openbmc_project/FruDevice/Mainboard_0',
        },
        {
          cmd: 'journalctl -u xyz.openbmc_project.FruDevice -n 20',
          purpose: '檢查 FruDevice 掃描 I2C 匯流排與解析 EEPROM 的紀錄',
          sampleOutput: 'fru-device[312]: Fru scanned on bus 2 address 0x50',
        },
      ],
    },
  },
  {
    id: 'entity-manager-json-probe',
    chapterId: 'ch3-sensors',
    order: 2,
    title: '3.2 EntityManager JSON Probe 與動態組態',
    subtitle: '如何用 JSON Probe 規則把硬體存在轉譯成 D-Bus Configuration 物件',
    analogy: {
      title: '條件符合就展開藍圖的組態總管',
      summary:
        'EntityManager 手上有一疊 JSON 硬體藍圖，每份藍圖都寫著「如果 FruDevice 讀到某個型號（Probe），就展開這張板卡上的所有感測器與風扇清單」。一旦條件成立，藍圖裡的設定就會被發布到 D-Bus 上。',
    },
    coreIdea:
      'xyz.openbmc_project.EntityManager.service 會持續比對 JSON 組態中的 Probe 條件與 D-Bus 上的 FRU／GPIO 狀態，符合時便在 /xyz/openbmc_project/inventory/system/ 下發布 Configuration 物件。',
    whyDesignedThisWay:
      '熱插拔或選配模組（如擴充卡、電源供應器）可能隨時插入或拔除。由 EntityManager 統一管理 JSON Probe 並透過 D-Bus 廣播組態，下游的 dbus-sensors 與 phosphor-pid-control 就不必各自解析檔案，只要訂閱 D-Bus 變化即可。',
    experiments: [
      {
        title: '觀察 EntityManager 發布的組態路徑',
        actionHint: '在工作台切換「FRU BOARD_PRODUCT_NAME」與「GPIO Presence」條件',
        observe: '確認只有兩個 Probe 條件同時成立時，/xyz/openbmc_project/inventory/system/board/Baseboard 才會展開並驅動 dbus-sensors。',
      },
      {
        title: '比較靜態寫死與 Probe 動態比對的差異',
        actionHint: '將 BOARD_PRODUCT_NAME 切為 Unknown_Board 並觀察右側 D-Bus 物件樹',
        observe: '了解為何同一份 JSON 藍圖只在 Probe 條件命中時才把 Exposes 裡的感測器與風扇組態發布到 D-Bus。',
      },
    ],
    callout: {
      kind: 'tip',
      title: '建置期 JSON Schema 驗證',
      text: 'entity-manager_git.bb 提供 PACKAGECONFIG[validate-json]，可在編譯階段利用 jsonschema 檢查所有 JSON 組態格式是否合法，避免把語法錯誤帶到實機。',
    },
    workbench: {
      kind: 'dbus-explorer',
      mode: 'entity-probe',
      focusPath: '/xyz/openbmc_project/inventory/system',
      focusInterface: 'xyz.openbmc_project.Configuration.*',
    },
    crossRepoGraph: {
      involvedRepoIds: ['entity-manager', 'phosphor-dbus-interfaces', 'phosphor-objmgr', 'dbus-sensors', 'phosphor-pid-control'],
      edges: [
        {
          from: 'entity-manager',
          to: 'phosphor-dbus-interfaces',
          protocol: 'YAML / C++',
          summary: '使用標準 Inventory 介面描述系統板卡與模組',
        },
        {
          from: 'entity-manager',
          to: 'phosphor-objmgr',
          protocol: 'D-Bus InterfacesAdded',
          summary: '新組態物件建立後由 ObjectMapper 建立索引',
        },
        {
          from: 'entity-manager',
          to: 'dbus-sensors',
          protocol: 'D-Bus Configuration.*',
          summary: '通知對應感測器服務依據組態建立感測器實例',
        },
        {
          from: 'entity-manager',
          to: 'phosphor-pid-control',
          protocol: 'D-Bus Configuration.*',
          summary: '提供風扇與溫度 PID Zone 的組態參數',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'entity-manager',
          recipePath: 'meta-phosphor/recipes-phosphor/configuration/entity-manager_git.bb',
          artifacts: ['xyz.openbmc_project.EntityManager.service', 'xyz.openbmc_project.gpiopresence.service'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.EntityManager',
        'xyz.openbmc_project.Configuration.*',
        'xyz.openbmc_project.Inventory.Item.*',
      ],
      annotatedSnippet: {
        title: 'entity-manager_git.bb（EntityManager 服務與 JSON 驗證選項）',
        sourcePath: 'meta-phosphor/recipes-phosphor/configuration/entity-manager_git.bb',
        lines: [
          { code: 'SYSTEMD_SERVICE:${PN} = "xyz.openbmc_project.EntityManager.service"', note: '主要的 EntityManager systemd 服務' },
          { code: 'SYSTEMD_SERVICE:gpio-presence = "xyz.openbmc_project.gpiopresence.service"', note: '透過 GPIO 偵測裝置在位狀態以觸發 Probe' },
          { code: 'PACKAGECONFIG[validate-json] = "-Dvalidate-json=true, -Dvalidate-json=false, ..."', note: '建置期啟用 JSON Schema 格式檢查' },
        ],
      },
      cliCommands: [
        {
          cmd: 'busctl tree xyz.openbmc_project.EntityManager',
          purpose: '列出 EntityManager 目前已 Probe 成功並發布的所有硬體與組態物件',
          sampleOutput: '└─ /xyz/openbmc_project/inventory/system\n  └─ /xyz/openbmc_project/inventory/system/board/Mainboard',
        },
        {
          cmd: 'busctl call xyz.openbmc_project.EntityManager /xyz/openbmc_project/EntityManager xyz.openbmc_project.EntityManager ReScan',
          purpose: '手動觸發 EntityManager 重新掃描並比對 Probe 規則',
          sampleOutput: '(無回傳值，完成後會更新 D-Bus 上的 Configuration 物件)',
        },
      ],
    },
  },
  {
    id: 'dbus-sensors-architecture',
    chapterId: 'ch3-sensors',
    order: 3,
    title: '3.3 dbus-sensors 訂閱機制與多合一服務',
    subtitle: '為何 dbus-sensors 拆成 adcsensor、fansensor、psusensor 等獨立 daemon',
    analogy: {
      title: '各司其職的專業採樣員',
      summary:
        'dbus-sensors 不是一隻龐大的單體程式，而是依硬體介面拆成一群獨立小服務：讀風扇的找 fansensor、讀電源的找 psusensor、讀溫度的找 hwmontempsensor。每個服務都盯著 EntityManager，一看到自己的組態出現就開始讀取 sysfs 並回報到 D-Bus。',
    },
    coreIdea:
      'openbmc/dbus-sensors 依介面類型拆分多個獨立的 systemd service，各自訂閱 EntityManager 發布的 D-Bus Configuration 物件，再從 Linux sysfs/hwmon、I2C、PECI 或 MCTP 採集數據。',
    whyDesignedThisWay:
      '把不同傳輸介面的感測器拆成獨立服務，能透過 PACKAGECONFIG 精準裁切映像大小，也能隔離故障：即使某個慢速匯流排（如 I2C PSU）逾時阻塞，也不會拖垮高頻率輪詢的 ADC 或風扇轉速讀取。',
    experiments: [
      {
        title: '切換感測鏈路前段（FRU 在位）',
        actionHint: '先關閉「FRU EEPROM 在位」，再重新開啟',
        observe: '觀察 dbus-sensors 如何在沒有 EntityManager 組態時保持靜默，直到組態發布才開始輪詢 hwmon。',
      },
      {
        title: '調整溫度觀察數據流動',
        actionHint: '拉動系統溫度滑桿從 35°C 到 60°C',
        observe: '觀察數值如何從 /sys/class/hwmon/temp1_input 經過 dbus-sensors 轉成 D-Bus Sensor.Value 並傳給 swampd。',
      },
    ],
    callout: {
      kind: 'tip',
      title: '啟用 MCTP Reactor',
      text: '在 dbus-sensors_git.bb 中，只有當 DISTRO_FEATURES 包含 mctp（產生 :df-mctp 覆寫）時，才會自動把 mctpreactor 加入 PACKAGECONFIG，負責管理 MCTP 端點的動態發現。',
    },
    workbench: {
      kind: 'sensor-pid',
      defaultTempC: 40,
      warningHighC: 65,
      criticalHighC: 80,
      targetTempC: 45,
      fruPresent: true,
    },
    crossRepoGraph: {
      involvedRepoIds: ['linux', 'entity-manager', 'dbus-sensors', 'phosphor-objmgr', 'phosphor-pid-control'],
      edges: [
        {
          from: 'entity-manager',
          to: 'dbus-sensors',
          protocol: 'D-Bus InterfacesAdded',
          summary: '發布 Configuration.* 組態物件，觸發對應感測器服務建立實例',
        },
        {
          from: 'linux',
          to: 'dbus-sensors',
          protocol: 'sysfs / hwmon / PECI / AF_MCTP',
          summary: '提供底層硬體感測節點供各 daemon 週期性讀取',
        },
        {
          from: 'dbus-sensors',
          to: 'phosphor-objmgr',
          protocol: 'D-Bus ObjectManager',
          summary: '將 /xyz/openbmc_project/sensors/* 註冊至 ObjectMapper',
        },
        {
          from: 'dbus-sensors',
          to: 'phosphor-pid-control',
          protocol: 'D-Bus Sensor.Value',
          summary: '提供即時溫度與風扇轉速讀值給 PID 迴路運算',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'dbus-sensors',
          recipePath: 'meta-phosphor/recipes-phosphor/sensors/dbus-sensors_git.bb',
          artifacts: [
            'xyz.openbmc_project.adcsensor.service',
            'xyz.openbmc_project.fansensor.service',
            'xyz.openbmc_project.hwmontempsensor.service',
            'xyz.openbmc_project.psusensor.service',
            'xyz.openbmc_project.mctpreactor.service',
          ],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.Sensor.Value',
        'xyz.openbmc_project.Sensor.Threshold.Warning',
        'xyz.openbmc_project.Sensor.Threshold.Critical',
      ],
      annotatedSnippet: {
        title: 'dbus-sensors_git.bb（預設感測器服務與 df-mctp 條件啟用）',
        sourcePath: 'meta-phosphor/recipes-phosphor/sensors/dbus-sensors_git.bb',
        lines: [
          { code: 'PACKAGECONFIG ??= " \\', note: '預設啟用的基礎感測器服務清單' },
          { code: '    adcsensor exitairtempsensor external fansensor \\', note: 'ADC、風扇與外部感測器' },
          { code: '    hwmontempsensor intelcpusensor intrusionsensor ipmbsensor mcutempsensor psusensor \\', note: 'hwmon 溫度、CPU PECI、PSU 等' },
          { code: 'PACKAGECONFIG:append:df-mctp = " mctpreactor "', note: '當啟用 MCTP 時自動編譯 mctpreactor 服務' },
        ],
      },
      cliCommands: [
        {
          cmd: 'systemctl list-units "xyz.openbmc_project.*sensor*.service"',
          purpose: '列出目前系統中正在運行的所有 dbus-sensors 服務',
          sampleOutput: 'xyz.openbmc_project.adcsensor.service    loaded active running\nxyz.openbmc_project.fansensor.service    loaded active running\nxyz.openbmc_project.psusensor.service    loaded active running',
        },
        {
          cmd: 'busctl tree xyz.openbmc_project.HwmonTempSensor',
          purpose: '查看 HwmonTempSensor 發布在 D-Bus 上的溫度感測器物件',
          sampleOutput: '└─ /xyz/openbmc_project/sensors/temperature/Inlet_Temp',
        },
      ],
    },
  },
  {
    id: 'sensor-thresholds-and-status',
    chapterId: 'ch3-sensors',
    order: 4,
    title: '3.4 Sensor.Value 與 Threshold 警報狀態',
    subtitle: 'D-Bus 上的數值單位、Warning/Critical 門檻與健康狀態旗標',
    analogy: {
      title: '儀表板上的紅黃警戒區',
      summary:
        '感測器不只回報「現在幾度（Sensor.Value）」，還自帶黃線（Warning）與紅線（Critical）刻度，以及「感測器本身是否正常運作（OperationalStatus）」。一旦越線就會發出 D-Bus 訊號，讓日誌與外部介面立刻得知異常。',
    },
    coreIdea:
      '每個在 /xyz/openbmc_project/sensors/<type>/<name> 的物件都會實作 Sensor.Value（帶 Unit 與 Value）、Threshold.Warning / Critical 介面，以及 Availability / OperationalStatus 狀態。',
    whyDesignedThisWay:
      '把門檻值（Threshold）與告警狀態（WarningAlarmHigh / CriticalAlarmHigh）直接做在 Sensor D-Bus 物件上，讓 bmcweb（Redfish）與 phosphor-logging（SEL）能用一致的標準訂閱異常，不需要每個 client 自己重複計算越線邏輯。',
    experiments: [
      {
        title: '跨越 Warning 門檻（65°C）',
        actionHint: '將溫度滑桿調高至 68°C（介於 Warning 65°C 與 Critical 80°C 之間）',
        observe: '觀察狀態燈從 Normal 轉為 Warning，同時觸發 WarningAlarmHigh 狀態。',
      },
      {
        title: '跨越 Critical 門檻（80°C）',
        actionHint: '繼續將溫度拉高至 84°C 以上',
        observe: '觀察狀態進入 Critical 紅色警戒，且 PWM 轉速直接推向保護水位。',
      },
    ],
    callout: {
      kind: 'warning',
      title: '區分「讀不到」與「數值超標」',
      text: '若硬體斷線或讀寫逾時，dbus-sensors 會將 OperationalStatus.Functional 設為 false 或 Available 設為 false，而不是回報 0°C，避免風扇誤判系統很涼而停轉。',
    },
    workbench: {
      kind: 'sensor-pid',
      defaultTempC: 66,
      warningHighC: 65,
      criticalHighC: 80,
      targetTempC: 45,
      fruPresent: true,
    },
    crossRepoGraph: {
      involvedRepoIds: ['dbus-sensors', 'bmcweb', 'phosphor-logging', 'phosphor-host-ipmid'],
      edges: [
        {
          from: 'dbus-sensors',
          to: 'bmcweb',
          protocol: 'D-Bus Sensor.Value / Threshold',
          summary: 'Redfish Thermal/Sensors 讀取即時讀值與 Warning/Critical 狀態',
        },
        {
          from: 'dbus-sensors',
          to: 'phosphor-logging',
          protocol: 'D-Bus PropertiesChanged / Logging',
          summary: '門檻越線或讀取失敗時觸發事件紀錄',
        },
        {
          from: 'dbus-sensors',
          to: 'phosphor-host-ipmid',
          protocol: 'D-Bus Sensor.Value',
          summary: '透過 dynamic-sensors 將 D-Bus 感測器數值與門檻轉換為 IPMI SDR/SEL',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'dbus-sensors',
          recipePath: 'meta-phosphor/recipes-phosphor/sensors/dbus-sensors_git.bb',
          artifacts: ['xyz.openbmc_project.hwmontempsensor.service', 'xyz.openbmc_project.psusensor.service'],
        },
        {
          repoId: 'phosphor-dbus-interfaces',
          recipePath: 'meta-phosphor/recipes-phosphor/dbus/phosphor-dbus-interfaces_git.bb',
          artifacts: ['xyz/openbmc_project/Sensor/Value.interface.yaml'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.Sensor.Value',
        'xyz.openbmc_project.Sensor.Threshold.Warning',
        'xyz.openbmc_project.Sensor.Threshold.Critical',
        'xyz.openbmc_project.State.Decorator.OperationalStatus',
      ],
      annotatedSnippet: {
        title: 'dbus-sensors_git.bb（Sensor 服務依賴與編譯選項）',
        sourcePath: 'meta-phosphor/recipes-phosphor/sensors/dbus-sensors_git.bb',
        lines: [
          { code: 'DEPENDS = "boost i2c-tools libgpiod liburing nlohmann-json phosphor-logging sdbusplus"', note: '核心非同步事件依賴 boost/liburing 與 phosphor-logging' },
          { code: 'PACKAGECONFIG[hwmontempsensor] = "-Dhwmon-temp=enabled, -Dhwmon-temp=disabled"', note: '控制是否編譯 hwmon 溫度感測服務' },
          { code: 'SYSTEMD_SERVICE:${PN} += "${@bb.utils.contains(\'PACKAGECONFIG\', \'hwmontempsensor\', \'xyz.openbmc_project.hwmontempsensor.service\', \'\', d)}"', note: '條件註冊對應的 systemd service unit' },
        ],
      },
      cliCommands: [
        {
          cmd: 'busctl introspect xyz.openbmc_project.HwmonTempSensor /xyz/openbmc_project/sensors/temperature/Inlet_Temp',
          purpose: '檢視單一感測器的 Value、Unit、Warning/Critical 門檻與 Functional 屬性',
          sampleOutput: 'xyz.openbmc_project.Sensor.Value  interface  -\n.Value  property  d  42.5\nxyz.openbmc_project.Sensor.Threshold.Warning  interface  -\n.WarningHigh  property  d  65',
        },
      ],
    },
  },
];
