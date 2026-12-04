import type { ChapterMeta, LessonSpec } from '../types/curriculum';
import { CH1_LESSONS } from './chapters/ch1-bsp';
import { CH2_LESSONS } from './chapters/ch2-dbus';

export const CHAPTERS: ChapterMeta[] = [
  {
    id: 'ch1-bsp',
    order: 1,
    title: 'Ch1. Yocto 建置骨架與底層 BSP',
    subtitle: 'openbmc/openbmc · linux · u-boot',
    phase: 1,
  },
  {
    id: 'ch2-dbus',
    order: 2,
    title: 'Ch2. D-Bus 溝通中樞',
    subtitle: 'phosphor-dbus-interfaces · sdbusplus · phosphor-objmgr',
    phase: 1,
  },
  {
    id: 'ch3-sensors',
    order: 3,
    title: 'Ch3. 硬體探索與感測器管線',
    subtitle: 'entity-manager · dbus-sensors',
    phase: 2,
    plannedLessonTitles: [
      '3.1 FruDevice 掃描 I2C EEPROM',
      '3.2 EntityManager JSON Probe 與動態組態',
      '3.3 dbus-sensors 訂閱機制與多合一服務',
      '3.4 Sensor.Value 與 Threshold 警報狀態',
    ],
  },
  {
    id: 'ch4-thermal-log',
    order: 4,
    title: 'Ch4. 散熱控制與錯誤日誌',
    subtitle: 'phosphor-pid-control · phosphor-logging',
    phase: 2,
    plannedLessonTitles: [
      '4.1 swampd PID 閉迴路調速原理',
      '4.2 Failsafe PWM 與手動／自動切換',
      '4.3 phosphor-logging 結構化事件與 SEL',
    ],
  },
  {
    id: 'ch5-state',
    order: 5,
    title: 'Ch5. 電源與系統狀態機',
    subtitle: 'phosphor-state-manager · systemd targets',
    phase: 2,
    plannedLessonTitles: [
      '5.1 三層狀態模型：BMC / Chassis / Host',
      '5.2 obmc-*@.target 開關機時序編排',
      '5.3 斷電恢復（APR）、Quiesce 與軟關機',
    ],
  },
  {
    id: 'ch6-redfish',
    order: 6,
    title: 'Ch6. 對外管理入口 Redfish',
    subtitle: 'bmcweb · ObjectMapper · PAM/mTLS',
    phase: 2,
    plannedLessonTitles: [
      '6.1 bmcweb 單一非同步入口與認證',
      '6.2 Redfish GET 如何透過 ObjectMapper 聚合 D-Bus',
      '6.3 Redfish Reset 動作與 LogServices 對應',
    ],
  },
  {
    id: 'ch7-pldm-ipmi',
    order: 7,
    title: 'Ch7. 帶外協定 PLDM 與 IPMI',
    subtitle: 'pldm · libpldm · phosphor-host-ipmid',
    phase: 2,
    plannedLessonTitles: [
      '7.1 AF_MCTP 與 libpldm 封包編解碼',
      '7.2 pldmd 如何把遠端 PDR 與感測器橋接進 D-Bus',
      '7.3 phosphor-host-ipmid 橋接 KCS / RMCP+',
      '7.4 PLDM 與 IPMI 軟關機與協定共存',
    ],
  },
  {
    id: 'ch8-update-debug',
    order: 8,
    title: 'Ch8. 韌體更新與端對端實戰',
    subtitle: 'phosphor-bmc-code-mgmt · 全系統除錯路徑',
    phase: 2,
    plannedLessonTitles: [
      '8.1 Software.Version 清冊、下載與驗簽',
      '8.2 obmc-flash-* 寫入備用分區與 bootside 切換',
      '8.3 端對端除錯：風扇飆轉回推感測鏈',
      '8.4 端對端除錯：開機失敗回推狀態與 PLDM',
    ],
  },
];

export const LESSONS: LessonSpec[] = [...CH1_LESSONS, ...CH2_LESSONS];

export function getLessonById(id: string): LessonSpec | undefined {
  return LESSONS.find((l) => l.id === id);
}

export function getLessonsByChapter(chapterId: string): LessonSpec[] {
  return LESSONS.filter((l) => l.chapterId === chapterId).sort((a, b) => a.order - b.order);
}
