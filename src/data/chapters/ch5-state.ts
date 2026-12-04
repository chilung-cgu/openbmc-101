import type { LessonSpec } from '../../types/curriculum';

export const CH5_LESSONS: LessonSpec[] = [
  {
    id: 'bmc-chassis-host-states',
    chapterId: 'ch5-state',
    order: 1,
    title: '5.1 三層狀態模型：BMC / Chassis / Host',
    subtitle: 'phosphor-state-manager 如何把管理控制器、機箱供電與主機開機狀態拆開管理',
    analogy: {
      title: '大樓總電源、電梯機房與住戶大門的三道獨立開關',
      summary:
        'BMC 自己是一顆永遠先醒來的管理晶片（大樓管理員），Chassis 控制主機板的供電閘刀（總電箱），Host 則代表主機 CPU 是否真的跑起作業系統（住戶進門開工）。三層分開，BMC 才能在主機斷電時依然在線管理。',
    },
    coreIdea:
      'openbmc/phosphor-state-manager 將系統生命週期拆成 BMC、Chassis、Host 三組獨立的 D-Bus 狀態機，避免單一狀態混雜電源與作業系統語意。',
    whyDesignedThisWay:
      '伺服器在「機箱剛通電但主機還沒開機」、「BMC 重開機但 Host 持續運行」或「Host 當機但機箱仍有電」時，需要各自追蹤狀態與允許轉換條件（例如 only-allow-boot-when-bmc-ready），才不會誤切電源或漏判開機失敗。',
    experiments: [
      {
        title: '觀察三層狀態的獨立轉換',
        actionHint: '在工作台將 Host 從 Off 切換為 Running，並觀察 Chassis 與 BMC 狀態 pod',
        observe: '確認 Host 啟動前會先驅動 Chassis 供電（obmc-chassis-poweron@0.target），而 BMC 始終維持 Ready。',
      },
      {
        title: '切換 Chassis 電源政策與 Host 狀態',
        actionHint: '切換 Initial Power Policy（AlwaysOn / AlwaysOff / Restore）並觸發重置',
        observe: '觀察三層狀態 pod 如何依政策決定是否自動上電。',
      },
    ],
    callout: {
      kind: 'tip',
      title: '多實例（@0）命名慣例',
      text: 'Recipe 中常見 xyz.openbmc_project.State.Chassis@.service 與 xyz.openbmc_project.State.Host@.service，@ 後的數字對應 OBMC_CHASSIS_INSTANCES / OBMC_HOST_INSTANCES（單主機通常為 0）。',
    },
    workbench: {
      kind: 'state-targets',
      initialHostState: 'Off',
      initialPowerPolicy: 'Restore',
    },
    crossRepoGraph: {
      involvedRepoIds: ['bmcweb', 'phosphor-host-ipmid', 'phosphor-state-manager', 'linux', 'phosphor-logging'],
      edges: [
        {
          from: 'bmcweb',
          to: 'phosphor-state-manager',
          protocol: 'D-Bus Properties',
          summary: 'Redfish ComputerSystem.Reset 寫入 RequestedHostTransition 觸發開關機',
        },
        {
          from: 'phosphor-host-ipmid',
          to: 'phosphor-state-manager',
          protocol: 'D-Bus Properties',
          summary: 'IPMI Chassis Control 命令轉為 RequestedPowerTransition / HostTransition',
        },
        {
          from: 'phosphor-state-manager',
          to: 'linux',
          protocol: 'libgpiod / gpioplus',
          summary: '透過 phosphor-host-condition-gpio 與電源控制腳位讀寫主機狀態 GPIO',
        },
        {
          from: 'phosphor-state-manager',
          to: 'phosphor-logging',
          protocol: 'D-Bus Logging.Create',
          summary: 'Chassis 上電或狀態異常時建立事件日誌',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'phosphor-state-manager',
          recipePath: 'meta-phosphor/recipes-phosphor/state/phosphor-state-manager_git.bb',
          artifacts: [
            'xyz.openbmc_project.State.BMC.service',
            'xyz.openbmc_project.State.Chassis@.service',
            'xyz.openbmc_project.State.Host@.service',
            'obmcutil',
          ],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.State.BMC',
        'xyz.openbmc_project.State.Chassis',
        'xyz.openbmc_project.State.Host',
        'xyz.openbmc_project.State.Hypervisor',
      ],
      annotatedSnippet: {
        title: 'phosphor-state-manager_git.bb（三層服務與預設安全策略）',
        sourcePath: 'meta-phosphor/recipes-phosphor/state/phosphor-state-manager_git.bb',
        lines: [
          { code: 'DBUS_SERVICE:${PN}-bmc += "xyz.openbmc_project.State.BMC.service"', note: '發布 BMC Ready/NotReady 狀態服務' },
          { code: 'DBUS_SERVICE:${PN}-chassis += "xyz.openbmc_project.State.Chassis@.service"', note: '管理機箱電源 On/Off 狀態機' },
          { code: 'DBUS_SERVICE:${PN}-host += "xyz.openbmc_project.State.Host@.service"', note: '管理主機 Running/Off/Quiesced 狀態機' },
          { code: 'PACKAGECONFIG[only-allow-boot-when-bmc-ready] = "-Donly-allow-boot-when-bmc-ready=true,..."', note: '預設要求 BMC 就緒後才允許 Host 開機' },
        ],
      },
      cliCommands: [
        {
          cmd: 'obmcutil state',
          purpose: '一次查看 BMC、Chassis 與 Host 三層目前狀態',
          sampleOutput:
            'CurrentBMCState     : xyz.openbmc_project.State.BMC.BMCState.Ready\nCurrentPowerState   : xyz.openbmc_project.State.Chassis.PowerState.On\nCurrentHostState    : xyz.openbmc_project.State.Host.HostState.Running',
        },
        {
          cmd: 'busctl get-property xyz.openbmc_project.State.Host0 /xyz/openbmc_project/state/host0 xyz.openbmc_project.State.Host CurrentHostState',
          purpose: '直接從 D-Bus 讀取 Host0 目前狀態屬性',
          sampleOutput: 's "xyz.openbmc_project.State.Host.HostState.Running"',
        },
      ],
    },
  },
  {
    id: 'systemd-target-orchestration',
    chapterId: 'ch5-state',
    order: 2,
    title: '5.2 obmc-*@.target 開關機時序編排',
    subtitle: 'phosphor-state-manager 如何用 systemd target 依賴樹串接供電與開機步驟',
    analogy: {
      title: '管弦樂團的分部總譜，不靠單一腳本硬寫 sleep',
      summary:
        '每個平台都有不同要執行的電源檢查、風扇就緒與 GPIO 動作。OpenBMC 不把這些步驟寫死在同一個 C++ 迴圈，而是用 systemd target 當節拍器，誰該在供電前或開機後跑，只要把自己的 .service 掛進對應 target 即可。',
    },
    coreIdea:
      'phosphor-state-manager 不直接控制所有硬體步驟，而是把 D-Bus 狀態轉換請求轉譯為 systemd target 啟動，由 systemd 依 Requires/Wants 依賴樹平行與有序地執行。',
    whyDesignedThisWay:
      '利用 systemd 原生的同步點（Synchronization targets，如 start-pre、start、on）與動作目標（Action targets，如 poweron、startmin），不同板廠只需用 Yocto bbappend 增加 service symlink，就能插入客製時序而不改核心狀態機程式。',
    experiments: [
      {
        title: '追蹤開機 target 依賴鏈',
        actionHint: '在工作台觸發 Host 開機流程，觀察 obmc-host-start@0.target 到 obmc-chassis-poweron@0.target 的點亮順序',
        observe: '確認 obmc-host-start@0.target 會拉起 obmc-host-startmin@0.target，並透過 Requires 先確保 obmc-chassis-poweron@0.target 完成。',
      },
      {
        title: '對照關機反向依賴',
        actionHint: '觸發正常關機（shutdown）並觀察 target 動畫',
        observe: '確認 obmc-host-shutdown@0.target 會先要求 obmc-host-stop@0.target，再拉起 obmc-chassis-poweroff@0.target 斷電。',
      },
    ],
    callout: {
      kind: 'tip',
      title: '同步點 vs. 動作目標',
      text: 'obmc-power-{start-pre,start,on}@.target 與 obmc-host-{start-pre,starting,started}@.target 是「同步點」，讓各 daemon 掛載順序；obmc-chassis-poweron@.target 與 obmc-host-start@.target 則是「動作目標」。',
    },
    workbench: {
      kind: 'state-targets',
      initialHostState: 'Off',
      initialPowerPolicy: 'AlwaysOn',
    },
    crossRepoGraph: {
      involvedRepoIds: ['phosphor-state-manager', 'phosphor-logging', 'pldm', 'phosphor-host-ipmid'],
      edges: [
        {
          from: 'phosphor-state-manager',
          to: 'pldm',
          protocol: 'systemd target wants',
          summary: 'obmc-host-graceful-quiesce@{}.target 掛載 pldmSoftPowerOff.service',
        },
        {
          from: 'phosphor-state-manager',
          to: 'phosphor-host-ipmid',
          protocol: 'systemd target requires',
          summary: 'obmc-host-warm-reboot@{}.target 掛載 xyz.openbmc_project.Ipmi.Internal.SoftPowerOff.service',
        },
        {
          from: 'phosphor-state-manager',
          to: 'phosphor-logging',
          protocol: 'D-Bus Logging.Create',
          summary: 'phosphor-systemd-target-monitor 監控 target 失敗並寫入錯誤日誌',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'phosphor-state-manager',
          recipePath: 'meta-phosphor/recipes-phosphor/state/phosphor-state-manager-systemd-links.inc',
          artifacts: ['HOST_DEFAULT_TARGETS', 'CHASSIS_DEFAULT_TARGETS', 'obmc-host-start@.target'],
        },
        {
          repoId: 'phosphor-state-manager',
          recipePath: 'meta-phosphor/recipes-phosphor/state/phosphor-state-manager_git.bb',
          artifacts: [
            'phosphor-systemd-target-monitor.service',
            'phosphor-target-monitor-default.json',
            'obmc-chassis-poweron@.target',
          ],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.State.Host',
        'xyz.openbmc_project.State.Chassis',
        'org.freedesktop.systemd1.Manager',
      ],
      annotatedSnippet: {
        title: 'phosphor-state-manager-systemd-links.inc（開關機依賴鏈）',
        sourcePath: 'meta-phosphor/recipes-phosphor/state/phosphor-state-manager-systemd-links.inc',
        lines: [
          { code: 'obmc-host-start@{}.target.requires/obmc-host-startmin@{}.target', note: 'Host 啟動時先拉起最小啟動集合 startmin' },
          { code: 'obmc-host-shutdown@{}.target.requires/obmc-host-stop@{}.target', note: 'Host 關機時要求先停止 Host' },
          { code: 'obmc-host-shutdown@{}.target.requires/obmc-chassis-poweroff@{}.target', note: 'Host 停止後連動關閉 Chassis 電源' },
          { code: 'obmc-chassis-poweron@{}.target.requires/obmc-power-start@{}.service', note: 'Chassis 上電時執行平台供電服務' },
        ],
      },
      cliCommands: [
        {
          cmd: 'systemctl list-dependencies obmc-host-start@0.target',
          purpose: '展開 Host0 開機 target 實際串接的所有子 target 與 service',
          sampleOutput:
            'obmc-host-start@0.target\n● └─obmc-host-startmin@0.target\n●   ├─obmc-chassis-poweron@0.target\n●   └─phosphor-set-host-transition-to-running@0.service',
        },
        {
          cmd: 'systemctl list-units "obmc-*"',
          purpose: '檢查目前正在執行或已完成的所有 OpenBMC state targets',
          sampleOutput: 'obmc-chassis-poweron@0.target loaded active active Chassis0 Power On\nobmc-host-start@0.target      loaded active active Start Host0',
        },
      ],
    },
  },
  {
    id: 'apr-and-soft-poweroff',
    chapterId: 'ch5-state',
    order: 3,
    title: '5.3 斷電恢復（APR）、Quiesce 與軟關機',
    subtitle: 'BMC 重啟後的狀態探索、自動復電政策與 Host 異常停機隔離機制',
    analogy: {
      title: '停電復電後的巡檢員，以及異常時的緊急煞車隔離區',
      summary:
        '機房跳電復電後，巡檢員（discover-system-state）會先看上次斷電前主機是開還是關，再依政策決定要不要自動開機；萬一開機卡死，系統會把主機放進隔離區（Quiesce），避免反覆無止境重開。',
    },
    coreIdea:
      'phosphor-discover-system-state 負責 BMC 啟動時的自動復電（APR），而 obmc-host-quiesce 與 SoftPowerOff 則分別處理異常隔離與優雅關機通知。',
    whyDesignedThisWay:
      '伺服器不能在 AC 掉電後永久沉睡，也不能在硬體故障時無限重試開機燒毀零件；同時關機必須先通知 Host OS 存檔卸載（SoftPowerOff），而非直接拔電源。',
    experiments: [
      {
        title: '觀察 Quiesce 異常隔離狀態',
        actionHint: '在工作台將 Host 切換至 Quiesced 狀態並觀察 obmc-host-quiesce@0.target',
        observe: '查看狀態機進入 Quiesced 後如何停止後續重試，並觸發 phosphor-reset-sensor-states@0.service 重設感測器狀態。',
      },
      {
        title: '對照 SoftPowerOff 雙協定路徑',
        actionHint: '比較 pldmSoftPowerOff.service 與 Ipmi.Internal.SoftPowerOff.service 的掛載位置',
        observe: '確認 graceful-quiesce 掛載 pldmSoftPowerOff.service，而 warm-reboot 掛載 IPMI SoftPowerOff.service。',
      },
    ],
    callout: {
      kind: 'warning',
      title: 'Quiesce 需要人工或恢復流程解除',
      text: '當 Host 進入 Quiesced（常見於 watchdog timeout 或開機檢查失敗），單純下 PowerOn 可能被阻擋或再次失敗，需先查 journal 與錯誤日誌確認根本原因。',
    },
    workbench: {
      kind: 'state-targets',
      initialHostState: 'Quiesced',
      initialPowerPolicy: 'Restore',
    },
    crossRepoGraph: {
      involvedRepoIds: ['phosphor-state-manager', 'pldm', 'phosphor-host-ipmid', 'phosphor-logging'],
      edges: [
        {
          from: 'phosphor-state-manager',
          to: 'pldm',
          protocol: 'systemd wants',
          summary: 'obmc-host-graceful-quiesce@0.target 透過 pldmSoftPowerOff.service 通知 Host 優雅關機',
        },
        {
          from: 'phosphor-state-manager',
          to: 'phosphor-host-ipmid',
          protocol: 'systemd requires',
          summary: 'obmc-host-warm-reboot@0.target 透過 SoftPowerOff.service 經 IPMI 通知 Host',
        },
        {
          from: 'phosphor-state-manager',
          to: 'phosphor-logging',
          protocol: 'D-Bus Logging.Create',
          summary: 'Target 進入 timeout 或 quiesce 時由 target-monitor 寫入異常紀錄',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'phosphor-state-manager',
          recipePath: 'meta-phosphor/recipes-phosphor/state/phosphor-state-manager_git.bb',
          artifacts: [
            'phosphor-discover-system-state@.service',
            'phosphor-reset-host-recovery@.service',
            'phosphor-bmc-quiesce-reboot.service',
          ],
        },
        {
          repoId: 'phosphor-state-manager',
          recipePath: 'meta-phosphor/recipes-phosphor/state/phosphor-state-manager-systemd-links.inc',
          artifacts: [
            'obmc-host-quiesce@.target',
            'obmc-host-graceful-quiesce@.target',
            'pldmSoftPowerOff.service',
          ],
        },
      ],
      dbusInterfaces: [
        'xyz.openbmc_project.Control.Power.RestorePolicy',
        'xyz.openbmc_project.State.Host',
        'xyz.openbmc_project.Ipmi.Internal.SoftPowerOff',
      ],
      annotatedSnippet: {
        title: 'phosphor-state-manager_git.bb（APR 觸發條件與 Quiesce）',
        sourcePath: 'meta-phosphor/recipes-phosphor/state/phosphor-state-manager_git.bb',
        lines: [
          { code: 'PACKAGECONFIG[only-run-apr-on-power-loss] = "-Donly-run-apr-on-power-loss=true,..."', note: '預設僅在 AC 掉電恢復時執行自動復電（APR）' },
          { code: 'PACKAGECONFIG[run-apr-on-software-reset] = "-Drun-apr-on-software-reset=true,..."', note: '允許在軟體重設後評估 APR 政策' },
          { code: 'SYSTEMD_SERVICE:${PN}-discover += "phosphor-discover-system-state@.service"', note: '開機後讀取 Power.RestorePolicy 並恢復電源狀態' },
          { code: 'QUIESCE_TMPL = "obmc-host-quiesce@.target"', note: 'Host watchdog timeout 時自動轉入 Quiesce 隔離狀態' },
        ],
      },
      cliCommands: [
        {
          cmd: 'journalctl -u phosphor-discover-system-state@0.service',
          purpose: '檢查 BMC 開機後 Auto Power Restore（APR）的判斷結果與原因',
          sampleOutput: 'phosphor-discover-system-state[412]: Power restore policy is Restore, last state was On -> powering on',
        },
        {
          cmd: 'obmcutil hostquiesce',
          purpose: '手動讓 Host 進入 Quiesce 狀態以測試隔離與恢復流程',
          sampleOutput: 'Transitioning Host0 to Quiesce via obmc-host-quiesce@0.target',
        },
      ],
    },
  },
];
