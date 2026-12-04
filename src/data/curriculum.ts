import type { ChapterMeta, LessonSpec } from '../types/curriculum';
import { CH1_LESSONS } from './chapters/ch1-bsp';
import { CH2_LESSONS } from './chapters/ch2-dbus';
import { CH3_LESSONS } from './chapters/ch3-sensors';
import { CH4_LESSONS } from './chapters/ch4-thermal-log';
import { CH5_LESSONS } from './chapters/ch5-state';
import { CH6_LESSONS } from './chapters/ch6-redfish';
import { CH7_LESSONS } from './chapters/ch7-pldm-ipmi';
import { CH8_LESSONS } from './chapters/ch8-update-debug';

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
    phase: 1,
  },
  {
    id: 'ch4-thermal-log',
    order: 4,
    title: 'Ch4. 散熱控制與錯誤日誌',
    subtitle: 'phosphor-pid-control · phosphor-logging',
    phase: 1,
  },
  {
    id: 'ch5-state',
    order: 5,
    title: 'Ch5. 電源與系統狀態機',
    subtitle: 'phosphor-state-manager · systemd targets',
    phase: 1,
  },
  {
    id: 'ch6-redfish',
    order: 6,
    title: 'Ch6. 對外管理入口 Redfish',
    subtitle: 'bmcweb · ObjectMapper · PAM/mTLS',
    phase: 1,
  },
  {
    id: 'ch7-pldm-ipmi',
    order: 7,
    title: 'Ch7. 帶外協定 PLDM 與 IPMI',
    subtitle: 'pldm · libpldm · phosphor-host-ipmid',
    phase: 1,
  },
  {
    id: 'ch8-update-debug',
    order: 8,
    title: 'Ch8. 韌體更新與端對端實戰',
    subtitle: 'phosphor-bmc-code-mgmt · 全系統除錯路徑',
    phase: 1,
  },
];

export const LESSONS: LessonSpec[] = [
  ...CH1_LESSONS,
  ...CH2_LESSONS,
  ...CH3_LESSONS,
  ...CH4_LESSONS,
  ...CH5_LESSONS,
  ...CH6_LESSONS,
  ...CH7_LESSONS,
  ...CH8_LESSONS,
];

export function getLessonById(id: string): LessonSpec | undefined {
  return LESSONS.find((l) => l.id === id);
}

export function getLessonsByChapter(chapterId: string): LessonSpec[] {
  return LESSONS.filter((l) => l.chapterId === chapterId).sort((a, b) => a.order - b.order);
}
