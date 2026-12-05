export interface YoctoImagePlan {
  packages: string[];
  services: string[];
  flashLayout: string;
  partitions: { name: string; content: string; highlight?: boolean }[];
}

export function computeYoctoImagePlan(
  distroFeatures: string[],
  enableAspeedSoc: boolean,
): YoctoImagePlan {
  const packages = [
    'packagegroup-obmc-apps-bmc-state-mgmt',
    'packagegroup-obmc-apps-bmcweb',
    'packagegroup-obmc-apps-sensors',
    'packagegroup-obmc-apps-logging',
  ];
  const services = [
    'xyz.openbmc_project.ObjectMapper.service',
    'bmcweb.service',
    'xyz.openbmc_project.EntityManager.service',
  ];

  const hasMmc = distroFeatures.includes('phosphor-mmc');
  const hasUbi = distroFeatures.includes('obmc-ubi-fs');
  const hasMctp = distroFeatures.includes('df-mctp');
  const hasPldm = distroFeatures.includes('df-pldm');

  if (hasPldm) {
    packages.push('pldm');
    services.push('pldmd.service');
  }
  if (hasMctp) {
    packages.push('mctp', 'mctpd');
    services.push('mctpd.service');
  }
  if (hasMmc) {
    packages.push('phosphor-software-manager-updater-mmc');
    services.push('obmc-flash-mmc@.service');
  } else if (hasUbi) {
    packages.push('phosphor-software-manager-updater-ubi');
    services.push('obmc-flash-bmc-ubiro@.service');
  } else {
    packages.push('phosphor-software-manager-updater');
  }

  if (enableAspeedSoc) {
    packages.push('linux-aspeed', 'u-boot-aspeed-sdk');
  }

  const flashLayout = hasMmc
    ? 'eMMC GPT 雙分區 (rofs-a / rofs-b + rwfs)'
    : hasUbi
      ? 'SPI-NOR UBI 動態卷 (rofs-a / rofs-b)'
      : 'Static NOR 固定分區 (u-boot / kernel / rofs / rwfs)';

  const partitions = hasMmc
    ? [
        { name: 'u-boot + u-boot-env', content: 'SPL / U-Boot / bootside env', highlight: true },
        { name: 'rofs-a (part 2)', content: 'fitImage + squashfs rootfs A', highlight: true },
        { name: 'rofs-b (part 3)', content: 'fitImage + squashfs rootfs B' },
        { name: 'rwfs (part 4)', content: 'Persistent /var & overlay' },
      ]
    : [
        { name: 'u-boot', content: 'Bootloader + env', highlight: true },
        { name: 'kernel (fitImage)', content: 'zImage + .dtb' },
        { name: 'rofs', content: hasUbi ? 'UBI squashfs rootfs' : 'Static squashfs rootfs', highlight: true },
        { name: 'rwfs', content: 'JFFS2 / UBIFS 讀寫分區' },
      ];

  return { packages, services, flashLayout, partitions };
}

export interface UbootBootTrace {
  requestedSide: 'a' | 'b';
  actualBootSide: 'a' | 'b';
  bootpart: number;
  rootfsLabel: string;
  fallbackTriggered: boolean;
  steps: string[];
}

export function simulateUbootBoot(
  bootside: 'a' | 'b',
  sideBHealthy: boolean,
): UbootBootTrace {
  if (bootside === 'a') {
    return {
      requestedSide: 'a',
      actualBootSide: 'a',
      bootpart: 2,
      rootfsLabel: 'rofs-a',
      fallbackTriggered: false,
      steps: [
        'bootcmd: 讀取 bootside=a，執行 bootsidecmd',
        'run boota → setenv bootpart 2; setenv rootfs rofs-a',
        'ext4load mmc 0:2 0x83000000 fitImage → 驗證 FIT signature 成功',
        'bootm 0x83000000 → 掛載 root=PARTLABEL=rofs-a 進入 openbmc/linux',
      ],
    };
  }

  if (sideBHealthy) {
    return {
      requestedSide: 'b',
      actualBootSide: 'b',
      bootpart: 3,
      rootfsLabel: 'rofs-b',
      fallbackTriggered: false,
      steps: [
        'bootcmd: 讀取 bootside=b，執行 bootsidecmd',
        'run bootb → setenv bootpart 3; setenv rootfs rofs-b',
        'ext4load mmc 0:3 0x83000000 fitImage → 驗證 FIT signature 成功',
        'bootm 0x83000000 → 掛載 root=PARTLABEL=rofs-b 進入新映像',
      ],
    };
  }

  return {
    requestedSide: 'b',
    actualBootSide: 'a',
    bootpart: 2,
    rootfsLabel: 'rofs-a',
    fallbackTriggered: true,
    steps: [
      'bootcmd: 讀取 bootside=b，先執行 run bootb',
      'ext4load mmc 0:3 0x83000000 fitImage → 映像損壞或找不到 fitImage，bootm 失敗！',
      'bootsidecmd 自動備援: 依序改執行 run boota (bootpart 2 / rofs-a)',
      'ext4load mmc 0:2 0x83000000 fitImage → 成功從 rofs-a 救援開機',
    ],
  };
}

