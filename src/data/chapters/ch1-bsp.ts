import type { LessonSpec } from '../../types/curriculum';

export const CH1_LESSONS: LessonSpec[] = [
  {
    id: 'openbmc-layer-tree',
    chapterId: 'ch1-bsp',
    order: 1,
    title: '1.1 Yocto Layer 疊加與映像組裝',
    subtitle: 'openbmc/openbmc 如何用 BitBake 把各個獨立 repo 拼成一顆可開機韌體',
    analogy: {
      title: '像透明投影片一樣層層疊加',
      summary:
        '底層投影片放通用 Linux（openembedded-core），中間疊上 OpenBMC 共同服務（meta-phosphor），最上層才疊晶片與板卡專屬設定（meta-aspeed），最後由 BitBake 壓印成一顆韌體映像檔。',
    },
    coreIdea:
      'openbmc/openbmc 不是單一大程式，而是一套分層的 Yocto meta-layer 配方樹，決定哪些 repo 要被編譯進目標映像檔。',
    whyDesignedThisWay:
      '不同伺服器平台的硬體、Flash 型態與管理協定差異很大。透過「共用基礎層（meta-phosphor）＋ SoC 驅動層（meta-aspeed）＋ 板廠客製層」疊加，平台團隊只需開關 DISTRO_FEATURES 與 IMAGE_FEATURES，就能重用絕大多數上游 C++ daemon。',
    experiments: [
      {
        title: '切換 Flash 儲存架構',
        actionHint: '在工作台切換「phosphor-mmc」與「obmc-ubi-fs」',
        observe: '觀察右側目標 Flash 晶片與分區佈局如何從 eMMC GPT 雙分區（rofs-a / rofs-b）切換成 SPI-NOR UBI 動態卷。',
      },
      {
        title: '啟用現代 PLDM over MCTP 協定',
        actionHint: '勾選或取消「df-mctp」與「df-pldm」',
        observe: '點擊左側 2.5D 疊層並確認 mctpd.service 與 pldmd.service 如何動態加入 rootfs。',
      },
    ],
    callout: {
      kind: 'tip',
      title: '學習切入點',
      text: '剛接觸 OpenBMC 時，別急著直接改 C++ daemon；先看 meta-phosphor/recipes-phosphor/packagegroups/packagegroup-obmc-apps.bb，就能一眼知道一台機器到底裝了哪些服務。',
    },
    workbench: {
      kind: 'yocto-build',
      mode: 'layers',
      defaultDistroFeatures: ['phosphor-mmc', 'df-mctp', 'df-pldm'],
      defaultMachineFeatures: ['aspeed-g6'],
    },
    crossRepoGraph: {
      involvedRepoIds: ['openbmc', 'linux', 'u-boot', 'bmcweb', 'pldm', 'phosphor-bmc-code-mgmt'],
      edges: [
        {
          from: 'openbmc',
          to: 'linux',
          protocol: 'Yocto Recipe',
          summary: '透過 linux-aspeed_git.bb 拉取並編譯 kernel 與 fitImage',
        },
        {
          from: 'openbmc',
          to: 'u-boot',
          protocol: 'Yocto Recipe',
          summary: '透過 u-boot-aspeed-sdk 編譯 bootloader 與環境變數映像',
        },
        {
          from: 'openbmc',
          to: 'bmcweb',
          protocol: 'IMAGE_FEATURES',
          summary: 'obmc-bmcweb 透過 packagegroup-obmc-apps 納入 bmcweb.service',
        },
        {
          from: 'openbmc',
          to: 'pldm',
          protocol: 'DISTRO_FEATURES',
          summary: 'df-pldm 與 df-mctp 觸發編譯 pldm 與 transport-af-mctp',
        },
        {
          from: 'openbmc',
          to: 'phosphor-bmc-code-mgmt',
          protocol: 'DISTRO_FEATURES',
          summary: '依 phosphor-mmc 或 obmc-ubi-fs 選用對應燒錄 updater',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'openbmc',
          recipePath: 'meta-phosphor/recipes-phosphor/images/obmc-phosphor-image.bb',
          artifacts: ['obmc-phosphor-image', 'IMAGE_FEATURES', 'rootfs'],
        },
        {
          repoId: 'openbmc',
          recipePath: 'meta-phosphor/recipes-phosphor/packagegroups/packagegroup-obmc-apps.bb',
          artifacts: ['packagegroup-obmc-apps-bmcweb', 'packagegroup-obmc-apps-dmtf-pmci'],
        },
      ],
      dbusInterfaces: ['(建置期配方組裝，執行期依選用之 packagegroup 產生各類 D-Bus 介面)'],
      annotatedSnippet: {
        title: 'pldm.inc（啟用 PLDM 時如何連動開啟 MCTP）',
        sourcePath: 'meta-phosphor/conf/distro/include/pldm.inc',
        lines: [
          { code: 'DISTRO_FEATURES += "pldm"', note: '在 DISTRO_FEATURES 加入 pldm 旗標' },
          { code: 'DISTROOVERRIDES .= ":df-pldm"', note: '掛上 :df-pldm 條件覆寫（例如 packagegroup）' },
          { code: 'require conf/distro/include/mctp.inc', note: '自動引入 MCTP，確保 af-mctp 與 mctpd 一併編進映像' },
        ],
      },
      cliCommands: [
        {
          cmd: '. setup <machine> && bitbake obmc-phosphor-image',
          purpose: '初始化目標平台建置環境並產出完整 BMC 映像',
          sampleOutput: "NOTE: Tasks Summary: Attempted 4120 tasks of which 3980 didn't need to be rerun and all succeeded.",
        },
        {
          cmd: 'cat /etc/os-release',
          purpose: '在 BMC 實機確認建置版本、目標平台與 OpenBMC 版次',
          sampleOutput: 'ID=openbmc-phosphor\nNAME="Phosphor OpenBMC (Phosphor OpenBMC Project Reference Distro)"\nOPENBMC_TARGET_MACHINE="<machine>"',
        },
      ],
    },
  },
  {
    id: 'linux-kernel-hw-abstraction',
    chapterId: 'ch1-bsp',
    order: 2,
    title: '1.2 Linux Kernel 與 sysfs 硬體抽象',
    subtitle: 'openbmc/linux 如何把暫存器與感測晶片變成檔案系統與 socket',
    analogy: {
      title: '標準化轉接頭：把各家晶片轉成純文字檔案',
      summary:
        '不論底層接的是 TMP75、LM75 還是哪顆 ADC 晶片，只要 Device Tree 接線正確，Linux kernel 就會統一把溫度放進 /sys/class/hwmon/ 裡的純文字檔，讓上層不用懂任何硬體暫存器位址。',
    },
    coreIdea:
      '上層 OpenBMC daemon 不會直接讀寫晶片暫存器；一切硬體能力都由 openbmc/linux 透過 Device Tree 與驅動轉成 sysfs 與 AF_MCTP 介面。',
    whyDesignedThisWay:
      '如果每個使用者空間程式都直接用 /dev/i2c-* 拼 raw byte，硬體一換晶片就得重寫上層邏輯。交給 Linux hwmon、gpiochip 與 AF_MCTP 核心子系統後，上層只要用標準檔案路徑讀寫毫度（millidegree C）或收發 MCTP 封包即可。',
    experiments: [
      {
        title: '切換板載溫度感測晶片驅動',
        actionHint: '在實驗台切換「DTS 啟用 tmp75@48」開關並拉動溫度滑桿',
        observe: '觀察 .dtb 閘門斷開時，/sys/class/hwmon/hwmon0/temp1_input 立刻回報找不到檔案（ENOENT）。',
      },
      {
        title: '切換 AF_MCTP 核心模組',
        actionHint: '切換「CONFIG_MCTP=y (AF_MCTP)」狀態',
        observe: '查看核心網路層是否建立 mctpi2c2 介面，讓 pldmd 不需透過 user-space demux 就能直連端點。',
      },
    ],
    callout: {
      kind: 'warning',
      title: '除錯黃金原則',
      text: '當 Redfish 或 D-Bus 看不到某顆溫度或電壓感測器時，第一步先查 /sys/class/hwmon/ 與 i2cdetect，確認是 kernel 沒掛上驅動，還是上層 daemon 沒讀到。',
    },
    workbench: {
      kind: 'yocto-build',
      mode: 'kernel-sysfs',
      defaultDistroFeatures: ['df-mctp'],
      defaultMachineFeatures: ['aspeed-g6'],
    },
    crossRepoGraph: {
      involvedRepoIds: ['linux', 'entity-manager', 'dbus-sensors', 'phosphor-pid-control', 'pldm'],
      edges: [
        {
          from: 'linux',
          to: 'entity-manager',
          protocol: 'I2C EEPROM sysfs',
          summary: '暴露 /sys/bus/i2c/devices/*/eeprom 供 FruDevice 掃描 FRU',
        },
        {
          from: 'linux',
          to: 'dbus-sensors',
          protocol: 'hwmon sysfs',
          summary: '提供 temp*_input、in*_input、fan*_input 數值節點',
        },
        {
          from: 'phosphor-pid-control',
          to: 'linux',
          protocol: 'pwm sysfs',
          summary: 'swampd 寫入 /sys/class/hwmon/hwmon*/pwm* 調整風扇轉速',
        },
        {
          from: 'linux',
          to: 'pldm',
          protocol: 'AF_MCTP socket',
          summary: '核心 MCTP 協定堆疊直接對 pldmd 提供收發通道',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'linux',
          recipePath: 'meta-aspeed/recipes-kernel/linux/linux-aspeed_git.bb',
          artifacts: ['fitImage', '.dtb', 'defconfig'],
        },
        {
          repoId: 'linux',
          recipePath: 'meta-aspeed/recipes-kernel/linux/linux-aspeed.inc',
          artifacts: ['SRC_URI -> github.com/openbmc/linux', 'kernel-fit-extra-artifacts'],
        },
      ],
      dbusInterfaces: ['(Kernel 層透過 sysfs、/dev/gpiochip* 與 AF_MCTP socket 向上層提供介面)'],
      annotatedSnippet: {
        title: 'linux-aspeed.inc（核心來源與 fitImage 憑證配置）',
        sourcePath: 'meta-aspeed/recipes-kernel/linux/linux-aspeed.inc',
        lines: [
          { code: 'KSRC ?= "git://github.com/openbmc/linux;protocol=https;branch=${KBRANCH}"', note: '上游 OpenBMC Linux 核心儲存庫來源' },
          { code: 'file://defconfig', note: '決定編入哪些 hwmon / I2C / MCTP 驅動模組' },
          { code: 'inherit kernel kernel-fit-extra-artifacts', note: '將核心映像、Device Tree (.dtb) 與簽章打包為 fitImage' },
        ],
      },
      cliCommands: [
        {
          cmd: 'ls /sys/class/hwmon/hwmon*/name && cat /sys/class/hwmon/hwmon0/temp1_input',
          purpose: '檢查 kernel hwmon 驅動是否已成功綁定感測器並讀出毫度數值',
          sampleOutput: '/sys/class/hwmon/hwmon0/name: tmp75\n38500',
        },
        {
          cmd: 'mctp link',
          purpose: '檢查 Linux 核心是否已啟用 MCTP 網路介面',
          sampleOutput: 'dev lo index 1 address 00:00:00:00:00:00 net 1 mtu 65536\ndev mctpi2c2 index 2 address 0x10 net 1 mtu 254',
        },
      ],
    },
  },
  {
    id: 'uboot-dual-image',
    chapterId: 'ch1-bsp',
    order: 3,
    title: '1.3 U-Boot 與雙映像 bootside 切換',
    subtitle: 'openbmc/u-boot 如何透過環境變數實現不斷磚韌體升級',
    analogy: {
      title: '雙軌鐵路上的自動扳道器',
      summary:
        'A 軌（rofs-a）與 B 軌（rofs-b）各放一套完整系統；U-Boot 依 bootside 變數扳動道岔，若新軌道 B 映像損壞，bootsidecmd 會自動把列車扳回 A 軌安全開機。',
    },
    coreIdea:
      'OpenBMC 在 eMMC／雙映像架構下會保留 rofs-a 與 rofs-b 兩份系統分區，由 U-Boot 依環境變數 bootside 決定本次從哪一側開機。',
    whyDesignedThisWay:
      'BMC 更新若只寫單一分區，一旦寫入中途斷電或新映像損壞就會變磚。透過 u-boot-env 記錄 bootside=a 或 b，並在 bootcmd 內建備援順序（run bootb; run boota），即使新側啟動失敗也能自動回退到舊側。',
    experiments: [
      {
        title: '切換 bootside=a / bootside=b',
        actionHint: '在工作台點選切換目標 bootside，並點「模擬重開機」',
        observe: '觀察 SVG 道岔如何從 part 2（rofs-a）切到 part 3（rofs-b），並更新 Linux root=PARTLABEL。',
      },
      {
        title: '模擬新映像損壞觸發自動備援',
        actionHint: '將 bootside 設為 b，同時把「rofs-b 映像完整」切換成損壞',
        observe: '觀察 bootsidecmd 如何先嘗試 bootb 失敗後，沿黃色虛線自動退回 rofs-a 救回系統。',
      },
    ],
    callout: {
      kind: 'tip',
      title: '關鍵開機檔案與適用範圍',
      text: '此處 PARTLABEL=rofs-a / rofs-b 與 u-boot-env-ast2600.txt 適用於啟用 df-phosphor-mmc 的 eMMC 雙映像平台；若為 SPI-NOR UBI（obmc-ubi-fs）或 Static NOR 平台，則改用 MTD / UBI 卷位切換。',
    },
    workbench: {
      kind: 'yocto-build',
      mode: 'uboot-bootside',
      defaultDistroFeatures: ['phosphor-mmc'],
      defaultMachineFeatures: ['aspeed-g6'],
    },
    crossRepoGraph: {
      involvedRepoIds: ['u-boot', 'linux', 'phosphor-bmc-code-mgmt', 'phosphor-state-manager'],
      edges: [
        {
          from: 'phosphor-bmc-code-mgmt',
          to: 'u-boot',
          protocol: 'fw_setenv',
          summary: '燒錄備用分區後寫入 bootside=b 切換開機側',
        },
        {
          from: 'phosphor-bmc-code-mgmt',
          to: 'phosphor-state-manager',
          protocol: 'D-Bus State.BMC',
          summary: '觸發 BMC 重開機以套用新映像',
        },
        {
          from: 'u-boot',
          to: 'linux',
          protocol: 'bootm fitImage',
          summary: '從選定的 bootpart 載入 fitImage 並傳遞 PARTLABEL 參數',
        },
      ],
    },
    upstreamRef: {
      recipes: [
        {
          repoId: 'u-boot',
          recipePath: 'meta-aspeed/recipes-bsp/u-boot/u-boot-aspeed-sdk_2019.04.bb',
          artifacts: ['u-boot-env.bin', 'mkenvimage', 'socsec-sign'],
        },
        {
          repoId: 'u-boot',
          recipePath: 'meta-aspeed/recipes-bsp/u-boot/files/u-boot-env-ast2600.txt',
          artifacts: ['bootside', 'bootsidecmd', 'boota / bootb', 'bootmmc'],
        },
      ],
      dbusInterfaces: ['(U-Boot 執行於 Linux 啟動前；Linux 執行期透過 libubootenv / fw_setenv 讀寫環境分區)'],
      annotatedSnippet: {
        title: 'u-boot-env-ast2600.txt（雙映像自動備援腳本）',
        sourcePath: 'meta-aspeed/recipes-bsp/u-boot/files/u-boot-env-ast2600.txt',
        lines: [
          { code: 'boota=setenv bootpart 2; setenv rootfs rofs-a; run bootmmc', note: 'Side A 對應 eMMC part 2 (rofs-a)' },
          { code: 'bootb=setenv bootpart 3; setenv rootfs rofs-b; run bootmmc', note: 'Side B 對應 eMMC part 3 (rofs-b)' },
          { code: 'bootsidecmd=if test ${bootside} = b; then run bootb; run boota; else run boota; run bootb; fi', note: '關鍵備援設計：先開目標側，失敗立刻 fallback 到另一側' },
        ],
      },
      cliCommands: [
        {
          cmd: 'fw_printenv bootside',
          purpose: '在 Linux user space 查看目前 U-Boot 下次開機預定使用的分區側',
          sampleOutput: 'bootside=a',
        },
        {
          cmd: 'cat /proc/cmdline',
          purpose: '確認目前正在執行的 Linux rootfs 實際掛載於 rofs-a 還是 rofs-b',
          sampleOutput: 'console=ttyS4,115200n8 rootwait root=PARTLABEL=rofs-a',
        },
      ],
    },
  },
];
