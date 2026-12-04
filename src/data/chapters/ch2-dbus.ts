import type { LessonSpec } from '../../types/curriculum';

export const CH2_LESSONS: LessonSpec[] = [
  {
    id: 'why-dbus-microservices',
    chapterId: 'ch2-dbus',
    order: 1,
    title: '2.1 為什麼 OpenBMC 拆成數十個 D-Bus Daemon？',
    subtitle: '單體式韌體 vs 透過 systemd ＋ D-Bus 隔離的微服務架構',
    analogy: {
      title: '水密隔艙：一間進水不淹整艘船',
      summary:
        '把網頁伺服器、感測器讀取、風扇調速放進各自獨立的行程，透過 D-Bus 總線溝通；就算 bmcweb 網頁服務當掉重啟，旁邊控管散熱的 swampd 與風扇葉片依然穩定運轉。',
    },
    coreIdea:
      'OpenBMC 把網頁、感測、風扇、電源、日誌拆成獨立行程，全部透過系統 D-Bus 對話，避免單一模組當掉拖垮整顆 BMC。',
    whyDesignedThisWay:
      '傳統單體韌體裡，一個 I2C 讀取卡死或記憶體越界可能直接讓整顆 BMC 當機或失去散熱控制。透過 systemd 管理獨立 daemon 並以 D-Bus 傳遞狀態，即使 bmcweb 重啟，swampd 風扇控制與 state-manager 依然能正常運作。',
    experiments: [
      {
        title: '模擬單一 Daemon 崩潰隔離',
        actionHint: '在工作台點擊「模擬 bmcweb 崩潰重啟」',
        observe: '觀察左側 bmcweb 變成紅色重啟中的同時，右側綠色風扇葉片仍持續旋轉、swampd 未受任何影響。',
      },
      {
        title: '觀察獨立服務間的邊界',
        actionHint: '點選「追蹤跨 Daemon 讀取」',
        observe: '看每個 daemon 如何只經由 System D-Bus 交流，完全不碰對方的記憶體位址。',
      },
    ],
    callout: {
      kind: 'tip',
      title: '追 Bug 心法',
      text: '在 OpenBMC 上除錯時，你可以用 systemctl status 與 busctl 直接切開問題：先看「服務有沒有活著」，再看「D-Bus 上有沒有值」。',
    },
    workbench: {
      kind: 'dbus-explorer',
      mode: 'microservices',
      focusPath: '/xyz/openbmc_project/sensors/temperature/inlet_temp',
      focusInterface: 'xyz.openbmc_project.Sensor.Value',
    },
    crossRepoGraph: {
      involvedRepoIds: ['sdbusplus', 'phosphor-objmgr', 'dbus-sensors', 'phosphor-pid-control', 'bmcweb'],
      edges: [
        {
          from: 'dbus-sensors',
          to: 'phosphor-objmgr',
          protocol: 'D-Bus Signal',
          summary: '啟動後向系統匯流排註冊服務與物件路徑',
        },
        {
          from: 'bmcweb',
          to: 'phosphor-objmgr',
          protocol: 'D-Bus Method',
          summary: '透過 ObjectMapper 尋找目前存活的感測器服務',
        },
        {
          from: 'bmcweb',
          to: 'dbus-sensors',
          protocol: 'D-Bus Properties',
          summary: '跨行程讀取 Sensor.Value 與狀態屬性',
        },
        {
          from: 'dbus-sensors',
          to: 'phosphor-pid-control',
          protocol: 'D-Bus Properties',
          summary: '獨立行程間以 D-Bus 傳遞溫度與風扇轉速',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'openbmc',
          recipePath: 'meta-phosphor/classes/obmc-phosphor-dbus-service.bbclass',
          artifacts: ['D-Bus policy conf', 'systemd service binding'],
        },
      ],
      dbusInterfaces: ['org.freedesktop.DBus.Properties', 'org.freedesktop.DBus.ObjectManager'],
      annotatedSnippet: {
        title: 'obmc-phosphor-dbus-service.bbclass（自動生成 D-Bus 權限與 systemd 繫結）',
        sourcePath: 'meta-phosphor/classes/obmc-phosphor-dbus-service.bbclass',
        lines: [
          { code: '# DBUS_SERVICE:${PN} += "org.openbmc.Foo.service"', note: '宣告此套件在系統 D-Bus 上註冊的服務名稱' },
          { code: 'inherit obmc-phosphor-systemd', note: '把服務同時掛載進 systemd 單元生命週期管理' },
          { code: 'RDEPENDS:${PN}:append:class-target = " dbus-perms"', note: '自動產生或安裝 /etc/dbus-1/system.d/*.conf 權限政策檔' },
        ],
      },
      cliCommands: [
        {
          cmd: 'systemctl list-units "xyz.openbmc_project.*"',
          purpose: '列出目前 BMC 上所有遵循 OpenBMC D-Bus 命名規則的 systemd 服務',
          sampleOutput: 'xyz.openbmc_project.EntityManager.service  loaded active running\nxyz.openbmc_project.ObjectMapper.service   loaded active running',
        },
        {
          cmd: 'busctl list | grep openbmc_project',
          purpose: '查看已經成功連上系統 D-Bus 匯流排的服務名稱',
          sampleOutput: 'xyz.openbmc_project.ObjectMapper  312  mapperx  root  :1.12',
        },
      ],
    },
  },
  {
    id: 'phosphor-dbus-interfaces',
    chapterId: 'ch2-dbus',
    order: 2,
    title: '2.2 YAML 介面契約：phosphor-dbus-interfaces',
    subtitle: '全系統共用的 xyz.openbmc_project.* 規格書與自動產碼流程',
    analogy: {
      title: '同一份工程藍圖印出公頭與母座',
      summary:
        '把 D-Bus 介面寫成唯一的 YAML 藍圖，建置時由 sdbus++ 同時產出 Server 端與 Client 端 C++ 類別；任何一方欄位名稱或型別不合，編譯階段就會立刻報錯攔下。',
    },
    coreIdea:
      'phosphor-dbus-interfaces 用 YAML 集中定義每個物件該有哪些屬性、方法與錯誤碼，讓不同 repo 依同一份契約編譯對接。',
    whyDesignedThisWay:
      '如果每個 daemon 各自手寫字串去拼 D-Bus 介面名稱與型別，只要改了一個欄位型別（例如 double 改 int64），編譯期完全不會報錯，直到實機跑起來才炸開。把介面集中寫成 YAML 並在建置期轉成 C++ header，就能把型別檢查提前到編譯期。',
    experiments: [
      {
        title: '檢視 YAML 如何變成 C++ 契約',
        actionHint: '在工作台切換「Sensor.Value」與「State.Host」介面範本',
        observe: '對照上方對接示意圖與下方 YAML 屬性如何同步轉譯為 C++ server struct。',
      },
      {
        title: '觀察跨 Daemon 的編譯相依',
        actionHint: '點選「模擬新增 YAML 屬性」',
        observe: '看 YAML 擴充欄位後如何即時出現在 C++ 產出並通知所有下游依賴 daemon 重編。',
      },
    ],
    callout: {
      kind: 'tip',
      title: 'Redfish 也能共用同一份定義',
      text: '在 phosphor-dbus-interfaces_git.bb 中，除了 C++ header 與說明文件（/usr/share/phosphor-dbus-interfaces），還會打包一份 Redfish registry 供對外事件對映使用。',
    },
    workbench: {
      kind: 'dbus-explorer',
      mode: 'yaml-interfaces',
      focusPath: '/xyz/openbmc_project/state/host0',
      focusInterface: 'xyz.openbmc_project.State.Host',
    },
    crossRepoGraph: {
      involvedRepoIds: [
        'phosphor-dbus-interfaces',
        'sdbusplus',
        'dbus-sensors',
        'phosphor-state-manager',
        'phosphor-logging',
      ],
      edges: [
        {
          from: 'sdbusplus',
          to: 'phosphor-dbus-interfaces',
          protocol: 'sdbus++ codegen',
          summary: '建置期將 YAML 轉換為 C++ server/client bindings',
        },
        {
          from: 'phosphor-dbus-interfaces',
          to: 'dbus-sensors',
          protocol: 'C++ Headers',
          summary: '提供 Sensor.Value 與 Threshold 介面類別',
        },
        {
          from: 'phosphor-dbus-interfaces',
          to: 'phosphor-state-manager',
          protocol: 'C++ Headers',
          summary: '提供 State.Host / State.Chassis / State.BMC 介面定義',
        },
        {
          from: 'phosphor-dbus-interfaces',
          to: 'phosphor-logging',
          protocol: 'YAML Errors & Events',
          summary: '定義結構化錯誤事件型別與中繼資料',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'phosphor-dbus-interfaces',
          recipePath: 'meta-phosphor/recipes-phosphor/dbus/phosphor-dbus-interfaces_git.bb',
          artifacts: ['/usr/share/phosphor-dbus-yaml', 'libphosphor_dbus.so', 'redfish-registry'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.Sensor.Value',
        'xyz.openbmc_project.State.Host',
        'xyz.openbmc_project.Logging.Entry',
      ],
      annotatedSnippet: {
        title: 'phosphor-dbus-interfaces_git.bb（YAML 自動轉 Meson 選項）',
        sourcePath: 'meta-phosphor/recipes-phosphor/dbus/phosphor-dbus-interfaces_git.bb',
        lines: [
          { code: 'DEPENDS += "${PYTHON_PN}-sdbus++-native sdbusplus systemd"', note: '建置期依靠 sdbus++ 把 YAML 轉成 C++ 程式碼' },
          { code: '# ex. xyz/openbmc_project -> -Ddata_xyz_openbmc_project=true', note: '依平台設定決定要編入哪些命名空間的 YAML 契約' },
          { code: 'FILES:${PN}-redfish-registry += "${datadir}/redfish-registry/${BPN}"', note: '同步產生給 bmcweb 使用的 Redfish registry' },
        ],
      },
      cliCommands: [
        {
          cmd: 'busctl introspect xyz.openbmc_project.State.Host0 /xyz/openbmc_project/state/host0',
          purpose: '直接檢視某個物件上實際掛載的 D-Bus interface、property 與 method',
          sampleOutput: 'xyz.openbmc_project.State.Host  interface  -\n.CurrentHostState  property  s  "xyz.openbmc_project.State.Host.HostState.Off"  emits-change\n.RequestedHostTransition  property  s  "xyz.openbmc_project.State.Host.Transition.Off"  emits-change writable',
        },
      ],
    },
  },
  {
    id: 'sdbusplus-cpp-bindings',
    chapterId: 'ch2-dbus',
    order: 3,
    title: '2.3 sdbusplus 與非同步 C++ D-Bus 橋樑',
    subtitle: 'openbmc/sdbusplus 如何封裝底層 sd-bus 並避免阻塞事件迴圈',
    analogy: {
      title: '餐廳取餐震動器 vs 站在櫃檯乾等',
      summary:
        '單執行緒的 boost::asio 事件迴圈就像只有一位收銀員：使用 async_method_call 等於發給客人震動器後馬上服務下一位；使用 Signal 則是廚房好了直接按鈴通知，完全不用一直伸頭問好了沒。',
    },
    coreIdea:
      'sdbusplus 把底層 C 語言的 systemd sd-bus 包裝成 RAII 安全的現代 C++ API，讓 daemon 能以非同步方式收發 D-Bus 呼叫。',
    whyDesignedThisWay:
      'OpenBMC 的多數 daemon（包含 bmcweb 與 dbus-sensors）都是單執行緒事件迴圈（boost::asio / sdeventplus）。若用同步方式跨行程等 D-Bus 回覆，一顆感測器卡住就會凍結整個服務；sdbusplus 提供 async / match 機制與 sdbus++ 產碼器，同時解決記憶體安全與非同步效能。',
    experiments: [
      {
        title: '切換非同步呼叫 vs 訊號訂閱',
        actionHint: '在工作台輪流點擊「發送非同步 async_method_call」與「監聽 PropertiesChanged Signal」',
        observe: '觀察事件迴圈示意圖與終端機如何以非阻塞 callback 與事件推播完成跨行程溝通。',
      },
    ],
    callout: {
      kind: 'warning',
      title: '寫 OpenBMC C++ 的常見地雷',
      text: '不要用輪詢（polling）狂問 D-Bus 屬性；標準做法是用 sdbusplus::bus::match::match 訂閱 PropertiesChanged 或 InterfacesAdded 訊號，有變化才反應。',
    },
    workbench: {
      kind: 'dbus-explorer',
      mode: 'sdbusplus-codegen',
      focusPath: '/xyz/openbmc_project/sensors/temperature/inlet_temp',
      focusInterface: 'org.freedesktop.DBus.Properties',
    },
    crossRepoGraph: {
      involvedRepoIds: ['sdbusplus', 'phosphor-dbus-interfaces', 'bmcweb', 'dbus-sensors', 'phosphor-state-manager'],
      edges: [
        {
          from: 'sdbusplus',
          to: 'phosphor-dbus-interfaces',
          protocol: 'sdbus++ tool',
          summary: '將 YAML 產生為可供各專案 inherit 的 C++ proxy / server 類別',
        },
        {
          from: 'sdbusplus',
          to: 'bmcweb',
          protocol: 'asio::connection',
          summary: '讓 bmcweb 在 boost::asio event loop 中非同步發送 D-Bus 請求',
        },
        {
          from: 'sdbusplus',
          to: 'dbus-sensors',
          protocol: 'asio::object_server',
          summary: '動態註冊與移除 Sensor.Value 物件並推播 PropertiesChanged',
        },
        {
          from: 'sdbusplus',
          to: 'phosphor-state-manager',
          protocol: 'sdbusplus::server',
          summary: '暴露 State.* interface 並發射狀態切換訊號',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'sdbusplus',
          recipePath: 'meta-phosphor/recipes-extended/sdbusplus/sdbusplus_git.bb',
          artifacts: ['libsdbusplus.so', 'sdbusplus/asio/connection.hpp'],
        },
        {
          repoId: 'sdbusplus',
          recipePath: 'meta-phosphor/recipes-extended/sdbusplus/python3-sdbus++_git.bb',
          artifacts: ['sdbus++ CLI codegen'],
        },
      ],
      dbusInterfaces: ['org.freedesktop.DBus.Properties.PropertiesChanged', 'org.freedesktop.DBus.ObjectManager.InterfacesAdded'],
      annotatedSnippet: {
        title: 'sdbusplus_git.bb（以 systemd sd-bus、boost 與 stdexec 打造非同步底座）',
        sourcePath: 'meta-phosphor/recipes-extended/sdbusplus/sdbusplus_git.bb',
        lines: [
          { code: 'DEPENDS += "boost nlohmann-json stdexec systemd"', note: '建置期結合 boost::asio、stdexec 與 libsystemd sd-bus' },
          { code: '${PYTHON_PN}-mako-native ${PYTHON_PN}-pyyaml-native', note: '支撐 sdbus++ 讀取 YAML 並以 Mako 範本產生 C++ 程式碼' },
        ],
      },
      cliCommands: [
        {
          cmd: 'busctl monitor --match "type=\'signal\',interface=\'org.freedesktop.DBus.Properties\'"',
          purpose: '即時監聽全系統 D-Bus 屬性變化訊號（觀察 sdbusplus 發射的 PropertiesChanged）',
          sampleOutput: '‣ Type=signal  Member=PropertiesChanged  Path=/xyz/openbmc_project/sensors/temperature/inlet_temp\n  MESSAGE "sa{sv}as" { "xyz.openbmc_project.Sensor.Value" ... }',
        },
      ],
    },
  },
  {
    id: 'object-mapper-discovery',
    chapterId: 'ch2-dbus',
    order: 4,
    title: '2.4 ObjectMapper 全系統通訊錄',
    subtitle: 'openbmc/phosphor-objmgr 如何讓服務不寫死對方的 D-Bus 服務名稱',
    analogy: {
      title: '不背分機號碼，打給總機查就對了',
      summary:
        'bmcweb 與 ipmid 只知道自己想找「實作 Sensor.Value 的感測器」；先問總機 ObjectMapper（GetSubTree），總機立刻回報各分機目前的服務名稱，有人拔線離線也會即時從總機通訊錄剔除。',
    },
    coreIdea:
      '在 OpenBMC 中，呼叫端通常只知道「物件路徑與介面名稱」，必須先問 ObjectMapper（phosphor-objmgr）才能查出是由哪一個 D-Bus service 提供它。',
    whyDesignedThisWay:
      '不同硬體平台可能由不同 daemon 提供同一種介面（例如感測器可能來自 psusensor、hwmontempsensor 或 pldmd）。透過 ObjectMapper 維護全系統的「路徑 → 服務 → 介面」索引表與 Associations 關聯樹，bmcweb 與 ipmid 就能完全通用，不必為每塊板子硬編碼服務名。',
    experiments: [
      {
        title: '模擬動態新增感測器並查詢 GetSubTree',
        actionHint: '在工作台點擊「執行 GetSubTree /xyz/openbmc_project/sensors」',
        observe: '觀察 ObjectMapper 如何瞬間回傳所有符合 Sensor.Value 介面的路徑與對應 service 名稱。',
      },
      {
        title: '測試服務離線時的索引同步',
        actionHint: '切換「psusensor 服務上線 / 離線」並再按一次 GetSubTree',
        observe: '看路由線如何拔除並觸發 NameOwnerChanged 更新 ObjectMapper 索引。',
      },
    ],
    callout: {
      kind: 'tip',
      title: '開機時序同步神器',
      text: '配方中常見的 mapper-wait@.service，就是讓相依服務在開機時等待 ObjectMapper 確認某個關鍵 D-Bus 物件已經出現後才啟動。',
    },
    workbench: {
      kind: 'dbus-explorer',
      mode: 'object-mapper',
      focusPath: '/xyz/openbmc_project/sensors',
      focusInterface: 'xyz.openbmc_project.ObjectMapper',
    },
    crossRepoGraph: {
      involvedRepoIds: ['phosphor-objmgr', 'entity-manager', 'dbus-sensors', 'bmcweb', 'phosphor-host-ipmid'],
      edges: [
        {
          from: 'entity-manager',
          to: 'phosphor-objmgr',
          protocol: 'InterfacesAdded',
          summary: '新發現的硬體與組態物件自動被 ObjectMapper 收錄索引',
        },
        {
          from: 'dbus-sensors',
          to: 'phosphor-objmgr',
          protocol: 'InterfacesAdded',
          summary: '感測器物件註冊後即可透過 GetSubTree 被統一列出',
        },
        {
          from: 'bmcweb',
          to: 'phosphor-objmgr',
          protocol: 'GetSubTree / GetObject',
          summary: '組裝 Redfish Sensors/Thermal/Systems 回應前必查的路由表',
        },
        {
          from: 'phosphor-host-ipmid',
          to: 'phosphor-objmgr',
          protocol: 'libmapper / GetObject',
          summary: '解析目標 D-Bus service 後轉發 IPMI 操作',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'phosphor-objmgr',
          recipePath: 'meta-phosphor/recipes-phosphor/dbus/phosphor-objmgr_git.bb',
          artifacts: [
            'xyz.openbmc_project.ObjectMapper.service',
            'mapper-wait@.service',
            'mapper CLI',
            'libmapper',
          ],
        },
      ],
      dbusInterfaces: ['xyz.openbmc_project.ObjectMapper', 'xyz.openbmc_project.Association.Definitions'],
      annotatedSnippet: {
        title: 'obmc-enable-host-watchdog@.service（systemd 如何用 mapper get-service 動態找人）',
        sourcePath: 'meta-phosphor/recipes-phosphor/watchdog/phosphor-watchdog/obmc-enable-host-watchdog@.service',
        lines: [
          { code: 'ExecStart=/bin/sh -c "busctl call `mapper get-service /xyz/openbmc_project/watchdog/host%i` ...', note: '不寫死服務名，先透過 mapper get-service 反查誰擁有該路徑' },
          { code: '... /xyz/openbmc_project/watchdog/host%i org.freedesktop.DBus.Properties Set ssv ... Enabled b true"', note: '取得 service 名稱後再送出 busctl call 設定屬性' },
        ],
      },
      cliCommands: [
        {
          cmd: 'mapper get-service /xyz/openbmc_project/state/host0',
          purpose: '查詢特定 D-Bus 物件路徑背後實際對應哪一個 service 名稱',
          sampleOutput: 'xyz.openbmc_project.State.Host0',
        },
        {
          cmd: 'busctl call xyz.openbmc_project.ObjectMapper /xyz/openbmc_project/object_mapper xyz.openbmc_project.ObjectMapper GetSubTree sias /xyz/openbmc_project/sensors 0 1 xyz.openbmc_project.Sensor.Value',
          purpose: '列出全系統所有實作 Sensor.Value 的感測器物件與提供服務',
          sampleOutput: 'a{sa{sas}} 2 "/xyz/openbmc_project/sensors/temperature/inlet_temp" ...',
        },
      ],
    },
  },
];