export interface PidSimulationResult {
  tempC: number;
  errorC: number;
  pwmPercent: number;
  thresholdState: 'Normal' | 'WarningHigh' | 'CriticalHigh' | 'Failsafe';
  rpm: number;
}

export function computePidAndThreshold(
  tempC: number,
  targetTempC: number,
  warningHighC: number,
  criticalHighC: number,
  sensorFunctional: boolean,
): PidSimulationResult {
  if (!sensorFunctional) {
    return {
      tempC,
      errorC: 0,
      pwmPercent: 100,
      thresholdState: 'Failsafe',
      rpm: 12000,
    };
  }

  const errorC = tempC - targetTempC;
  const rawPwm = 30 + errorC * 2.4;
  const pwmPercent = Math.round(Math.max(20, Math.min(100, rawPwm)));
  const rpm = Math.round(1800 + (pwmPercent / 100) * 10200);

  let thresholdState: PidSimulationResult['thresholdState'] = 'Normal';
  if (tempC >= criticalHighC) {
    thresholdState = 'CriticalHigh';
  } else if (tempC >= warningHighC) {
    thresholdState = 'WarningHigh';
  }

  return {
    tempC,
    errorC: Number(errorC.toFixed(1)),
    pwmPercent,
    thresholdState,
    rpm,
  };
}

export type PowerRestorePolicy = 'AlwaysOn' | 'AlwaysOff' | 'Restore';

export interface StateTransitionResult {
  hostState: 'Off' | 'TransitioningToRunning' | 'Running' | 'TransitioningToOff' | 'Quiesced';
  chassisState: 'Off' | 'On';
  activeTargets: string[];
  description: string;
}

export function simulateAcPowerRestore(
  policy: PowerRestorePolicy,
  lastHostRunning: boolean,
): StateTransitionResult {
  const discoverSvc = 'phosphor-discover-system-state@0.service';
  if (policy === 'AlwaysOn') {
    const base = computeStateTransition('PowerOn');
    return {
      ...base,
      activeTargets: [discoverSvc, ...base.activeTargets],
      description: 'AC 復電後 PowerRestorePolicy=AlwaysOn：phosphor-discover-system-state 自動拉起 Host 開機。',
    };
  }
  if (policy === 'Restore' && lastHostRunning) {
    const base = computeStateTransition('PowerOn');
    return {
      ...base,
      activeTargets: [discoverSvc, ...base.activeTargets],
      description: 'AC 復電後 PowerRestorePolicy=Restore（斷電前 Host 為 Running）：自動還原開機狀態。',
    };
  }
  return {
    hostState: 'Off',
    chassisState: 'Off',
    activeTargets: [discoverSvc],
    description:
      policy === 'AlwaysOff'
        ? 'AC 復電後 PowerRestorePolicy=AlwaysOff：維持 Chassis 與 Host 關機，僅 BMC 就緒。'
        : 'AC 復電後 PowerRestorePolicy=Restore（斷電前 Host 為 Off）：維持關機不自動啟動。',
  };
}

