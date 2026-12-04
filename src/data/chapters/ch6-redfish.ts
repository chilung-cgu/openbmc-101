import type { LessonSpec } from '../../types/curriculum';

export const CH6_LESSONS: LessonSpec[] = [
  {
    id: 'bmcweb-architecture',
    chapterId: 'ch6-redfish',
    order: 1,
    title: '6.1 bmcweb 單一非同步入口與認證',
    subtitle: 'openbmc/bmcweb 如何以 boost::asio 單行程承載 Redfish HTTPS、PAM 與 mTLS',
    analogy: {
      title: '單一大廳接待櫃檯：只驗票、不親自搬貨',
      summary:
        'bmcweb 就像整棟 BMC 大樓唯一對外開放的 443 接待大廳：來訪客戶先在門口驗完門禁卡（PAM 密碼或 mTLS 憑證）並確認樓層權限（redfish / priv-admin），櫃檯人員隨即透過內部對講機（非同步 sdbusplus）把任務派給後勤部門，自己立刻回頭接待下一位訪客。',
    },
    coreIdea:
      'bmcweb 是 OpenBMC 對外網路管理的單一整合入口，由 bmcweb.socket 按需喚起單一非同步事件迴圈行程，結合 OpenSSL、libpam 與 sdbusplus 完成認證與請求分派。',
    whyDesignedThisWay:
      'BMC 的記憶體與閃存資源有限，若同時維護多個傳統 CGI 或獨立 HTTP server，不但重複佔用 RAM，還會導致 TLS 設定與帳號權限不同步。將 Redfish REST、靜態 WebUI 與 KVM/Virtual Media WebSocket 收斂進單一 bmcweb 行程，並以 systemd socket activation（bmcweb.socket）與非特權帳號（bmcweb）搭配 boost::asio 非阻塞執行，就能同時兼顧安全性、低記憶體佔用與高並發。',
    experiments: [
      {
        title: '追蹤 HTTPS 連線進入 bmcweb 的驗證路徑',
        actionHint: '在工作台點擊「下一步」，觀察 Client 從 TCP 443 到 D-Bus 的每一跳',
        observe: '留意 bmcweb 如何在完成 TLS 握手（或 mTLS CommonName 擷取）與 PAM / User.Manager 權限比對後，才把請求轉成非同步 D-Bus 呼叫。',
      },
      {
        title: '比較 PAM 帳號認證與 Mutual TLS 憑證認證',
        actionHint: '點選 Hop 2（認證與授權）與 Hop 3（角色映射），對照 payload 中的兩種驗證流程',
        observe: '查看 bmcweb_git.bb 如何預設啟用 mutual-tls-auth 與 MUTUAL_TLS_PARSING = "CommonName"，將用戶端憑證主體對應到本地帳號群組（priv-admin / redfish）。',
      },
    ],
    callout: {
      kind: 'tip',
      title: 'Socket Activation 與最小權限設計',
      text: '在 bmcweb_git.bb 中，SYSTEMD_SERVICE 同時註冊了 bmcweb.service 與 bmcweb.socket，並透過 USERADD_PARAM 建立專用低權限使用者 bmcweb（/sbin/nologin）與 web、redfish、hostconsole 群組，避免對外服務以 root 身分直接暴露在網路上。',
    },
    workbench: {
      kind: 'protocol-trace',
      protocolTitle: 'Redfish HTTPS 入口與認證追蹤',
      requestLabel: 'GET /redfish/v1/Managers/bmc (HTTPS + mTLS / PAM)',
      hops: [
        {
          id: 'bmcweb-socket-accept',
          repoId: 'bmcweb',
          actorLabel: 'bmcweb.socket',
          protocol: 'HTTPS / TLS 443',
          action: 'systemd 監聽通訊埠並轉交 socket 給非同步 boost::asio 事件迴圈；OpenSSL 完成 TLS 握手（支援 http-zstd 壓縮與 nghttp2）。',
          payload:
            'systemd unit: bmcweb.socket -> bmcweb.service\nUser: bmcweb (/sbin/nologin)\nTLS: OpenSSL + mutual-tls-auth (CommonName)',
        },
        {
          id: 'bmcweb-auth-pam-mtls',
          repoId: 'bmcweb',
          actorLabel: '認證層 PAM/mTLS',
          protocol: 'libpam / X.509',
          action: '若使用 Basic/Session Auth，透過 libpam 驗證密碼；若攜帶合法用戶端憑證，則依 MUTUAL_TLS_PARSING = "CommonName" 解析身分。',
          payload:
            'Method 1: Basic Auth / X-Auth-Token -> libpam\nMethod 2: mTLS Cert CN -> mapped local username\nGroups: redfish, web, hostconsole',
        },
        {
          id: 'bmcweb-user-mgr-privilege',
          repoId: 'sdbusplus',
          actorLabel: 'User.Manager',
          protocol: 'D-Bus User.Mgr',
          action: '透過 sdbusplus 非同步查詢該使用者的 Redfish 角色權限（priv-admin / priv-operator / priv-user）與帳號啟用狀態。',
          payload:
            'Service: xyz.openbmc_project.User.Manager\nPath: /xyz/openbmc_project/user/<username>\nPrivilege: priv-admin -> Redfish Role: Administrator',
        },
        {
          id: 'bmcweb-json-response',
          repoId: 'bmcweb',
          actorLabel: 'bmcweb Router',
          protocol: 'JSON / HTTP 200',
          action: '權限檢查通過後分派至對應路由處理器，最後由 nlohmann-json 序列化回應，全程不阻塞事件迴圈。',
          payload:
            'HTTP/1.1 200 OK\nContent-Type: application/json\n{ "@odata.id": "/redfish/v1/Managers/bmc", "ManagerType": "BMC" }',
        },
      ],
    },
    crossRepoGraph: {
      involvedRepoIds: ['bmcweb', 'sdbusplus', 'phosphor-objmgr', 'phosphor-dbus-interfaces', 'phosphor-state-manager'],
      edges: [
        {
          from: 'bmcweb',
          to: 'sdbusplus',
          protocol: 'asio::connection',
          summary: '以非同步 D-Bus 連線向後端服務發起方法呼叫，不阻塞 boost::asio 迴圈',
        },
        {
          from: 'bmcweb',
          to: 'phosphor-objmgr',
          protocol: 'RDEPENDS / ObjectMapper',
          summary: '執行期依賴 phosphor-objmgr 反查各資源所在的 D-Bus 服務',
        },
        {
          from: 'bmcweb',
          to: 'phosphor-dbus-interfaces',
          protocol: 'Redfish Registry',
          summary: '使用 phosphor-dbus-interfaces 打包的 registry 與標準屬性契約',
        },
        {
          from: 'bmcweb',
          to: 'phosphor-state-manager',
          protocol: 'D-Bus Properties',
          summary: '在 /redfish/v1/Managers/bmc 與 Systems 回報 BMC / Host 狀態',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'bmcweb',
          recipePath: 'meta-phosphor/recipes-phosphor/interfaces/bmcweb_git.bb',
          artifacts: ['bmcweb', 'bmcweb.service', 'bmcweb.socket'],
        },
        {
          repoId: 'openbmc',
          recipePath: 'meta-phosphor/recipes-phosphor/users/phosphor-user-manager_git.bb',
          artifacts: ['xyz.openbmc_project.User.Manager.service', 'priv-admin / priv-operator / priv-user'],
        },
        {
          repoId: 'openbmc',
          recipePath: 'meta-phosphor/recipes-phosphor/certificate/phosphor-certificate-manager_git.bb',
          artifacts: ['phosphor-certificate-manager@bmcweb.service', 'phosphor-certificate-manager@authority.service'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.User.Manager',
        'xyz.openbmc_project.ObjectMapper',
        'org.freedesktop.DBus.Properties',
      ],
      annotatedSnippet: {
        title: 'bmcweb_git.bb（systemd 入口、預設功能開關與低權限使用者）',
        sourcePath: 'meta-phosphor/recipes-phosphor/interfaces/bmcweb_git.bb',
        lines: [
          { code: 'SYSTEMD_SERVICE:${PN} += "bmcweb.service bmcweb.socket"', note: '註冊 socket activation 與主服務單元' },
          { code: 'PACKAGECONFIG ??= "http-zstd kvm mutual-tls-auth redfish-allow-rotational-fans redfish-bmc-journal redfish-oem-manager-fan-data vm-websocket"', note: '預設啟用 mTLS、KVM、Virtual Media 與 journal 日誌' },
          { code: 'MUTUAL_TLS_PARSING = "CommonName"', note: '以憑證主體 CommonName 對應 BMC 使用者帳號' },
          { code: 'RDEPENDS:${PN} += " phosphor-objmgr "', note: '執行期必備 ObjectMapper 以動態探索 D-Bus 物件' },
          { code: 'USERADD_PARAM:${PN} = "-r -s /sbin/nologin bmcweb"', note: '以無登入 shell 的專用系統帳號執行 bmcweb' },
        ],
      },
      cliCommands: [
        {
          cmd: 'systemctl status bmcweb.socket bmcweb.service',
          purpose: '檢查 bmcweb 的 socket activation 監聽狀態與執行中行程',
          sampleOutput: '● bmcweb.socket - BMC Webserver socket\n   Active: active (listening)\n● bmcweb.service - Start bmcweb server\n   Active: active (running)',
        },
        {
          cmd: 'curl -k -u root:0penBmc https://localhost/redfish/v1/SessionService',
          purpose: '以本地測試驗證 bmcweb Redfish HTTPS 入口與認證功能是否正常回應',
          sampleOutput: '{\n  "@odata.id": "/redfish/v1/SessionService",\n  "ServiceEnabled": true,\n  "SessionTimeout": 1800\n}',
        },
      ],
    },
  },
  {
    id: 'redfish-to-dbus-mapping',
    chapterId: 'ch6-redfish',
    order: 2,
    title: '6.2 Redfish GET 如何透過 ObjectMapper 聚合 D-Bus',
    subtitle: '為何 bmcweb 不直接讀 sysfs，而是經由 GetSubTree 與 GetAll 組裝 JSON',
    analogy: {
      title: '美食廣場點餐彙整員：按分類問總機再各櫃取餐',
      summary:
        '當客人點一份「全機感測器拼盤（GET /redfish/v1/Chassis/chassis/Sensors）」時，bmcweb 不會自己去翻廚房冰箱（/sys/class/hwmon），而是先問總機 ObjectMapper「現在有哪些部門提供 Sensor.Value？」，再平行向每個服務把讀值與單位要回來，拼成一張標準 Redfish JSON 菜單。',
    },
    coreIdea:
      'bmcweb 本身不保存硬體狀態，也不直接存取 I2C 或 sysfs；每次 Redfish GET 都會透過 phosphor-objmgr 的 GetSubTree / GetAssociatedSubTreePaths 動態找出目標物件與所屬 D-Bus 服務，再以非同步 D-Bus GetAll 聚合屬性。',
    whyDesignedThisWay:
      '伺服器平台上的感測器可能分散在 hwmontempsensor、psusensor、adcsensor 甚至 pldmd 等不同 daemon 裡。透過 ObjectMapper（phosphor-objmgr）與 D-Bus Association，bmcweb 完全不需要在程式碼裡寫死硬體佈局或服務名稱；只要新裝置在 D-Bus 上掛出標準 xyz.openbmc_project.Sensor.Value 介面與關聯，Redfish API 就會自動將它納回回應。',
    experiments: [
      {
        title: '逐步追蹤 Redfish 感測器聚合流程',
        actionHint: '依序切換 Hop 1 至 Hop 4，觀察單一 HTTP GET 如何展開成多次 D-Bus 查詢',
        observe: '注意第 2 跳先問 ObjectMapper 取得「路徑 → 服務」映射表，第 3 跳才真正向 dbus-sensors 與 pldmd 發起非同步 GetAll。',
      },
      {
        title: '觀察 D-Bus 屬性缺失時的降級行為',
        actionHint: '比較 Hop 3 的 Sensor.Value / Threshold / OperationalStatus 回傳結構',
        observe: '當某個感測器僅回傳 Functional=false 或 Value=NaN 時，bmcweb 會將 Redfish Status.Health 或 Reading 對應調整，而不會讓整頁 API 失敗。',
      },
    ],
    callout: {
      kind: 'warning',
      title: '為何 Redfish 偶爾查不到剛插上的感測器？',
      text: '若 dbus-sensors 尚未建立物件，或沒有建立正確的 chassis Association，ObjectMapper 的 GetSubTree / GetAssociatedSubTreePaths 就找不到該路徑，bmcweb 自然不會顯示在 /redfish/v1/Chassis/<id>/Sensors。除錯時應先用 mapper subtree 確認路由是否存在。',
    },
    workbench: {
      kind: 'protocol-trace',
      protocolTitle: 'Redfish GET 聚合 D-Bus 流程追蹤',
      requestLabel: 'GET /redfish/v1/Chassis/chassis/Sensors',
      hops: [
        {
          id: 'redfish-get-in',
          repoId: 'bmcweb',
          actorLabel: 'Client → bmcweb',
          protocol: 'HTTPS GET',
          action: '外部管理工具請求特定 Chassis 底下的 Sensors 集合或單一感測器資源。',
          payload:
            'GET /redfish/v1/Chassis/chassis/Sensors HTTP/1.1\nAccept: application/json',
        },
        {
          id: 'mapper-get-subtree',
          repoId: 'phosphor-objmgr',
          actorLabel: 'ObjectMapper',
          protocol: 'D-Bus GetSubTree',
          action: 'bmcweb 呼叫 xyz.openbmc_project.ObjectMapper 的 GetSubTree（或 GetAssociatedSubTreePaths），找出所有實作 Sensor.Value 且關聯到此 Chassis 的物件路徑與 service 名稱。',
          payload:
            'Call: xyz.openbmc_project.ObjectMapper.GetSubTree\nSubtree: /xyz/openbmc_project/sensors\nInterface: xyz.openbmc_project.Sensor.Value\n-> /sensors/temperature/inlet_temp : xyz.openbmc_project.HwmonTempSensor\n-> /sensors/voltage/p12v_rail     : xyz.openbmc_project.PSUSensor',
        },
        {
          id: 'dbus-getall-props',
          repoId: 'dbus-sensors',
          actorLabel: 'dbus-sensors',
          protocol: 'D-Bus GetAll',
          action: 'bmcweb 透過 sdbusplus 非同步向各個回傳的 service 呼叫 org.freedesktop.DBus.Properties.GetAll，一次取回 Value、Unit、Threshold 與 OperationalStatus。',
          payload:
            'org.freedesktop.DBus.Properties.GetAll("xyz.openbmc_project.Sensor.Value")\nValue: 36.5\nUnit: "xyz.openbmc_project.Sensor.Value.Unit.DegreesC"\nFunctional: true, Available: true',
        },
        {
          id: 'redfish-schema-format',
          repoId: 'bmcweb',
          actorLabel: 'Schema Formatter',
          protocol: 'Redfish JSON',
          action: '將 D-Bus 單位與狀態對映至 DMTF Redfish Sensor Schema（Reading、ReadingUnits、Status.State/Health），回傳給用戶端。',
          payload:
            '{\n  "@odata.type": "#Sensor.v1_2_0.Sensor",\n  "Id": "inlet_temp",\n  "Reading": 36.5,\n  "ReadingUnits": "Cel",\n  "Status": { "State": "Enabled", "Health": "OK" }\n}',
        },
      ],
    },
    crossRepoGraph: {
      involvedRepoIds: ['bmcweb', 'phosphor-objmgr', 'sdbusplus', 'dbus-sensors', 'entity-manager', 'phosphor-dbus-interfaces'],
      edges: [
        {
          from: 'bmcweb',
          to: 'phosphor-objmgr',
          protocol: 'GetSubTree / GetObject',
          summary: '依路徑與介面名稱動態反查物件擁有的 D-Bus 服務名稱',
        },
        {
          from: 'entity-manager',
          to: 'phosphor-objmgr',
          protocol: 'Association.Definitions',
          summary: '建立 Inventory Chassis 與感測器之間的 chassis/all_sensors 關聯',
        },
        {
          from: 'bmcweb',
          to: 'dbus-sensors',
          protocol: 'D-Bus GetAll',
          summary: '平行讀取各感測器 daemon 提供的 Sensor.Value 與 Threshold 屬性',
        },
        {
          from: 'sdbusplus',
          to: 'bmcweb',
          protocol: 'async_method_call',
          summary: '以共享 AsyncResp 生命週期管理多個非同步 D-Bus 回應的聚合成形',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'bmcweb',
          recipePath: 'meta-phosphor/recipes-phosphor/interfaces/bmcweb_git.bb',
          artifacts: ['bmcweb', 'RDEPENDS: phosphor-objmgr'],
        },
        {
          repoId: 'openbmc',
          recipePath: 'meta-phosphor/recipes-phosphor/interfaces/redfish-schema-pack_2024.4.bb',
          artifacts: ['/usr/share/redfish-schema-pack/json-schema', 'csdl', 'registries'],
        },
        {
          repoId: 'phosphor-objmgr',
          recipePath: 'meta-phosphor/recipes-phosphor/dbus/phosphor-objmgr_git.bb',
          artifacts: ['xyz.openbmc_project.ObjectMapper.service', 'mapper'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.ObjectMapper',
        'xyz.openbmc_project.Sensor.Value',
        'xyz.openbmc_project.Association.Definitions',
        'org.freedesktop.DBus.Properties',
      ],
      annotatedSnippet: {
        title: 'redfish-schema-pack_2024.4.bb（DMTF 官方 Redfish Schema 資源包）',
        sourcePath: 'meta-phosphor/recipes-phosphor/interfaces/redfish-schema-pack_2024.4.bb',
        lines: [
          { code: 'SRC_URI = "git://github.com/DMTF/Redfish-Publications;branch=main;protocol=https"', note: '對齊 DMTF 官方公開 Redfish Schema 定義' },
          { code: 'for f in csdl:xml openapi:yaml json-schema:json registries:json; do', note: '安裝 CSDL XML、OpenAPI YAML、JSON Schema 與訊息註冊表' },
          { code: '    install -d ${D}${datadir}/redfish-schema-pack/$PATHSEG', note: '提供標準 Schema 與 Registry 檔案結構供平台檢驗與對齊' },
        ],
      },
      cliCommands: [
        {
          cmd: 'busctl call xyz.openbmc_project.ObjectMapper /xyz/openbmc_project/object_mapper xyz.openbmc_project.ObjectMapper GetSubTree sias /xyz/openbmc_project/sensors 0 1 xyz.openbmc_project.Sensor.Value',
          purpose: '模擬 bmcweb 聚合前第一步：列出所有實作 Sensor.Value 的物件路徑與服務名稱',
          sampleOutput: 'a{sa{sas}} 2 "/xyz/openbmc_project/sensors/temperature/inlet_temp" 1 "xyz.openbmc_project.HwmonTempSensor" ...',
        },
        {
          cmd: 'busctl call xyz.openbmc_project.HwmonTempSensor /xyz/openbmc_project/sensors/temperature/inlet_temp org.freedesktop.DBus.Properties GetAll s xyz.openbmc_project.Sensor.Value',
          purpose: '模擬 bmcweb 聚合第二步：一次取得感測器數值與單位屬性',
          sampleOutput: 'a{sv} 4 "Value" d 36.5 "Unit" s "xyz.openbmc_project.Sensor.Value.Unit.DegreesC" ...',
        },
      ],
    },
  },
  {
    id: 'redfish-actions-and-logs',
    chapterId: 'ch6-redfish',
    order: 3,
    title: '6.3 Redfish Reset 動作與 LogServices 對應',
    subtitle: 'POST Reset 如何轉成 State.Host 屬性寫入，以及 EventLog 的多元後端來源',
    analogy: {
      title: '按下遠端遙控器按鈕 ＋ 調閱兩個不同檔案櫃的紀錄',
      summary:
        '在 Redfish 呼叫 ComputerSystem.Reset 就像在遙控器按下關機鈕：bmcweb 不會直接拔插頭，而是把「RequestedHostTransition」便條遞給 State Manager，由它依照 systemd target 順序完成關機。至於查閱 LogServices，則像依照建置配方決定去翻系統日誌（journal）或結構化事件櫃（phosphor-logging）。',
    },
    coreIdea:
      'Redfish POST 動作（如 Reset）會由 bmcweb 轉譯為對 phosphor-state-manager 的 D-Bus 屬性寫入（RequestedHostTransition / RequestedPowerTransition / RequestedBMCTransition），而 LogServices 則依 bmcweb PACKAGECONFIG 旗標對應至 systemd journal 或 phosphor-logging 的 D-Bus 事件物件。',
    whyDesignedThisWay:
      '控制動作交給 State Manager 統一執行，能確保透過 Redfish、IPMI 或實體按鈕觸發開關機時，走的都是同一套 systemd target 保護與狀態機，不會互相衝突。日誌方面，不同系統對儲存空間與格式需求不同：精簡平台可直接透過 redfish-bmc-journal 讀取 systemd journal，需要結構化錯誤碼與清除/已解決狀態追蹤的系統則可切換為 redfish-dbus-log 對接 phosphor-log-manager。',
    experiments: [
      {
        title: '追蹤 Redfish ComputerSystem.Reset 寫入路徑',
        actionHint: '在工作台從 Hop 1 步進到 Hop 4，觀察 GracefulShutdown 的參數轉換',
        observe: '看 Redfish 的 ResetType="GracefulShutdown" 如何映射為 xyz.openbmc_project.State.Host 的 Transition.Off，進而啟動 obmc-host-shutdown@0.target。',
      },
      {
        title: '對照 bmcweb_git.bb 的 LogServices 編譯開關',
        actionHint: '檢視下方 annotatedSnippet 中 redfish-bmc-journal 與 redfish-dbus-log 的 PACKAGECONFIG 差異',
        observe: '理解為何同一支 Redfish /Systems/system/LogServices/EventLog 端點，在不同建置設定下背後來源可能是 journal 或是 xyz.openbmc_project.Logging。',
      },
    ],
    callout: {
      kind: 'tip',
      title: 'Action 寫入後為何立刻回 204/200？',
      text: 'Redfish Reset 寫入 RequestedHostTransition 後，只要 D-Bus 屬性設定成功就會立即回覆 HTTP 204 No Content（或 200 OK）；實際的電源順序與軟關機等待是由 phosphor-state-manager 與 systemd 在背景非同步完成，因此應繼續輪詢 PowerState 或 EventLog 確認最終結果。',
    },
    workbench: {
      kind: 'protocol-trace',
      protocolTitle: 'Redfish Action 寫入與 LogServices 對應追蹤',
      requestLabel: 'POST /redfish/v1/Systems/system/Actions/ComputerSystem.Reset',
      hops: [
        {
          id: 'redfish-reset-post',
          repoId: 'bmcweb',
          actorLabel: 'Client → bmcweb',
          protocol: 'HTTPS POST',
          action: '用戶端送出 ComputerSystem.Reset 請求，指定 ResetType（例如 GracefulShutdown、On、ForceOff、ForceRestart）。',
          payload:
            'POST /redfish/v1/Systems/system/Actions/ComputerSystem.Reset\n{ "ResetType": "GracefulShutdown" }',
        },
        {
          id: 'bmcweb-map-transition',
          repoId: 'bmcweb',
          actorLabel: 'Systems Handler',
          protocol: 'D-Bus Set',
          action: '將 ResetType 對應至目標狀態屬性：Host 動作寫入 State.Host.RequestedHostTransition，電源強制切換則寫入 State.Chassis.RequestedPowerTransition。',
          payload:
            'Target Service: xyz.openbmc_project.State.Host0\nObject: /xyz/openbmc_project/state/host0\nInterface: xyz.openbmc_project.State.Host\nSet("RequestedHostTransition", "xyz.openbmc_project.State.Host.Transition.Off")',
        },
        {
          id: 'state-mgr-systemd',
          repoId: 'phosphor-state-manager',
          actorLabel: 'State.Host0',
          protocol: 'systemd target',
          action: 'State Manager 收到屬性變更後拉起 obmc-host-shutdown@0.target，依序通知 Host 軟關機並切換 Chassis 電源，同時在切換過程寫入事件紀錄。',
          payload:
            'systemd StartUnit("obmc-host-shutdown@0.target", "replace")\nCurrentHostState: Running -> TransitioningToOff -> Off',
        },
        {
          id: 'logservices-readback',
          repoId: 'phosphor-logging',
          actorLabel: 'LogServices',
          protocol: 'Journal / D-Bus',
          action: '用戶端讀取 LogServices/EventLog/Entries 時，bmcweb 依 PACKAGECONFIG 讀取 systemd journal 或列舉 /xyz/openbmc_project/logging/entry/*（xyz.openbmc_project.Logging.Entry）。',
          payload:
            'GET /redfish/v1/Systems/system/LogServices/EventLog/Entries\nBackend (bmcweb_git.bb):\n- redfish-bmc-journal (預設) -> systemd journal\n- redfish-dbus-log -> xyz.openbmc_project.Logging (/logging/entry/<id>)',
        },
      ],
    },
    crossRepoGraph: {
      involvedRepoIds: ['bmcweb', 'phosphor-state-manager', 'phosphor-logging', 'phosphor-dbus-interfaces', 'sdbusplus'],
      edges: [
        {
          from: 'bmcweb',
          to: 'phosphor-state-manager',
          protocol: 'D-Bus Properties.Set',
          summary: '透過 RequestedHostTransition / RequestedPowerTransition / RequestedBMCTransition 觸發重開機或關機',
        },
        {
          from: 'phosphor-state-manager',
          to: 'phosphor-logging',
          protocol: 'Logging.Create',
          summary: '於電源事件或開機失敗時產生結構化錯誤日誌供後續稽核',
        },
        {
          from: 'bmcweb',
          to: 'phosphor-logging',
          protocol: 'D-Bus Logging.Entry',
          summary: '啟用 redfish-dbus-log 時直接將 /xyz/openbmc_project/logging/entry/* 映射為 Redfish EventLog',
        },
        {
          from: 'bmcweb',
          to: 'phosphor-dbus-interfaces',
          protocol: 'Redfish Message Registry',
          summary: '依標準 Registry 定義輸出事件嚴重度、訊息代碼與解除狀態',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'bmcweb',
          recipePath: 'meta-phosphor/recipes-phosphor/interfaces/bmcweb_git.bb',
          artifacts: ['redfish-bmc-journal', 'redfish-dbus-log', 'redfish-dump-log', 'redfish-host-logger'],
        },
        {
          repoId: 'phosphor-state-manager',
          recipePath: 'meta-phosphor/recipes-phosphor/state/phosphor-state-manager_git.bb',
          artifacts: ['xyz.openbmc_project.State.Host@.service', 'xyz.openbmc_project.State.Chassis@.service', 'xyz.openbmc_project.State.BMC.service'],
        },
        {
          repoId: 'phosphor-logging',
          recipePath: 'meta-phosphor/recipes-phosphor/logging/phosphor-logging_git.bb',
          artifacts: ['phosphor-log-manager', 'xyz.openbmc_project.Logging.service'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.State.Host',
        'xyz.openbmc_project.State.Chassis',
        'xyz.openbmc_project.State.BMC',
        'xyz.openbmc_project.Logging.Entry',
      ],
      annotatedSnippet: {
        title: 'bmcweb_git.bb（Redfish LogServices 後端來源與位置切換選項）',
        sourcePath: 'meta-phosphor/recipes-phosphor/interfaces/bmcweb_git.bb',
        lines: [
          { code: 'PACKAGECONFIG[redfish-bmc-journal] = "-Dredfish-bmc-journal=enabled,-Dredfish-bmc-journal=disabled"', note: '從 systemd journal 擷取 Redfish BMC EventLog' },
          { code: 'PACKAGECONFIG[redfish-dbus-log] = "-Dredfish-dbus-log=enabled,-Dredfish-dbus-log=disabled"', note: '改從 D-Bus phosphor-log-manager 讀取結構化錯誤事件' },
          { code: 'PACKAGECONFIG[redfish-dump-log] = "-Dredfish-dump-log=enabled,-Dredfish-dump-log=disabled"', note: '整合 phosphor-debug-collector 的 BMC/System Dump 下載' },
          { code: 'PACKAGECONFIG[redfish-eventlog-managers] = "-Dredfish-eventlog-location=managers,-Dredfish-eventlog-location=systems"', note: '切換 EventLog 掛載於 Managers/bmc 或 Systems/system' },
        ],
      },
      cliCommands: [
        {
          cmd: 'busctl set-property xyz.openbmc_project.State.Host0 /xyz/openbmc_project/state/host0 xyz.openbmc_project.State.Host RequestedHostTransition s xyz.openbmc_project.State.Host.Transition.Off',
          purpose: '驗證 Redfish GracefulShutdown 實際在 D-Bus 上執行的屬性寫入操作',
          sampleOutput: '(無錯誤輸出；隨後可透過 obmcutil status 觀察 HostState 轉為 Off)',
        },
        {
          cmd: 'busctl tree xyz.openbmc_project.Logging',
          purpose: '檢視目前 phosphor-log-manager 在 D-Bus 上建立的所有結構化日誌條目',
          sampleOutput: '└─ /xyz\n   └─ /xyz/openbmc_project\n      └─ /xyz/openbmc_project/logging\n         ├─ /xyz/openbmc_project/logging/entry/1',
        },
      ],
    },
  },
];
