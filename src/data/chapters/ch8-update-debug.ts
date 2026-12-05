import type { LessonSpec } from '../../types/curriculum';

export const CH8_LESSONS: LessonSpec[] = [
  {
    id: 'software-version-and-upload',
    chapterId: 'ch8-update-debug',
    order: 1,
    title: '8.1 Software.Version 清冊、下載與驗簽',
    subtitle: 'phosphor-bmc-code-mgmt 如何管理韌體版本、接收映像與驗證 RSA-SHA256 簽章',
    analogy: {
      title: '海關櫃檯：先登記身分，再驗防偽鋼印',
      summary:
        '任何新韌體包裹（tarball）送進 BMC 時，先由版本管理員登記在清冊上，接著必須通過 /etc/activationdata/ 裡的公鑰驗簽，確認不是被竄改或損毀的檔案，才放行進入燒錄程序。',
    },
    coreIdea:
      'openbmc/phosphor-bmc-code-mgmt（recipe 名稱 phosphor-software-manager）透過 Version、Download 與 Image Updater 服務，統一管理 BMC、BIOS 與周邊韌體的生命週期。',
    whyDesignedThisWay:
      '將版本清冊（Version）、遠端抓取（Download）與驗簽（verify_signature）拆成標準 D-Bus 介面後，不論映像是透過 Redfish、PLDM 還是 USB 送進來，都能共用同一套安全驗證與狀態回報機制。',
    experiments: [
      {
        title: '模擬簽章驗證開關',
        actionHint: '在工作台切換驗簽設定或觀察上傳階段（Upload -> Verify）的狀態變化',
        observe: '確認只有通過 RSA-SHA256 公鑰驗證的映像才會進入 Ready 並允許 Activation。',
      },
      {
        title: '比較 Immediate 與 OnReset 套用策略',
        actionHint: '切換 ApplyTime（Immediate vs. OnReset）並執行一次更新流程',
        observe: '觀察 Immediate 會在燒錄與切換 bootside 後自動觸發 BMC 重開機，而 OnReset 則保留新映像待下次重啟生效。',
      },
    ],
    callout: {
      kind: 'warning',
      title: '正式機務必替換預設簽章金鑰',
      text: '上游 phosphor-image-signing.bb 預設使用 OpenBMC.priv 測試金鑰（INSECURE_KEY）；正式產品建置時應透過 SIGNING_PUBLIC_KEY 注入正式公鑰，將 publickey 與 hashfunc 安裝到 /etc/activationdata/。',
    },
    workbench: {
      kind: 'fw-update',
      initialActiveSide: 'a',
      defaultApplyTime: 'Immediate',
      showSignatureToggle: true,
    },
    crossRepoGraph: {
      involvedRepoIds: ['bmcweb', 'pldm', 'phosphor-bmc-code-mgmt', 'phosphor-logging'],
      edges: [
        {
          from: 'bmcweb',
          to: 'phosphor-bmc-code-mgmt',
          protocol: 'D-Bus Software.*',
          summary: 'Redfish UpdateService 上傳映像並設定 RequestedActivation',
        },
        {
          from: 'pldm',
          to: 'phosphor-bmc-code-mgmt',
          protocol: 'D-Bus Software.*',
          summary: 'PLDM Firmware Update 流程對接 Software.Version 與 Activation 狀態',
        },
        {
          from: 'phosphor-bmc-code-mgmt',
          to: 'phosphor-logging',
          protocol: 'D-Bus Logging.Create',
          summary: '映像驗簽失敗或下載錯誤時寫入結構化事件日誌',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'phosphor-bmc-code-mgmt',
          recipePath: 'meta-phosphor/recipes-phosphor/flash/phosphor-software-manager_git.bb',
          artifacts: [
            'phosphor-version-software-manager',
            'phosphor-download-manager',
            'xyz.openbmc_project.Software.Manager.service',
            'xyz.openbmc_project.Software.Download.service',
          ],
        },
        {
          repoId: 'phosphor-bmc-code-mgmt',
          recipePath: 'meta-phosphor/recipes-phosphor/flash/phosphor-image-signing.bb',
          artifacts: ['/etc/activationdata/<key>/publickey', '/etc/activationdata/<key>/hashfunc'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.Software.Version',
        'xyz.openbmc_project.Software.Activation',
        'xyz.openbmc_project.Software.ApplyTime',
      ],
      annotatedSnippet: {
        title: 'phosphor-image-signing.bb（映像驗簽公鑰與雜湊設定）',
        sourcePath: 'meta-phosphor/recipes-phosphor/flash/phosphor-image-signing.bb',
        lines: [
          { code: 'echo HashType=RSA-SHA256 > "${UNPACKDIR}/hashfunc"', note: '指定 MANIFEST 與映像檔使用 RSA-SHA256 驗簽' },
          { code: 'install -m 644 ${UNPACKDIR}/publickey ${idir}', note: '將公鑰安裝至 /etc/activationdata/<key_type>/' },
          { code: 'FILES:${PN} += "${sysconfdir}/activationdata/"', note: '供 phosphor-image-updater 執行期讀取驗證' },
        ],
      },
      cliCommands: [
        {
          cmd: 'busctl tree xyz.openbmc_project.Software.BMC.Updater',
          purpose: '查看目前 BMC 內已登記的所有軟體版本物件與 Activation 狀態',
          sampleOutput: '└─/xyz\n  └─/xyz/openbmc_project\n    └─/xyz/openbmc_project/software\n      └─/xyz/openbmc_project/software/4a8c12f0',
        },
        {
          cmd: 'ls -la /etc/activationdata/*/',
          purpose: '確認系統內啟用驗簽時所使用的公鑰與 hashfunc 設定',
          sampleOutput: 'publickey\nhashfunc (HashType=RSA-SHA256)',
        },
      ],
    },
  },
  {
    id: 'dual-image-flash-activation',
    chapterId: 'ch8-update-debug',
    order: 2,
    title: '8.2 obmc-flash-* 寫入備用分區與 bootside 切換',
    subtitle: '雙映像更新如何寫入備用分區並透過 U-Boot 環境變數無縫切換開機槽位',
    analogy: {
      title: 'A/B 雙跑道機場：降落前先鋪好另一條跑道',
      summary:
        'BMC 正在 A 分區（rofs-a）跑的時候，更新程式絕不覆蓋腳下的跑道，而是把新系統寫進備用的 B 分區（rofs-b），寫完再請 fw_setenv 把路標改成 bootside=b，重開機後就能安全切換；若新跑道有問題，U-Boot 還能退回原跑道。',
    },
    coreIdea:
      'phosphor-image-updater 透過 obmc-flash-bmc 與平台專屬的 systemd service 將新映像寫入備用分區，再呼叫 fw_setenv 修改 U-Boot bootside，最後請 phosphor-state-manager 重啟 BMC。',
    whyDesignedThisWay:
      '如果直接覆寫正在掛載的 rootfs，更新到一半斷電會立刻變磚。雙映像架構（eMMC mmc_layout 或 UBI ubifs_layout）把「寫入檔案」與「切換開機指標」解耦，確保任何時候都有一顆完整可開機的系統。',
    experiments: [
      {
        title: '執行完整 A/B 雙槽位更新',
        actionHint: '在工作台點擊「開始更新」並觀察從 Side A 燒錄到 Side B 的每一步',
        observe: '追蹤封包依序經過 bmcweb -> phosphor-image-updater -> 寫入 rofs-b -> fw_setenv bootside=b -> 重開機啟用。',
      },
      {
        title: '切換回滾（Side Switch）',
        actionHint: '在完成一次更新後，再次發起更新觀察目標分區如何自動反向選擇 rofs-a',
        observe: '確認 updater 永遠只寫入「非當前作用中」的備用分區。',
      },
    ],
    callout: {
      kind: 'tip',
      title: 'eMMC 與 SPI-NOR UBI 的 service 差異',
      text: '在 phosphor-software-manager-mmc.bbclass 中使用 obmc-flash-mmc@.service 與 obmc-flash-mmc-setprimary@.service；而在 UBI NOR 平台（-ubi-fs.bbclass）則使用 obmc-flash-bmc-ubiro@.service 與 obmc-flash-bmc-updateubootvars@.service。',
    },
    workbench: {
      kind: 'fw-update',
      initialActiveSide: 'a',
      defaultApplyTime: 'Immediate',
      showSignatureToggle: true,
    },
    crossRepoGraph: {
      involvedRepoIds: ['bmcweb', 'phosphor-bmc-code-mgmt', 'linux', 'u-boot', 'phosphor-state-manager'],
      edges: [
        {
          from: 'bmcweb',
          to: 'phosphor-bmc-code-mgmt',
          protocol: 'D-Bus Activation',
          summary: '上傳後設定 RequestedActivation=Active 啟動燒錄',
        },
        {
          from: 'phosphor-bmc-code-mgmt',
          to: 'linux',
          protocol: 'MTD / MMC block device',
          summary: 'obmc-flash-* service 將映像寫入 /dev/mmcblk0p* 或 /dev/mtd* 備用分區',
        },
        {
          from: 'phosphor-bmc-code-mgmt',
          to: 'u-boot',
          protocol: 'fw_setenv (/etc/fw_env.config)',
          summary: '寫入完成後更新 U-Boot 環境變數 bootside 切換主要開機分區',
        },
        {
          from: 'phosphor-bmc-code-mgmt',
          to: 'phosphor-state-manager',
          protocol: 'D-Bus State.BMC',
          summary: 'ApplyTime 為 Immediate 時請求 RequestedBMCTransition=Reboot',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'phosphor-bmc-code-mgmt',
          recipePath: 'meta-phosphor/classes/phosphor-software-manager-mmc.bbclass',
          artifacts: ['obmc-flash-mmc@.service', 'obmc-flash-mmc-setprimary@.service', 'obmc-flash-mmc-mirroruboot.service'],
        },
        {
          repoId: 'phosphor-bmc-code-mgmt',
          recipePath: 'meta-phosphor/classes/phosphor-software-manager-ubi-fs.bbclass',
          artifacts: ['obmc-flash-bmc-ubiro@.service', 'obmc-flash-bmc-updateubootvars@.service'],
        },
        {
          repoId: 'u-boot',
          recipePath: 'meta-aspeed/recipes-bsp/u-boot/u-boot-fw-utils-aspeed-sdk_2019.04.bb',
          artifacts: ['fw_printenv', 'fw_setenv', '/etc/fw_env.config'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.Software.Activation',
        'xyz.openbmc_project.Software.ActivationProgress',
        'xyz.openbmc_project.State.BMC',
      ],
      annotatedSnippet: {
        title: 'phosphor-software-manager-mmc.bbclass（eMMC 雙映像燒錄與切換 service）',
        sourcePath: 'meta-phosphor/classes/phosphor-software-manager-mmc.bbclass',
        lines: [
          { code: 'PACKAGECONFIG:append = " mmc_layout"', note: '啟用 eMMC 雙映像分區（rofs-a / rofs-b）燒錄模式' },
          { code: '-Dactive-bmc-max-allowed=2', note: '允許同時保留兩份作用中/備用 BMC 映像' },
          { code: 'obmc-flash-mmc@.service', note: '負責解壓並寫入對應的 eMMC 備用分區' },
          { code: 'obmc-flash-mmc-setprimary@.service', note: '透過 U-Boot env 切換下次開機的 primary 分區' },
        ],
      },
      cliCommands: [
        {
          cmd: 'fw_printenv bootside',
          purpose: '確認目前 U-Boot 設定下一次開機要載入哪一側（a 或 b）',
          sampleOutput: 'bootside=b',
        },
        {
          cmd: 'journalctl -u xyz.openbmc_project.Software.BMC.Updater.service',
          purpose: '追蹤映像解壓、驗簽、obmc-flash 與切換 bootside 的完整執行紀錄',
          sampleOutput: 'phosphor-image-updater[520]: Activation completed -> triggering BMC reboot',
        },
      ],
    },
  },
  {
    id: 'end-to-end-thermal-debug',
    chapterId: 'ch8-update-debug',
    order: 3,
    title: '8.3 端對端除錯：風扇飆轉回推感測鏈',
    subtitle: '當機櫃風扇突然 100% 全速運轉，如何沿著 sysfs -> D-Bus -> swampd 逐層定位',
    analogy: {
      title: '順著水錶查漏水：從終端水龍頭往上游水塔回推',
      summary:
        '風扇飆轉通常不是風扇壞了，而是上游某顆溫度讀值遺失或超過門檻，導致 PID 控制器啟動保護機制（Failsafe PWM）。只要從 swampd 往回查 Sensor.Value、EntityManager 與 hwmon sysfs，就能在兩分鐘內抓出斷點。',
    },
    coreIdea:
      'OpenBMC 的熱控故障排除遵循「由上而下縮小範圍、由下而上驗證硬體」的原則：先確認 swampd 是否進入 Failsafe，再檢查 D-Bus Sensor.Value 是否存在，最後核對 hwmon sysfs。',
    whyDesignedThisWay:
      '把硬體讀取（linux）、組態探測（entity-manager）、數值發布（dbus-sensors）與控制迴圈（phosphor-pid-control）分層解耦後，每一層都有對應的 CLI 與日誌邊界，不會因為單一腳本出錯而無從下手。',
    experiments: [
      {
        title: '重現 FRU 遺失引發的 Failsafe 飆轉',
        actionHint: '在工作台將「FRU EEPROM 在位」關閉，並觀察 PWM 輸出',
        observe: '確認 EntityManager 移除感測器組態後，dbus-sensors 停止發布溫度，swampd 隨即進入 Failsafe 並把風扇拉到高轉速。',
      },
      {
        title: '模擬溫度突破 Critical High 門檻',
        actionHint: '開啟 FRU 後將溫度滑桿拉高超過 Critical 門檻',
        observe: '觀察 Sensor.Threshold.Critical 觸發警報且 PWM 同步攀升。',
      },
    ],
    callout: {
      kind: 'tip',
      title: '四步快速定位口訣',
      text: '1) journalctl -u phosphor-pid-control 看是否 Failsafe；2) busctl tree 查 Sensor.Value 是否還在；3) journalctl -u xyz.openbmc_project.EntityManager 看 probe 是否通過；4) ls /sys/class/hwmon/ 確認 kernel 驅動是否存活。',
    },
    workbench: {
      kind: 'sensor-pid',
      defaultTempC: 68,
      warningHighC: 60,
      criticalHighC: 75,
      targetTempC: 45,
      fruPresent: false,
    },
    crossRepoGraph: {
      involvedRepoIds: ['linux', 'entity-manager', 'dbus-sensors', 'phosphor-pid-control', 'phosphor-logging'],
      edges: [
        {
          from: 'linux',
          to: 'dbus-sensors',
          protocol: 'hwmon sysfs',
          summary: '若 I2C 斷線或驅動未掛載，sysfs 讀值會回傳 ENXIO/ENOENT',
        },
        {
          from: 'entity-manager',
          to: 'dbus-sensors',
          protocol: 'D-Bus Configuration',
          summary: '若 FRU probe 失敗，dbus-sensors 不會建立對應感測器實例',
        },
        {
          from: 'dbus-sensors',
          to: 'phosphor-pid-control',
          protocol: 'D-Bus Sensor.Value',
          summary: '感測器遺失或 Functional=false 時，swampd 啟動 Failsafe PWM',
        },
        {
          from: 'dbus-sensors',
          to: 'phosphor-logging',
          protocol: 'D-Bus Logging.Create',
          summary: '超過 Critical 門檻或感測器失效時寫入異常事件',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'phosphor-pid-control',
          recipePath: 'meta-phosphor/recipes-phosphor/fans/phosphor-pid-control_git.bb',
          artifacts: ['phosphor-pid-control.service', '/usr/bin/swampd', '/usr/bin/setsensor'],
        },
        {
          repoId: 'dbus-sensors',
          recipePath: 'meta-phosphor/recipes-phosphor/sensors/dbus-sensors_git.bb',
          artifacts: ['xyz.openbmc_project.hwmontempsensor.service', 'xyz.openbmc_project.fansensor.service'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.Sensor.Value',
        'xyz.openbmc_project.Sensor.Threshold.Critical',
        'xyz.openbmc_project.Control.FanPwm',
      ],
      annotatedSnippet: {
        title: 'phosphor-pid-control_git.bb（熱控服務與依賴邊界）',
        sourcePath: 'meta-phosphor/recipes-phosphor/fans/phosphor-pid-control_git.bb',
        lines: [
          { code: 'SYSTEMD_SERVICE:${PN} = "phosphor-pid-control.service"', note: '執行 /usr/bin/swampd 主控制迴圈' },
          { code: 'DEPENDS += "sdbusplus"', note: '透過 D-Bus 訂閱各感測器數值與 EntityManager 設定' },
          { code: 'DEPENDS += "phosphor-dbus-interfaces"', note: '使用標準 Sensor.Value 與 Control.FanPwm 介面' },
          { code: 'DEPENDS += "phosphor-logging"', note: '發生熱控異常或切換 Failsafe 時記錄日誌' },
        ],
      },
      cliCommands: [
        {
          cmd: 'journalctl -u phosphor-pid-control --since "5 min ago"',
          purpose: '檢查 swampd 是否因為缺少感測器而進入 Failsafe 模式',
          sampleOutput: 'swampd[610]: Zone 0 entering failsafe mode -> setting PWM to 100%',
        },
        {
          cmd: 'busctl introspect xyz.openbmc_project.HwmonTempSensor /xyz/openbmc_project/sensors/temperature/Inlet_Temp',
          purpose: '確認特定溫度感測器的 Value、Functional 與 CriticalAlarmHigh 屬性',
          sampleOutput: '.Value = 42.5\n.Functional = true\n.CriticalAlarmHigh = false',
        },
      ],
    },
  },
  {
    id: 'end-to-end-boot-failure-debug',
    chapterId: 'ch8-update-debug',
    order: 4,
    title: '8.4 端對端除錯：開機失敗回推狀態與 PLDM',
    subtitle: '當遠端觸發 Host 開機卻卡在 Quiesced，如何串聯 Redfish、systemd 與 PLDM 追蹤',
    analogy: {
      title: '航空飛航紀錄器：沿著指令與回報訊號還原現場',
      summary:
        '從外部按下一顆 Redfish Reset 按鈕開始，請求會經過 bmcweb、State.Host、systemd target，最後透過 AF_MCTP / PLDM 與主機交握。只要在每個交界點對照狀態與日誌，就能分清是供電失敗、target 超時還是主機端無回應。',
    },
    coreIdea:
      '開機失敗除錯的核心是沿著「bmcweb -> phosphor-state-manager -> systemd target -> pldmd / AF_MCTP -> phosphor-logging」逐跳核對，定位卡在哪一個狀態轉換或協定交握。',
    whyDesignedThisWay:
      '每一層都把狀態暴露在 D-Bus 與 systemd journal 中，並由 phosphor-systemd-target-monitor 與 phosphor-logging 留下紀錄，讓工程師不必猜測黑盒內的步驟。',
    experiments: [
      {
        title: '單步追蹤開機失敗與 Quiesce 轉向',
        actionHint: '在工作台點選「下一步」逐步追蹤從 Redfish Reset 到 Target Monitor 觸發 Quiesce 的封包與事件',
        observe: '觀察哪一跳發生失敗（例如電源或 Host 交握超時），以及最終如何被 phosphor-logging 記為錯誤事件。',
      },
      {
        title: '對照 PLDM MCTP 端點連通性',
        actionHint: '點選 PLDM / AF_MCTP 節點檢視端點 EID 與指令載荷',
        observe: '了解當 pldmd 收不到遠端 EID 回應時，軟關機或狀態回報會如何反映回 State Manager。',
      },
    ],
    callout: {
      kind: 'warning',
      title: '先查狀態與 Target，再查協定層',
      text: '遇到 Host 無法開機時，先跑 obmcutil state 與 systemctl --failed；若卡在 obmc-host-* target 或出現 Quiesced，再順著 journalctl -u pldmd 與 mctp link 檢查 Host 通訊是否暢通。',
    },
    workbench: {
      kind: 'protocol-trace',
      protocolTitle: 'Host 開機失敗端對端追蹤鏈',
      requestLabel: 'POST /redfish/v1/Systems/system/Actions/ComputerSystem.Reset',
      hops: [
        {
          id: 'hop-bmcweb',
          repoId: 'bmcweb',
          actorLabel: 'bmcweb (Redfish)',
          protocol: 'HTTPS -> D-Bus',
          action: '將 Reset On 轉寫為 State.Host0 的 RequestedHostTransition',
          payload: 'RequestedHostTransition = "xyz.openbmc_project.State.Host.Transition.On"',
        },
        {
          id: 'hop-state',
          repoId: 'phosphor-state-manager',
          actorLabel: 'phosphor-host-state-manager',
          protocol: 'D-Bus -> systemd',
          action: '拉起 obmc-host-start@0.target 與 obmc-chassis-poweron@0.target',
          payload: 'StartUnit("obmc-host-start@0.target", "replace")',
        },
        {
          id: 'hop-pldm',
          repoId: 'pldm',
          actorLabel: 'pldmd (AF_MCTP)',
          protocol: 'PLDM / MCTP',
          action: '透過 AF_MCTP 監聽或發送 Host 狀態 / 軟關機交握封包',
          payload: 'AF_MCTP socket -> EID timeout / no response -> target monitor fallback',
        },
        {
          id: 'hop-quiesce',
          repoId: 'phosphor-state-manager',
          actorLabel: 'systemd-target-monitor',
          protocol: 'systemd -> Quiesce',
          action: '偵測到開機 target 失敗或逾時，轉入 obmc-host-quiesce@0.target',
          payload: 'CurrentHostState = "xyz.openbmc_project.State.Host.HostState.Quiesced"',
        },
        {
          id: 'hop-logging',
          repoId: 'phosphor-logging',
          actorLabel: 'phosphor-log-manager',
          protocol: 'D-Bus Logging.Create',
          action: '記錄結構化開機失敗事件供 Redfish LogServices 查詢',
          payload: 'xyz.openbmc_project.State.Error.HostTimeout (Severity: Error)',
        },
      ],
    },
    crossRepoGraph: {
      involvedRepoIds: ['bmcweb', 'phosphor-state-manager', 'pldm', 'linux', 'phosphor-logging'],
      edges: [
        {
          from: 'bmcweb',
          to: 'phosphor-state-manager',
          protocol: 'D-Bus State.Host',
          summary: '下達開機或重啟請求並讀取 CurrentHostState',
        },
        {
          from: 'phosphor-state-manager',
          to: 'pldm',
          protocol: 'systemd / D-Bus',
          summary: '開機交握或軟關機階段與 pldmd 協作確認主機回應',
        },
        {
          from: 'pldm',
          to: 'linux',
          protocol: 'AF_MCTP socket',
          summary: '依賴核心 MCTP I2C/I3C/USB 傳輸層收發封包',
        },
        {
          from: 'phosphor-state-manager',
          to: 'phosphor-logging',
          protocol: 'D-Bus Logging.Create',
          summary: 'Target 失敗進入 Quiesce 時寫入錯誤日誌',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'phosphor-state-manager',
          recipePath: 'meta-phosphor/recipes-phosphor/state/phosphor-state-manager_git.bb',
          artifacts: [
            'phosphor-systemd-target-monitor.service',
            'xyz.openbmc_project.State.Host@.service',
            'obmc-host-quiesce@.target',
          ],
        },
        {
          repoId: 'pldm',
          recipePath: 'meta-phosphor/recipes-phosphor/pldm/pldm_git.bb',
          artifacts: ['pldmd.service', 'pldmSoftPowerOff.service', 'pldmtool'],
        },
        {
          repoId: 'phosphor-logging',
          recipePath: 'meta-phosphor/recipes-phosphor/logging/phosphor-logging_git.bb',
          artifacts: ['phosphor-log-manager', 'xyz.openbmc_project.Logging.service'],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.State.Host',
        'xyz.openbmc_project.Logging.Entry',
        'xyz.openbmc_project.PLDM',
      ],
      annotatedSnippet: {
        title: 'phosphor-state-manager_git.bb（Target 監控與錯誤隔離設定）',
        sourcePath: 'meta-phosphor/recipes-phosphor/state/phosphor-state-manager_git.bb',
        lines: [
          { code: 'SYSTEMD_SERVICE:${PN}-systemd-target-monitor += "phosphor-systemd-target-monitor.service"', note: '監控關鍵 systemd target 與服務是否失敗或逾時' },
          { code: 'HOST_ERROR_TARGETS = "timeout"', note: 'Host watchdog timeout 時觸發錯誤處理目標' },
          { code: 'QUIESCE_TMPL = "obmc-host-quiesce@.target"', note: '發生異常時把 Host 拉進 Quiesce 隔離狀態' },
        ],
      },
      cliCommands: [
        {
          cmd: 'systemctl --failed && obmcutil state',
          purpose: '先找出失敗的 systemd unit 與目前三層狀態是否卡在 Quiesced',
          sampleOutput: '● obmc-power-start@0.service loaded failed failed\nCurrentHostState : xyz.openbmc_project.State.Host.HostState.Quiesced',
        },
        {
          cmd: 'journalctl -u phosphor-systemd-target-monitor -u pldmd -u xyz.openbmc_project.Logging.service --since "5 min ago"',
          purpose: '同步比對 target monitor、PLDM 與日誌服務的時間軸',
          sampleOutput: 'phosphor-systemd-target-monitor[480]: Target obmc-host-start@0.target failed -> logging error',
        },
      ],
    },
  },
];