export function computeStateTransition(
  action: 'PowerOn' | 'GracefulShutdown' | 'ForceOff' | 'HostQuiesce',
): StateTransitionResult {
  switch (action) {
    case 'PowerOn':
      return {
        hostState: 'Running',
        chassisState: 'On',
        activeTargets: [
          'obmc-chassis-poweron@0.target',
          'obmc-power-start@0.service',
          'obmc-host-start@0.target',
          'obmc-host-startmin@0.target',
          'phosphor-set-host-transition-to-running@0.service',
        ],
        description: '依序拉起 Chassis 供電與 Host 開機 target，最終將 CurrentHostState 設為 Running。',
      };
    case 'GracefulShutdown':
      return {
        hostState: 'Off',
        chassisState: 'Off',
        activeTargets: [
          'obmc-host-shutdown@0.target',
          'pldmSoftPowerOff.service',
          'obmc-host-stop@0.target',
          'obmc-chassis-poweroff@0.target',
          'obmc-power-stop@0.service',
        ],
        description: '先透過 PLDM/IPMI 通知 Host OS 優雅關機，再依賴關係切斷 Chassis 電源。',
      };
    case 'ForceOff':
      return {
        hostState: 'Off',
        chassisState: 'Off',
        activeTargets: [
          'obmc-host-stop@0.target',
          'obmc-chassis-poweroff@0.target',
          'obmc-power-stop@0.service',
          'phosphor-set-chassis-transition-to-off@0.service',
        ],
        description: '跳過軟關機等待，直接停止 Host target 並拉低 Chassis 電源。',
      };
    case 'HostQuiesce':
      return {
        hostState: 'Quiesced',
        chassisState: 'On',
        activeTargets: [
          'obmc-host-quiesce@0.target',
          'phosphor-reset-sensor-states@0.service',
        ],
        description: 'Host 發生嚴重錯誤或 Watchdog 逾時，進入 Quiesced 保護狀態並保留日誌供查驗。',
      };
  }
}

export interface FirmwareStepState {
  stage: 'Idle' | 'Uploaded' | 'Verified' | 'VerifyFailed' | 'Flashed' | 'Rebooted';
  activeSide: 'a' | 'b';
  standbySide: 'a' | 'b';
  activation: 'NotReady' | 'Ready' | 'Activating' | 'Active' | 'Failed';
  progress: number;
  logLine: string;
}

export function advanceFirmwareUpdate(
  current: FirmwareStepState,
  applyTime: 'Immediate' | 'OnReset',
  signatureValid = true,
): FirmwareStepState {
  switch (current.stage) {
    case 'Idle':
      return {
        ...current,
        stage: 'Uploaded',
        activation: 'Ready',
        progress: 25,
        logLine: 'bmcweb 接收映像並建立 /xyz/openbmc_project/software/<id> (Activation=Ready)',
      };
    case 'Uploaded':
      if (!signatureValid) {
        return {
          ...current,
          stage: 'VerifyFailed',
          activation: 'Failed',
          progress: 40,
          logLine:
            '驗簽失敗：publickey RSA-SHA256 簽章比對不符，phosphor-image-updater 已拒絕燒錄並保護備用分區！',
        };
      }
      return {
        ...current,
        stage: 'Verified',
        activation: 'Activating',
        progress: 50,
        logLine: 'phosphor-image-updater 依 /etc/activationdata/*/publickey 驗簽通過',
      };
    case 'VerifyFailed':
      return {
        stage: 'Idle',
        activeSide: current.activeSide,
        standbySide: current.standbySide,
        activation: 'NotReady',
        progress: 0,
        logLine: '已清除驗簽失敗映像，待命中',
      };
    case 'Verified':
      return {
        ...current,
        stage: 'Flashed',
        activation: applyTime === 'OnReset' ? 'Active' : 'Activating',
        progress: 85,
        logLine: `obmc-flash-bmc 寫入 rofs-${current.standbySide} 並呼叫 fw_setenv bootside=${current.standbySide}`,
      };
    case 'Flashed':
      if (applyTime === 'OnReset') {
        return {
          stage: 'Rebooted',
          activeSide: current.standbySide,
          standbySide: current.activeSide,
          activation: 'Active',
          progress: 100,
          logLine: `手動重開機後，U-Boot 依 bootside=${current.standbySide} 載入新映像`,
        };
      }
      return {
        stage: 'Rebooted',
        activeSide: current.standbySide,
        standbySide: current.activeSide,
        activation: 'Active',
        progress: 100,
        logLine: `ApplyTime=Immediate：自動觸發 phosphor-state-manager 重開機，切換至 side ${current.standbySide}`,
      };
    case 'Rebooted':
      return {
        stage: 'Idle',
        activeSide: current.activeSide,
        standbySide: current.standbySide,
        activation: 'NotReady',
        progress: 0,
        logLine: '已重置模擬器，可重新測試下一輪雙映像更新',
      };
  }
}
