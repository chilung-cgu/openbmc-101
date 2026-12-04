import type { LessonSpec } from '../../types/curriculum';

export const CH7_LESSONS: LessonSpec[] = [
  {
    id: 'mctp-and-libpldm',
    chapterId: 'ch7-pldm-ipmi',
    order: 1,
    title: '7.1 AF_MCTP 與 libpldm 封包編解碼',
    subtitle: 'Linux 核心網路子系統（AF_MCTP）與 libpldm 純 C 編解碼層的分工',
    analogy: {
      title: '郵政快遞網（MCTP）與標準信件格式（libpldm）',
      summary:
        'I2C、I3C、Serial 與 USB 就像不同材質的公路；Linux 核心的 AF_MCTP 負責把各條公路整合成統一的郵政系統，按 EID（郵遞區號）完成拆包與重組。至於信封裡裝的 PLDM 指令字節，則交給純 C 的 libpldm 拆封檢查格式，再遞給 pldmd 處理業務。',
    },
    coreIdea:
      '當 DISTRO_FEATURES 啟用 mctp 與 pldm（pldm.inc 引入 mctp.inc）時，Linux 核心透過 CONFIG_MCTP 與 AF_MCTP socket 統一封包傳輸與 EID 路由，再由 mctpd 與 libpldm 完成端點探索與 PLDM 封包編解碼。',
    whyDesignedThisWay:
      '早期 OpenBMC 透過 user-space 的 libmctp（mctp-demux.service）分流封包，跨行程 socket 複製與鎖競爭較重，且每個傳輸介質都要重造封包拆組輪子。改由 Linux 核心直接實作 AF_MCTP 後，mctpd 僅負責控制平面配置 EID 與路由，pldmd 則直接開啟標準 AF_MCTP socket 收發完整訊息，並以跨平台、無相依性的純 C 函式庫 libpldm 嚴格驗證 ABI 與封包邊界。',
    experiments: [
      {
        title: '追蹤 MCTP EID 到 PLDM 解碼的封包路徑',
        actionHint: '在工作台按「下一步」逐跳觀察從 I2C/I3C 實體層到 pldmd 的資料流',
        observe: '留意 Hop 2（Linux AF_MCTP）如何隱藏底層 I2C/I3C 差異，讓 Hop 3（libpldm）只看到純淨的 PLDM 訊息位元組。',
      },
      {
        title: '對比 transport-af-mctp 與舊式 transport-mctp-demux',
        actionHint: '檢視下方 annotatedSnippet 中 pldm_git.bb 的 PACKAGECONFIG:append:df-mctp',
        observe: '理解為何啟用 df-mctp 時，pldm 會自動切換為 -Dtransport-implementation=af-mctp，不再依賴 mctp-demux.service。',
      },
    ],
    callout: {
      kind: 'tip',
      title: 'mctpd 的 Capabilities 權限細節',
      text: '在 meta-phosphor/recipes-support/mctp/mctpd_%.bbappend 中，配方特別為 mctpd.service 補上 AmbientCapabilities=CAP_NET_BIND_SERVICE CAP_NET_ADMIN CAP_NET_RAW，讓非 root 使用者 mctpd 也能安全配置 MCTP 網路介面與綁定 socket。',
    },
    workbench: {
      kind: 'protocol-trace',
      protocolTitle: 'AF_MCTP 傳輸與 libpldm 封包編解碼追蹤',
      requestLabel: 'PLDM Type 0x02 (Platform Monitoring) GetSensorReading via MCTP EID',
      hops: [
        {
          id: 'mctp-phy-bus',
          repoId: 'linux',
          actorLabel: 'I2C/I3C 實體層',
          protocol: 'MCTP Transport',
          action: '透過核心驅動（CONFIG_MCTP_TRANSPORT_I2C / I3C / SERIAL / USB）接收底層分段封包（MCTP Packet，單包 MTU 受限於匯流排）。',
          payload:
            'Kernel config (mctp.cfg):\nCONFIG_MCTP=y\nCONFIG_MCTP_TRANSPORT_I2C=y\nCONFIG_MCTP_TRANSPORT_I3C=y\nPhysical frame: [SMBus/I3C Addr] [MCTP Hdr: SOM/EOM/Seq/Tag]',
        },
        {
          id: 'af-mctp-kernel',
          repoId: 'linux',
          actorLabel: 'AF_MCTP + mctpd',
          protocol: 'AF_MCTP Socket',
          action: 'Linux 核心重組 MCTP 分段並依目標 EID（Endpoint ID）與 MsgType=0x01 (PLDM) 路由；mctpd.service 與 xyz.openbmc_project.mctpreactor.service 維護網路介面與端點在位狀態。',
          payload:
            'Socket: socket(AF_MCTP, SOCK_DGRAM, 0)\nLocal EID: 0x08  Remote EID: 0x12\nMCTP Message Type: 0x01 (PLDM)\nDaemons: mctpd.service + mctpreactor.service',
        },
        {
          id: 'libpldm-decode',
          repoId: 'pldm',
          actorLabel: 'libpldm.so',
          protocol: 'C Codec / ABI',
          action: 'pldmd 透過 openbmc/libpldm 提供的 encode_*/decode_* API 檢查封包長度、Instance ID 與 Completion Code，安全解析二進位欄位。',
          payload:
            'decode_get_sensor_reading_resp(\n  msg, payload_len, &completion_code,\n  &sensor_data_size, &operational_state,\n  &event_state, &present_state, &reading\n)',
        },
        {
          id: 'pldmd-dispatch',
          repoId: 'pldm',
          actorLabel: 'pldmd.service',
          protocol: 'sdevent / D-Bus',
          action: 'pldmd 收到解碼後的結構化數值，依本地 PDR 快取與請求端對應，更新或回覆給上層 D-Bus 服務。',
          payload:
            'Daemon: pldmd.service (Transport: af-mctp)\nResult: CompletionCode=0x00, OperationalState=Enabled, PresentReading=42',
        },
      ],
    },
    crossRepoGraph: {
      involvedRepoIds: ['linux', 'pldm', 'dbus-sensors', 'openbmc'],
      edges: [
        {
          from: 'openbmc',
          to: 'linux',
          protocol: 'mctp.inc / mctp.cfg',
          summary: '啟用 df-mctp 時自動開啟核心 CONFIG_MCTP 與多種傳輸驅動',
        },
        {
          from: 'linux',
          to: 'pldm',
          protocol: 'AF_MCTP socket',
          summary: '透過核心 socket 直接向 pldmd 傳遞完整重組後的 PLDM 訊息',
        },
        {
          from: 'dbus-sensors',
          to: 'pldm',
          protocol: 'mctpreactor / D-Bus',
          summary: 'mctpreactor 偵測新 MCTP 端點上線並觸發 pldmd 探索對應裝置',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'pldm',
          recipePath: 'meta-phosphor/recipes-phosphor/pldm/pldm_git.bb',
          artifacts: ['pldmd.service', 'pldmtool', 'PACKAGECONFIG[transport-af-mctp]'],
        },
        {
          repoId: 'pldm',
          recipePath: 'meta-phosphor/recipes-phosphor/libpldm/libpldm_git.bb',
          artifacts: ['libpldm.so', 'LIBPLDM_ABI_PRODUCTION = "deprecated,stable"'],
        },
        {
          repoId: 'linux',
          recipePath: 'meta-phosphor/recipes-kernel/linux/mctp/mctp.cfg',
          artifacts: ['CONFIG_MCTP=y', 'CONFIG_MCTP_TRANSPORT_I2C=y', 'CONFIG_MCTP_TRANSPORT_I3C=y'],
        },
        {
          repoId: 'openbmc',
          recipePath: 'meta-phosphor/recipes-support/mctp/mctpd_%.bbappend',
          artifacts: ['mctpd.service (CAP_NET_RAW / CAP_NET_ADMIN)'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.PLDM.Requester',
        'xyz.openbmc_project.MCTP.Endpoint',
      ],
      annotatedSnippet: {
        title: 'pldm_git.bb（隨 df-mctp 自動切換 AF_MCTP 傳輸層）',
        sourcePath: 'meta-phosphor/recipes-phosphor/pldm/pldm_git.bb',
        lines: [
          { code: 'DEPENDS += "libpldm"', note: '將編解碼核心拆至獨立 repo openbmc/libpldm' },
          { code: 'PACKAGECONFIG[transport-mctp-demux] = "-Dtransport-implementation=mctp-demux"', note: '舊式 user-space mctp-demux socket 模式' },
          { code: 'PACKAGECONFIG[transport-af-mctp] = "-Dtransport-implementation=af-mctp"', note: '現代 Linux 核心 AF_MCTP socket 模式' },
          { code: 'PACKAGECONFIG:append:df-mctp = " transport-af-mctp"', note: '只要發行版開啟 df-mctp 覆寫，自動啟用 af-mctp 實作' },
        ],
      },
      cliCommands: [
        {
          cmd: 'mctp link && mctp addr',
          purpose: '檢查 Linux 核心 MCTP 網路介面與本機已指派的 EID 位址',
          sampleOutput: 'dev mctpi2c2 index 2 address 0x10 net 1 mtu 254\ndev mctpi2c2 eid 8',
        },
        {
          cmd: 'pldmtool base GetTID -m <EID>',
          purpose: '使用 pldmtool 向指定 MCTP EID 發送 PLDM Base 請求驗證通道連通性',
          sampleOutput: '{\n  "TerminusID": 18\n}',
        },
      ],
    },
  },
  {
    id: 'pldm-pdr-and-sensors',
    chapterId: 'ch7-pldm-ipmi',
    order: 2,
    title: '7.2 pldmd 如何把遠端 PDR 與感測器橋接進 D-Bus',
    subtitle: '從 Platform Descriptor Record 探索到 Sensor.Value 自動現身 Redfish',
    analogy: {
      title: '外語商品目錄自動翻譯貼標進本機貨架',
      summary:
        '遠端裝置（Host BIOS、擴充卡或衛星控制器）只會說 PLDM 語言，且感測器清單寫在自己的 PDR（Platform Descriptor Record）目錄裡。pldmd 連線後先把整本 PDR 目錄抄回來翻譯，接著在本機 D-Bus 貨架上架設標準的 Sensor.Value 物件；對 bmcweb 與 swampd 來說，遠端裝置的溫度看起來就跟板載感測器一模一樣。',
    },
    coreIdea:
      'pldmd 在發現新 MCTP 端點後，會發送 PLDM GetPDR 取得遠端裝置的感測器與實體拓撲描述（PDR），並在本地註冊對應的 xyz.openbmc_project.Sensor.Value 與 D-Bus 物件，由 ObjectMapper 統一納入探索。',
    whyDesignedThisWay:
      '如果每個擴充卡、Host 或子卡的感測器都要預先寫死在 BMC 的 JSON 或 Device Tree 裡，熱插拔或跨世代升級將變得難以維護。PLDM 透過標準化的 PDR（例如 Numeric Sensor PDR、State Sensor PDR 與 Entity Association PDR），讓遠端裝置自我宣告「我是誰、有幾顆感測器、單位與上下限為何」，pldmd 再將它們無縫橋接進 OpenBMC 的 D-Bus 生態系。',
    experiments: [
      {
        title: '追蹤 PDR 探索與感測器註冊時序',
        actionHint: '在工作台依序點選 Hop 1 到 Hop 4，看遠端端點如何變成 bmcweb 可讀的感測器',
        observe: '留意 Hop 2（GetPDR）只在探索階段同步結構資訊，Hop 3 之後 pldmd 週期輪詢或接收事件並更新 D-Bus 上的 Sensor.Value。',
      },
      {
        title: '觀察為何 bmcweb 與 swampd 不必懂 PLDM',
        actionHint: '查看 Hop 4 的 D-Bus 輸出與 crossRepoGraph 連線',
        observe: '因為 pldmd 實作了標準 xyz.openbmc_project.Sensor.Value 與 Threshold 介面並通知 ObjectMapper，上層完全無需針對 PLDM 撰寫特例。',
      },
    ],
    callout: {
      kind: 'warning',
      title: '除錯遠端 PLDM 感測器遺失的順序',
      text: '當來自 Host 或擴充裝置的 PLDM 感測器沒出現在 Redfish 時，請由下往上確認：① mctp link / mctp addr 是否有路由，② pldmtool platform GetPDR -m <EID> 能否讀到 PDR，③ pldmd 是否已在 D-Bus 建立對應的 /xyz/openbmc_project/sensors/ 物件。',
    },
    workbench: {
      kind: 'protocol-trace',
      protocolTitle: 'PLDM PDR 探索與 D-Bus 感測器橋接追蹤',
      requestLabel: 'MCTP Endpoint Discovery -> GetPDR -> D-Bus Sensor.Value',
      hops: [
        {
          id: 'pldm-eid-ready',
          repoId: 'dbus-sensors',
          actorLabel: 'mctpreactor',
          protocol: 'D-Bus MCTP',
          action: '端點就緒並取得 EID 後，xyz.openbmc_project.mctpreactor.service 與 D-Bus 介面通知 pldmd 有新的管理端點可開始探索。',
          payload:
            'Service: xyz.openbmc_project.mctpreactor\nDetected EID: 18 (Supported Types: Base=0x00, Platform=0x02)\nTrigger: pldmd terminus discovery',
        },
        {
          id: 'pldm-get-pdr',
          repoId: 'pldm',
          actorLabel: 'pldmd GetPDR',
          protocol: 'PLDM Type 0x02',
          action: 'pldmd 連續發送 GetPDR 直到 NextRecordHandle == 0，收集遠端裝置的 Numeric Sensor PDR、State Sensor PDR 與 Entity Association PDR。',
          payload:
            'Request: GetPDR (RecordHandle=0x00000000)\nResponse: PDR Type 2 (Numeric Sensor PDR)\n  SensorID: 1, EntityType: Processor, BaseUnit: DegreesC\n  Resolution/Offset + Thresholds (Warning/Critical)',
        },
        {
          id: 'pldm-dbus-publish',
          repoId: 'phosphor-objmgr',
          actorLabel: 'ObjectMapper',
          protocol: 'InterfacesAdded',
          action: 'pldmd 依 PDR 內容在 xyz.openbmc_project.PLDM 下建立感測器 D-Bus 物件，ObjectMapper 隨即收錄該路徑與介面。',
          payload:
            'Service: xyz.openbmc_project.PLDM\nPath: /xyz/openbmc_project/sensors/temperature/remote_cpu_temp\nInterfaces: Sensor.Value, Sensor.Threshold.Warning, OperationalStatus',
        },
        {
          id: 'pldm-upper-consume',
          repoId: 'bmcweb',
          actorLabel: 'bmcweb / swampd',
          protocol: 'D-Bus Sensor.Val',
          action: 'pldmd 透過 GetSensorReading 更新 D-Bus Value；bmcweb 與 swampd 透過 ObjectMapper 發現並直接讀取，無需感知底層是 MCTP 還是 hwmon。',
          payload:
            'GetSensorReading -> PresentReading = 54.0°C\nD-Bus Property Value = 54.0\nRedfish Reading = 54.0 Cel',
        },
      ],
    },
    crossRepoGraph: {
      involvedRepoIds: ['pldm', 'dbus-sensors', 'phosphor-dbus-interfaces', 'phosphor-objmgr', 'bmcweb', 'phosphor-pid-control'],
      edges: [
        {
          from: 'dbus-sensors',
          to: 'pldm',
          protocol: 'mctpreactor / D-Bus',
          summary: 'mctpreactor 發現 MCTP 裝置並提供端點資訊給上層探索',
        },
        {
          from: 'phosphor-dbus-interfaces',
          to: 'pldm',
          protocol: 'C++ Headers',
          summary: '提供 Sensor.Value、Threshold 與 StateSensor 等標準 D-Bus 介面定義',
        },
        {
          from: 'pldm',
          to: 'phosphor-objmgr',
          protocol: 'InterfacesAdded',
          summary: '將遠端 PDR 轉建的感測器物件註冊到全系統路由表',
        },
        {
          from: 'pldm',
          to: 'bmcweb',
          protocol: 'D-Bus Properties',
          summary: '讓 Redfish 無縫顯示來自遠端終端的溫度與狀態感測器',
        },
        {
          from: 'pldm',
          to: 'phosphor-pid-control',
          protocol: 'D-Bus Sensor.Value',
          summary: '允許 swampd 把遠端 PLDM 溫度納入風扇 PID 調速迴路',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'pldm',
          recipePath: 'meta-phosphor/recipes-phosphor/pldm/pldm_git.bb',
          artifacts: ['pldmd.service', 'pldmtool', 'DEPENDS: phosphor-dbus-interfaces'],
        },
        {
          repoId: 'dbus-sensors',
          recipePath: 'meta-phosphor/recipes-phosphor/sensors/dbus-sensors_git.bb',
          artifacts: ['xyz.openbmc_project.mctpreactor.service', 'PACKAGECONFIG[mctpreactor]'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.PLDM.PDR',
        'xyz.openbmc_project.Sensor.Value',
        'xyz.openbmc_project.Sensor.Threshold.Warning',
        'xyz.openbmc_project.Sensor.Threshold.Critical',
      ],
      annotatedSnippet: {
        title: 'dbus-sensors_git.bb（啟用 df-mctp 時自動加入 mctpreactor 服務）',
        sourcePath: 'meta-phosphor/recipes-phosphor/sensors/dbus-sensors_git.bb',
        lines: [
          { code: 'PACKAGECONFIG:append:df-mctp = "\\', note: '當系統啟用 MCTP 功能時自動追加 mctpreactor' },
          { code: '    mctpreactor \\', note: '負責在 D-Bus 上響應與管理 MCTP 端點狀態' },
          { code: 'PACKAGECONFIG[mctpreactor] = "-Dmctp=enabled, -Dmctp=disabled"', note: '對應 meson -Dmctp 編譯開關' },
          { code: "SYSTEMD_SERVICE:${PN} += \"${@bb.utils.contains('PACKAGECONFIG', 'mctpreactor', 'xyz.openbmc_project.mctpreactor.service', '', d)}\"", note: '安裝 xyz.openbmc_project.mctpreactor.service 單元' },
        ],
      },
      cliCommands: [
        {
          cmd: 'pldmtool platform GetPDR -m <EID> -d',
          purpose: '直接向目標 EID 查詢並印出該遠端裝置回報的 PDR 紀錄內容',
          sampleOutput: '{\n  "recordHandle": 1,\n  "PDRType": "Numeric Sensor PDR",\n  "sensorID": 1,\n  "baseUnit": 2\n}',
        },
        {
          cmd: 'busctl tree xyz.openbmc_project.PLDM',
          purpose: '查看 pldmd 已橋接掛載到 D-Bus 的 PDR 與感測器物件樹',
          sampleOutput: '└─ /xyz\n   └─ /xyz/openbmc_project\n      ├─ /xyz/openbmc_project/pldm\n      └─ /xyz/openbmc_project/sensors/...',
        },
      ],
    },
  },
  {
    id: 'ipmi-host-bridge',
    chapterId: 'ch7-pldm-ipmi',
    order: 3,
    title: '7.3 phosphor-host-ipmid 橋接 KCS / RMCP+',
    subtitle: 'kcsbridge、phosphor-net-ipmid 與 ipmid 如何共用動態函式庫與權限白名單',
    analogy: {
      title: '同一位海關檢查員（ipmid）看管兩條通道（KCS 內線與 RMCP+ 外線）',
      summary:
        'Host BIOS 透過主機板內部的 KCS 通道（kcsbridge）遞單，外部管理員則透過網路 UDP 623 的 RMCP+（phosphor-ipmi-net）連線進來。兩邊雖然走不同傳輸管道，最後都把 IPMI NetFn/Cmd 交給同一套共享處理外掛（libipmi20.so / libusercmds.so）檢查白名單並轉成 D-Bus 操作。',
    },
    coreIdea:
      'phosphor-host-ipmid（ipmid）是 OpenBMC 的 IPMI 2.0 訊息路由器與外掛載入器，將來自帶內硬體橋接（如 kcsbridge / btbridge）與帶外網路（phosphor-net-ipmid）的請求，經白名單檢查後轉譯為標準 D-Bus 呼叫。',
    whyDesignedThisWay:
      'IPMI 規範橫跨帶內（In-Band KCS/BT/SSIF）與帶外（Out-of-Band LAN RMCP+）兩種完全不同的通道，但指令語意（如 Get Device ID、Chassis Control、Get Sensor Reading）高度重疊。將硬體 I/O 拆給專用橋接器（phosphor-ipmi-kcs / bt / net），讓核心命令邏輯打包成共享庫（HOSTIPMI_PROVIDER_LIBRARY / NETIPMI_PROVIDER_LIBRARY）並搭配白名單（allowlist）與設定檔（phosphor-ipmi-config），就能避免重複實作並控管帶內安全邊界。',
    experiments: [
      {
        title: '追蹤 In-Band KCS 與 Out-of-Band RMCP+ 的匯流路徑',
        actionHint: '在工作台依序切換 Hop 1 到 Hop 4，對比兩條來源通道如何匯入 ipmid',
        observe: '注意 KCS 經由 /dev/ipmi-kcs3 與 kcsbridge 透過 D-Bus 進來，而 RMCP+ 則由 phosphor-ipmi-net@eth0 直接載入共享 provider library 並透過 PAM 認證。',
      },
      {
        title: '檢視 IPMI Whitelist 與安全開關',
        actionHint: '檢視下方 annotatedSnippet 與 phosphor-ipmi-config 的 channel_config.json / cipher_list.json',
        observe: '了解為何生產環境可透過 allowlist 限制 Host 端不可隨意呼叫高風險管理指令，甚至透過 phosphor-no-ipmi-rmcp.inc 關閉網路 RMCP+。',
      },
    ],
    callout: {
      kind: 'warning',
      title: '為何預設開機可能關閉 RMCP+ 或特定 IPMI 指令？',
      text: 'meta-phosphor 提供 conf/distro/include/phosphor-no-ipmi-rmcp.inc，當系統改以 Redfish 為主而停用網路 IPMI 時，會設定 phosphor-no-ipmi-rmcp 並將 pam-ipmi 列為 BAD_RECOMMENDATIONS；此外 phosphor-ipmi-host_git.bb 預設開啟 allowlist，未列在 whitelist.conf 的帶內指令會被直接拒絕。',
    },
    workbench: {
      kind: 'protocol-trace',
      protocolTitle: 'IPMI 2.0 KCS / RMCP+ 到 D-Bus 轉譯追蹤',
      requestLabel: 'IPMI Chassis Control / Sensor Reading (KCS & RMCP+)',
      hops: [
        {
          id: 'ipmi-transport-in',
          repoId: 'phosphor-host-ipmid',
          actorLabel: 'kcs / net-ipmid',
          protocol: 'KCS / RMCP+ 623',
          action: '帶內由 phosphor-ipmi-kcs@ipmi-kcs3.service 讀取硬體 KCS 暫存器；帶外由 phosphor-ipmi-net@eth0.service 處理 RMCP+ RAKP 認證與加密（cipher_list.json / pam-ipmi）。',
          payload:
            'In-Band: phosphor-ipmi-kcs@ipmi-kcs3.service -> kcsbridge\nOut-of-Band: phosphor-ipmi-net@eth0.socket -> phosphor-net-ipmid\nChannel Config: channel_config.json (Ch1=eth0, Ch15=ipmi_kcs3)',
        },
        {
          id: 'ipmi-router-whitelist',
          repoId: 'phosphor-host-ipmid',
          actorLabel: 'ipmid 路由器',
          protocol: 'Allowlist + .so',
          action: '核對 host-ipmid-whitelist.conf（PACKAGECONFIG[allowlist]）確認該 NetFn/Cmd 允許執行，並分派給載入的 provider library（libipmi20.so / libsysintfcmds.so / libusercmds.so）。',
          payload:
            'Service: phosphor-ipmi-host.service (BusName=xyz.openbmc_project.Control.Host)\nPlugins: libipmi20.so, libsysintfcmds.so, libusercmds.so\nAllowlist: -Dipmi-whitelist=enabled',
        },
        {
          id: 'ipmi-mapper-lookup',
          repoId: 'phosphor-objmgr',
          actorLabel: 'ObjectMapper',
          protocol: 'libmapper / YAML',
          action: '依據建置期合併的 sensor.yaml / fru_config.json 與執行期 ObjectMapper，將 IPMI Sensor Number 或狀態命令對應到目標 D-Bus 物件與服務。',
          payload:
            'Wait services: mapper-wait@-xyz-openbmc_project-control-host0-boot.service\nLookup target: /xyz/openbmc_project/state/host0 -> xyz.openbmc_project.State.Host0',
        },
        {
          id: 'ipmi-dbus-exec',
          repoId: 'phosphor-state-manager',
          actorLabel: 'D-Bus 後端服務',
          protocol: 'D-Bus Method/Prop',
          action: '向對應的 OpenBMC daemon 發起 D-Bus 操作（例如寫入 RequestedHostTransition 或讀取 Sensor.Value），並把結果封裝成 IPMI Completion Code 回覆。',
          payload:
            'D-Bus Call -> xyz.openbmc_project.State.Host.RequestedHostTransition\nIPMI Response: Completion Code 0x00 (Command Completed Normally)',
        },
      ],
    },
    crossRepoGraph: {
      involvedRepoIds: ['phosphor-host-ipmid', 'linux', 'phosphor-objmgr', 'phosphor-state-manager', 'dbus-sensors'],
      edges: [
        {
          from: 'linux',
          to: 'phosphor-host-ipmid',
          protocol: 'KCS / BT / IPMB char dev',
          summary: '透過 /dev/ipmi-kcs* 與 kcsbridge 傳遞來自 Host BIOS/OS 的帶內 IPMI 訊息',
        },
        {
          from: 'phosphor-host-ipmid',
          to: 'phosphor-objmgr',
          protocol: 'libmapper / mapper-wait',
          summary: '啟動前等待關鍵控制物件出現，執行期解析 D-Bus 物件擁有者',
        },
        {
          from: 'phosphor-host-ipmid',
          to: 'phosphor-state-manager',
          protocol: 'D-Bus Properties.Set',
          summary: '將 IPMI Chassis Power On/Off/Cycle 轉為 State.Host / State.Chassis 操作',
        },
        {
          from: 'phosphor-host-ipmid',
          to: 'dbus-sensors',
          protocol: 'D-Bus Sensor.Value',
          summary: '將 Sensor.Value 讀值換算成 IPMI SDR / Get Sensor Reading 回應',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'phosphor-host-ipmid',
          recipePath: 'meta-phosphor/recipes-phosphor/ipmi/phosphor-ipmi-host_git.bb',
          artifacts: ['phosphor-ipmi-host.service', 'ipmid', 'libipmi20.so', 'libsysintfcmds.so'],
        },
        {
          repoId: 'phosphor-host-ipmid',
          recipePath: 'meta-phosphor/recipes-phosphor/ipmi/phosphor-ipmi-kcs_git.bb',
          artifacts: ['phosphor-ipmi-kcs@ipmi-kcs3.service', 'kcsbridge'],
        },
        {
          repoId: 'phosphor-host-ipmid',
          recipePath: 'meta-phosphor/recipes-phosphor/ipmi/phosphor-ipmi-net_git.bb',
          artifacts: ['phosphor-ipmi-net@eth0.service', 'phosphor-ipmi-net@eth0.socket'],
        },
        {
          repoId: 'phosphor-host-ipmid',
          recipePath: 'meta-phosphor/recipes-phosphor/ipmi/phosphor-ipmi-config.bb',
          artifacts: ['channel_config.json', 'cipher_list.json', 'cs_privilege_levels.json'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.Control.Host',
        'org.openbmc.HostIpmi',
        'xyz.openbmc_project.Ipmi.Channel.Ipminet',
      ],
      annotatedSnippet: {
        title: 'phosphor-ipmi-host_git.bb（IPMI 白名單、預設功能與 provider 共享庫）',
        sourcePath: 'meta-phosphor/recipes-phosphor/ipmi/phosphor-ipmi-host_git.bb',
        lines: [
          { code: 'SYSTEMD_SERVICE:${PN} += "xyz.openbmc_project.Ipmi.Internal.SoftPowerOff.service phosphor-ipmi-host.service"', note: '註冊主機 IPMI 路由器與軟關機單元' },
          { code: 'PACKAGECONFIG[allowlist] = \'-Dwhitelist-conf="${WHITELIST_CONF}" -Dipmi-whitelist=enabled,-Dipmi-whitelist=disabled\'', note: '強制以白名單過濾帶內可執行的 IPMI 指令' },
          { code: 'HOSTIPMI_PROVIDER_LIBRARY += "libipmi20.so"', note: '提供核心 IPMI 2.0 指令實作給帶內 ipmid 載入' },
          { code: 'NETIPMI_PROVIDER_LIBRARY += "libipmi20.so"', note: '同一套指令處理邏輯同步複用給帶外 phosphor-net-ipmid' },
        ],
      },
      cliCommands: [
        {
          cmd: 'systemctl status phosphor-ipmi-host.service phosphor-ipmi-kcs@ipmi-kcs3.service',
          purpose: '檢查 IPMI 主路由器與 KCS 硬體橋接服務是否正常運作',
          sampleOutput: '● phosphor-ipmi-host.service - Phosphor Inband IPMI\n   Active: active (running) (ipmid)',
        },
        {
          cmd: 'ipmitool -I lanplus -C 17 -H <bmc-ip> -U root -P 0penBmc mc info',
          purpose: '使用 Cipher Suite 17（對應 cipher_list.json）透過 RMCP+ 測試帶外 IPMI 連線',
          sampleOutput: 'Device ID                 : 0\nFirmware Revision         : 2.14\nIPMI Version              : 2.0',
        },
      ],
    },
  },
  {
    id: 'pldm-vs-ipmi-coexistence',
    chapterId: 'ch7-pldm-ipmi',
    order: 4,
    title: '7.4 PLDM 與 IPMI 軟關機與協定共存',
    subtitle: '同一台 OpenBMC 上 pldmSoftPowerOff 與 IPMI SoftPowerOff 如何和平共處、不互搶',
    analogy: {
      title: '雙門鈴不重複按：看到電子門鈴就自動退讓的機械門鈴',
      summary:
        '當管理員下達 GracefulShutdown（軟關機）時，obmc-host-shutdown@0.target 會同時把 PLDM 與 IPMI 的軟關機服務都排進待辦清單。但 IPMI 的 SoftPowerOff 單元在啟動條件裡寫了一條禮貌規則：「只要系統裡裝了 pldmSoftPowerOff.service，我就直接跳過不執行」，確保一次關機只會用一種協定禮貌通知 Host。',
    },
    coreIdea:
      '在 OpenBMC 上，PLDM 與 IPMI 並非絕對互斥，而是分層共存：obmc-host-shutdown@0.target 會同時連結 pldmSoftPowerOff.service 與 xyz.openbmc_project.Ipmi.Internal.SoftPowerOff.service，但後者透過 systemd ConditionPathExists 自動讓位給 PLDM。',
    whyDesignedThisWay:
      '許多平台在過渡時期會同時保留 IPMI（供傳統帶內工具或帶外管理使用）與 PLDM over MCTP（供現代 Host 韌體與裝置溝通）。若兩者在收到 GracefulShutdown 時同時向 Host 發送軟關機通知，可能造成重複事件或時序競爭。透過 systemd 的聲明式條件（ConditionPathExists=!/lib/systemd/system/pldmSoftPowerOff.service），完全不需要修改 C++ 程式碼或維護複雜的 runtime 鎖，就能在有裝 PLDM 時優先走 PLDM，沒裝 PLDM 時無縫退回 IPMI。',
    experiments: [
      {
        title: '執行 GracefulShutdown 觀察軟關機 Target 鏈',
        actionHint: '在工作台點擊「GracefulShutdown」，觀察 HostState 變化與右側 systemd target 串聯清單',
        observe: '確認 obmc-host-shutdown@0.target 如何先呼叫 pldmSoftPowerOff.service 等待 Host OS 優雅關機，再執行 obmc-host-stop@0.target 與 obmc-chassis-poweroff@0.target。',
      },
      {
        title: '比較 ForceOff 與 GracefulShutdown 的差異',
        actionHint: '點選「ForceOff」與「GracefulShutdown」切換比較 activeTargets',
        observe: '注意 ForceOff 會直接跳過 pldmSoftPowerOff / IPMI SoftPowerOff 等待階段，立刻拉起 obmc-host-stop@0.target 切斷電源。',
      },
    ],
    callout: {
      kind: 'tip',
      title: '驗證目前系統到底走 PLDM 還是 IPMI 軟關機',
      text: '在實機上執行 systemctl show xyz.openbmc_project.Ipmi.Internal.SoftPowerOff.service -p ConditionResult 即可看出原因：當系統存在 /lib/systemd/system/pldmSoftPowerOff.service 時，systemd 會明確標記 ConditionPathExists failed 並跳過 IPMI SoftPowerOff。',
    },
    workbench: {
      kind: 'state-targets',
      initialHostState: 'Running',
      initialPowerPolicy: 'Restore',
    },
    crossRepoGraph: {
      involvedRepoIds: ['phosphor-state-manager', 'pldm', 'phosphor-host-ipmid', 'bmcweb'],
      edges: [
        {
          from: 'bmcweb',
          to: 'phosphor-state-manager',
          protocol: 'RequestedHostTransition',
          summary: 'Redfish GracefulShutdown 觸發 obmc-host-shutdown@0.target',
        },
        {
          from: 'phosphor-state-manager',
          to: 'pldm',
          protocol: 'obmc-host-shutdown@0.target.wants',
          summary: '優先啟動 pldmSoftPowerOff.service 透過 MCTP 通知 Host 關機',
        },
        {
          from: 'phosphor-state-manager',
          to: 'phosphor-host-ipmid',
          protocol: 'obmc-host-shutdown@0.target.requires',
          summary: '若系統未安裝 pldmSoftPowerOff.service，則由 phosphor-softpoweroff 透過 Host IPMI 通知關機',
        },
        {
          from: 'pldm',
          to: 'phosphor-host-ipmid',
          protocol: 'ConditionPathExists',
          summary: 'IPMI SoftPowerOff 偵測到 pldmSoftPowerOff.service 存在時自動退讓避免雙重通知',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'phosphor-host-ipmid',
          recipePath: 'meta-phosphor/recipes-phosphor/ipmi/phosphor-ipmi-host/xyz.openbmc_project.Ipmi.Internal.SoftPowerOff.service',
          artifacts: ['phosphor-softpoweroff', 'ConditionPathExists=!/lib/systemd/system/pldmSoftPowerOff.service'],
        },
        {
          repoId: 'pldm',
          recipePath: 'meta-phosphor/recipes-phosphor/pldm/pldm_git.bb',
          artifacts: ['pldmSoftPowerOff.service', 'obmc-host-shutdown@0.target.wants/pldmSoftPowerOff.service'],
        },
        {
          repoId: 'phosphor-state-manager',
          recipePath: 'meta-phosphor/recipes-phosphor/state/phosphor-state-manager-systemd-links.inc',
          artifacts: ['obmc-host-shutdown@.target', 'obmc-host-graceful-quiesce@.target.wants/pldmSoftPowerOff.service'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.State.Host',
        'xyz.openbmc_project.Ipmi.Internal.SoftPowerOff',
        'xyz.openbmc_project.PLDM.Event',
      ],
      annotatedSnippet: {
        title: 'xyz.openbmc_project.Ipmi.Internal.SoftPowerOff.service（偵測 PLDM 存在即自動退讓）',
        sourcePath: 'meta-phosphor/recipes-phosphor/ipmi/phosphor-ipmi-host/xyz.openbmc_project.Ipmi.Internal.SoftPowerOff.service',
        lines: [
          { code: 'Wants=obmc-host-stop-pre@0.target', note: '必須在真正斷電前階段（stop-pre）完成軟關機握手' },
          { code: 'Before=obmc-host-stop-pre@0.target', note: '確保 Host OS 有機會先卸載檔案系統' },
          { code: 'ConditionPathExists=!/run/openbmc/host@0-request', note: '若本次關機原本就是由 Host 主動發起，不再反向通知' },
          { code: 'ConditionPathExists=!/lib/systemd/system/pldmSoftPowerOff.service', note: '關鍵共存機制：若系統已啟用 PLDM 軟關機，IPMI 自動退讓跳過' },
          { code: 'ExecStart=/usr/bin/env phosphor-softpoweroff', note: '僅在無 PLDM 時透過 Host IPMI 送出 SMS_ATN 軟關機請求' },
        ],
      },
      cliCommands: [
        {
          cmd: 'systemctl list-dependencies obmc-host-shutdown@0.target',
          purpose: '檢查 Host 軟關機目標實際串聯了哪些 PLDM / IPMI 服務與斷電單元',
          sampleOutput: 'obmc-host-shutdown@0.target\n● ├─pldmSoftPowerOff.service\n● ├─obmc-host-stop@0.target\n● └─obmc-chassis-poweroff@0.target',
        },
        {
          cmd: 'systemctl status xyz.openbmc_project.Ipmi.Internal.SoftPowerOff.service',
          purpose: '觀察在 PLDM 共存環境下 systemd 如何自動略過 IPMI SoftPowerOff',
          sampleOutput: 'Loaded: loaded (...)\nActive: inactive (dead)\nCondition: start condition unmet (ConditionPathExists=!/lib/systemd/system/pldmSoftPowerOff.service)',
        },
      ],
    },
  },
];
