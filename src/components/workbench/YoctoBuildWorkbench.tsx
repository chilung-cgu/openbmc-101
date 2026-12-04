import { useState } from 'react';
import { Cpu, HardDrive, Layers, RotateCcw, ShieldAlert, CheckCircle2 } from 'lucide-react';
import type { YoctoBuildConfig } from '../../types/curriculum';
import { computeYoctoImagePlan, simulateUbootBoot } from '../../lib/simulators';

const DISTRO_FEATURE_OPTIONS = [
  { id: 'phosphor-mmc', label: 'phosphor-mmc (eMMC 雙分區)' },
  { id: 'obmc-ubi-fs', label: 'obmc-ubi-fs (SPI-NOR UBI)' },
  { id: 'df-mctp', label: 'df-mctp (AF_MCTP 通道)' },
  { id: 'df-pldm', label: 'df-pldm (PLDM 協定堆疊)' },
];

export function YoctoBuildWorkbench({ config }: { config: YoctoBuildConfig }) {
  const [features, setFeatures] = useState<string[]>(config.defaultDistroFeatures);
  const [aspeedBound, setAspeedBound] = useState(true);
  const [selectedLayer, setSelectedLayer] = useState<'oe' | 'phosphor' | 'bsp'>('phosphor');

  // kernel-sysfs mode state
  const [dtsTempEnabled, setDtsTempEnabled] = useState(true);
  const [mctpKernelEnabled, setMctpKernelEnabled] = useState(true);
  const [rawRegTemp, setRawRegTemp] = useState(38);

  // uboot-bootside mode state
  const [bootside, setBootside] = useState<'a' | 'b'>('a');
  const [sideBHealthy, setSideBHealthy] = useState(true);
  const [bootNonce, setBootNonce] = useState(0);

  if (config.mode === 'layers') {
    const plan = computeYoctoImagePlan(features, aspeedBound);

    const toggleFeature = (id: string) => {
      setFeatures((prev) => {
        const exists = prev.includes(id);
        let next = exists ? prev.filter((f) => f !== id) : [...prev, id];
        if (!exists && id === 'phosphor-mmc') {
          next = next.filter((f) => f !== 'obmc-ubi-fs');
        } else if (!exists && id === 'obmc-ubi-fs') {
          next = next.filter((f) => f !== 'phosphor-mmc');
        }
        return next;
      });
    };

    return (
      <div className="wb-stack">
        <div className="wb-toolbar">
          <div className="wb-chip-group">
            {DISTRO_FEATURE_OPTIONS.map((opt) => {
              const active = features.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`wb-toggle ${active ? 'is-active' : ''}`}
                  onClick={() => toggleFeature(opt.id)}
                >
                  {opt.label}
                </button>
              );
            })}
            <button
              type="button"
              className={`wb-toggle ${aspeedBound ? 'is-active' : ''}`}
              onClick={() => setAspeedBound((v) => !v)}
            >
              meta-aspeed BSP
            </button>
          </div>
        </div>

        <div className="lab-mat">
          <svg viewBox="0 0 740 280" className="lab-svg" role="img" aria-label="Yocto Layer 與映像組裝視覺圖">
            <defs>
              <marker id="yocto-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#1f5ea8" />
              </marker>
            </defs>

            {/* 2.5D Stacked Layer Slabs (Left) */}
            <g onClick={() => setSelectedLayer('oe')} style={{ cursor: 'pointer' }}>
              <polygon
                points="40,210 230,210 260,185 70,185"
                fill={selectedLayer === 'oe' ? '#e5d6b8' : '#efe4cf'}
                stroke={selectedLayer === 'oe' ? '#1f5ea8' : '#b7a585'}
                strokeWidth={selectedLayer === 'oe' ? 2.2 : 1.3}
              />
              <text x="150" y="202" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
                1. openembedded-core / bitbake
              </text>
            </g>

            <g onClick={() => setSelectedLayer('phosphor')} style={{ cursor: 'pointer' }}>
              <polygon
                points="40,152 230,152 260,127 70,127"
                fill={selectedLayer === 'phosphor' ? '#d8e8fc' : '#e7f0fc'}
                stroke={selectedLayer === 'phosphor' ? '#1f5ea8' : '#7ba6d9'}
                strokeWidth={selectedLayer === 'phosphor' ? 2.4 : 1.4}
              />
              <text x="150" y="144" textAnchor="middle" fontSize="12" fontWeight="700" fill="#173d6e">
                2. meta-phosphor ({plan.packages.length} pkgs)
              </text>
            </g>

            <g onClick={() => setSelectedLayer('bsp')} style={{ cursor: 'pointer' }}>
              <polygon
                points="40,94 230,94 260,69 70,69"
                fill={aspeedBound ? (selectedLayer === 'bsp' ? '#fbe7c8' : '#fdf2df') : '#f0ece4'}
                stroke={aspeedBound ? (selectedLayer === 'bsp' ? '#b96b14' : '#d49d56') : '#c5bba8'}
                strokeDasharray={aspeedBound ? undefined : '4 3'}
                strokeWidth={selectedLayer === 'bsp' ? 2.4 : 1.4}
              />
              <text x="150" y="86" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
                {aspeedBound ? '3. meta-aspeed (SoC BSP)' : '3. meta-aspeed (已停用)'}
              </text>
            </g>

            {/* BitBake Compiler Funnel */}
            <path d="M 270 135 L 348 135" stroke="#1f5ea8" strokeWidth="2.4" markerEnd="url(#yocto-arrow)" />
            <circle cx="305" cy="135" r="4" fill="#1f5ea8" className="pulse-dot" />
            <rect x="356" y="102" width="110" height="66" rx="10" fill="#24304a" />
            <text x="411" y="131" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fffdf8">
              BitBake
            </text>
            <text x="411" y="149" textAnchor="middle" fontSize="10" fill="#a8c3ea">
              do_rootfs · fitImage
            </text>
            <path d="M 468 135 L 512 135" stroke="#167c5c" strokeWidth="2.4" markerEnd="url(#yocto-arrow)" />

            {/* Target Flash Chip (Right) */}
            <rect x="520" y="34" width="194" height="212" rx="12" fill="#202a3c" stroke="#455675" strokeWidth="2" />
            <text x="617" y="57" textAnchor="middle" fontSize="11" fontWeight="700" fill="#f6eddd">
              {features.includes('phosphor-mmc')
                ? 'eMMC Flash Chip'
                : features.includes('obmc-ubi-fs')
                  ? 'SPI-NOR UBI Flash'
                  : 'Static NOR Flash'}
            </text>
            {plan.partitions.map((p, idx) => (
              <g key={p.name}>
                <rect
                  x="534"
                  y={68 + idx * 42}
                  width="166"
                  height="34"
                  rx="6"
                  fill={p.highlight ? '#1d5444' : '#2e3c54'}
                  stroke={p.highlight ? '#4fd1a5' : '#4d5f7d'}
                />
                <text x="544" y={84 + idx * 42} fontSize="10.5" fontWeight="700" fill="#fffdf8">
                  {p.name}
                </text>
                <text x="544" y={97 + idx * 42} fontSize="9.2" fill="#c6d3e6">
                  {p.content}
                </text>
              </g>
            ))}
          </svg>
        </div>

        <div className="wb-grid-2">
          <div className="wb-card">
            <div className="wb-card-title">
              <Layers size={16} />
              <span>
                {selectedLayer === 'oe'
                  ? '基底層：openembedded-core'
                  : selectedLayer === 'phosphor'
                    ? '核心層：meta-phosphor'
                    : 'SoC BSP 層：meta-aspeed'}
              </span>
            </div>
            <p className="wb-note">
              {selectedLayer === 'oe'
                ? '提供 systemd、glibc、meson、python3 與 BitBake 編譯工具鏈。'
                : selectedLayer === 'phosphor'
                  ? '透過 packagegroup-obmc-apps.bb 依照 IMAGE_FEATURES / DISTRO_FEATURES 挑選 daemon。'
                  : '提供 linux-aspeed 與 u-boot-aspeed-sdk，決定核心驅動與雙映像環境變數。'}
            </p>
          </div>

          <div className="wb-card">
            <div className="wb-card-title">
              <HardDrive size={16} />
              <span>{plan.flashLayout}</span>
            </div>
            <div className="wb-pill-wrap">
              {plan.services.map((svc) => (
                <code key={svc} className="wb-code-pill">
                  {svc}
                </code>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (config.mode === 'kernel-sysfs') {
    const millideg = rawRegTemp * 1000;
    const heatColor = rawRegTemp >= 70 ? '#b23434' : rawRegTemp >= 50 ? '#c77d24' : '#167c5c';

    return (
      <div className="wb-stack">
        <div className="wb-toolbar">
          <div className="wb-chip-group">
            <button
              type="button"
              className={`wb-toggle ${dtsTempEnabled ? 'is-active' : ''}`}
              onClick={() => setDtsTempEnabled((v) => !v)}
            >
              DTS 啟用 tmp75@48
            </button>
            <button
              type="button"
              className={`wb-toggle ${mctpKernelEnabled ? 'is-active' : ''}`}
              onClick={() => setMctpKernelEnabled((v) => !v)}
            >
              CONFIG_MCTP=y (AF_MCTP)
            </button>
          </div>
          <label className="wb-slider-label">
            <span>實體 I2C 感測晶片溫度：{rawRegTemp} °C</span>
            <input
              type="range"
              min={20}
              max={85}
              value={rawRegTemp}
              onChange={(e) => setRawRegTemp(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="lab-mat">
          <svg viewBox="0 0 740 265" className="lab-svg" role="img" aria-label="Linux Kernel 硬體抽象電路圖">
            <defs>
              <marker id="kern-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#1f5ea8" />
              </marker>
            </defs>

            {/* Physical Sensors (Left) */}
            <rect x="26" y="34" width="166" height="82" rx="10" fill="#fffdf8" stroke={heatColor} strokeWidth="2" />
            <text x="109" y="58" textAnchor="middle" fontSize="12" fontWeight="700" fill="#24304a">
              TMP75 溫度晶片
            </text>
            <text x="109" y="75" textAnchor="middle" fontSize="10" fill="#55637d">
              I2C Bus 2 · Addr 0x48
            </text>
            <rect x="44" y="87" width="130" height="10" rx="5" fill="#e9dfc9" />
            <rect
              x="44"
              y="87"
              width={Math.round(((rawRegTemp - 20) / 65) * 130)}
              height="10"
              rx="5"
              fill={heatColor}
            />
            <text x="109" y="110" textAnchor="middle" fontSize="10" fontWeight="700" fill={heatColor}>
              Reg = {rawRegTemp} °C
            </text>

            <rect x="26" y="148" width="166" height="74" rx="10" fill="#fffdf8" stroke="#8595b0" strokeWidth="1.6" />
            <text x="109" y="176" textAnchor="middle" fontSize="12" fontWeight="700" fill="#24304a">
              Host / NIC 端點
            </text>
            <text x="109" y="196" textAnchor="middle" fontSize="10" fill="#55637d">
              MCTP over I2C / PCIe
            </text>

            {/* DTS Gate & Kernel SoC (Center) */}
            <path
              d="M 192 75 L 280 75"
              stroke={dtsTempEnabled ? heatColor : '#c7b8a1'}
              strokeWidth="2.5"
              strokeDasharray={dtsTempEnabled ? undefined : '5 4'}
            />
            {dtsTempEnabled && (
              <circle cx="236" cy="75" r="4.5" fill={heatColor} className="pulse-dot" />
            )}
            <rect
              x="212"
              y="55"
              width="58"
              height="40"
              rx="7"
              fill={dtsTempEnabled ? '#e4f4ee' : '#fbeaea'}
              stroke={dtsTempEnabled ? '#167c5c' : '#b23434'}
            />
            <text x="241" y="74" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#24304a">
              .dtb
            </text>
            <text x="241" y="87" textAnchor="middle" fontSize="8.5" fill="#55637d">
              {dtsTempEnabled ? 'okay' : 'disabled'}
            </text>

            <path
              d="M 192 185 L 280 185"
              stroke={mctpKernelEnabled ? '#1f5ea8' : '#c7b8a1'}
              strokeWidth="2.5"
              strokeDasharray={mctpKernelEnabled ? undefined : '5 4'}
            />
            {mctpKernelEnabled && (
              <circle cx="236" cy="185" r="4.5" fill="#1f5ea8" className="pulse-dot" />
            )}

            <rect x="284" y="28" width="186" height="202" rx="14" fill="#24304a" stroke="#42557a" strokeWidth="2" />
            <text x="377" y="54" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#fffdf8">
              openbmc/linux Kernel
            </text>
            <rect x="300" y="68" width="154" height="58" rx="8" fill={dtsTempEnabled ? '#1e4b45' : '#4a2b32'} />
            <text x="377" y="92" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fffdf8">
              lm75 hwmon driver
            </text>
            <text x="377" y="110" textAnchor="middle" fontSize="9.5" fill="#c9d8ec">
              {dtsTempEnabled ? '已綁定 / 轉為 millideg C' : '未註冊裝置 (無 sysfs)'}
            </text>

            <rect x="300" y="142" width="154" height="62" rx="8" fill={mctpKernelEnabled ? '#1c3e6b' : '#4a2b32'} />
            <text x="377" y="168" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fffdf8">
              MCTP Net Subsystem
            </text>
            <text x="377" y="186" textAnchor="middle" fontSize="9.5" fill="#c9d8ec">
              {mctpKernelEnabled ? 'mctpi2c2 (AF_MCTP)' : '核心未開啟 CONFIG_MCTP'}
            </text>

            {/* User Space Ports (Right) */}
            <path d="M 470 96 L 502 96" stroke="#1f5ea8" strokeWidth="2.2" markerEnd="url(#kern-arrow)" />
            <path d="M 470 172 L 502 172" stroke="#1f5ea8" strokeWidth="2.2" markerEnd="url(#kern-arrow)" />

            <rect x="508" y="34" width="212" height="94" rx="10" fill="#fffdf8" stroke="#1f5ea8" strokeWidth="1.6" />
            <text x="614" y="55" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1f5ea8">
              hwmon sysfs 檔案
            </text>
            <text x="614" y="73" textAnchor="middle" fontSize="9.2" fill="#24304a">
              /sys/class/hwmon/hwmon0/
            </text>
            <text x="614" y="87" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#24304a">
              temp1_input
            </text>
            <text x="614" y="112" textAnchor="middle" fontSize="12.5" fontWeight="800" fill={dtsTempEnabled ? '#167c5c' : '#b23434'}>
              {dtsTempEnabled ? `${millideg} (讀值正常)` : 'ENOENT 找不到檔案'}
            </text>

            <rect x="508" y="142" width="212" height="80" rx="10" fill="#fffdf8" stroke="#1f5ea8" strokeWidth="1.6" />
            <text x="614" y="166" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1f5ea8">
              User Space Socket
            </text>
            <text x="614" y="185" textAnchor="middle" fontSize="9.3" fill="#24304a">
              socket(AF_MCTP, SOCK_DGRAM)
            </text>
            <text x="614" y="206" textAnchor="middle" fontSize="10.5" fontWeight="700" fill={mctpKernelEnabled ? '#167c5c' : '#b23434'}>
              {mctpKernelEnabled ? 'pldmd 可直接收發' : 'EAFNOSUPPORT 失敗'}
            </text>
          </svg>
        </div>

        <div className="wb-card">
          <div className="wb-card-title">
            <Cpu size={16} />
            <span>實機對應觀察</span>
          </div>
          <div className="wb-terminal">
            <div>$ cat /sys/class/hwmon/hwmon0/temp1_input</div>
            <div className={dtsTempEnabled ? 'term-ok' : 'term-err'}>
              {dtsTempEnabled
                ? `${millideg}  # dbus-sensors 換算後發佈 ${rawRegTemp}.0 °C`
                : 'cat: /sys/class/hwmon/hwmon0/temp1_input: No such file or directory'}
            </div>
            <div style={{ marginTop: '0.55rem' }}>$ mctp link</div>
            <div className={mctpKernelEnabled ? 'term-ok' : 'term-err'}>
              {mctpKernelEnabled
                ? 'dev mctpi2c2 index 2 address 0x10 net 1 mtu 254  # pldmd 可開 AF_MCTP socket'
                : 'RTNETLINK / AF_MCTP not available (未啟用 CONFIG_MCTP)'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // uboot-bootside mode: Mechanical Railway Track Switch SVG
  const trace = simulateUbootBoot(bootside, sideBHealthy);
  const trackColorA = trace.actualBootSide === 'a' ? '#167c5c' : '#9ca7ba';
  const trackColorB =
    trace.actualBootSide === 'b' ? '#167c5c' : !sideBHealthy ? '#b23434' : '#9ca7ba';

  return (
    <div className="wb-stack">
      <div className="wb-toolbar">
        <div className="wb-chip-group">
          <button
            type="button"
            className={`wb-toggle ${bootside === 'a' ? 'is-active' : ''}`}
            onClick={() => {
              setBootside('a');
              setBootNonce((n) => n + 1);
            }}
          >
            fw_setenv bootside a
          </button>
          <button
            type="button"
            className={`wb-toggle ${bootside === 'b' ? 'is-active' : ''}`}
            onClick={() => {
              setBootside('b');
              setBootNonce((n) => n + 1);
            }}
          >
            fw_setenv bootside b
          </button>
          <button
            type="button"
            className={`wb-toggle ${sideBHealthy ? 'is-active' : ''}`}
            onClick={() => {
              setSideBHealthy((v) => !v);
              setBootNonce((n) => n + 1);
            }}
          >
            rofs-b 映像完整：{sideBHealthy ? '正常' : '損壞'}
          </button>
        </div>
        <button
          type="button"
          className="wb-action-btn"
          onClick={() => setBootNonce((n) => n + 1)}
        >
          <RotateCcw size={14} />
          <span>模擬重開機 (#{bootNonce + 1})</span>
        </button>
      </div>

      <div className="lab-mat">
        <svg viewBox="0 0 740 248" className="lab-svg" role="img" aria-label="U-Boot 雙映像鐵軌扳道切換圖">
          {/* SPL + u-boot-env Switch */}
          <rect x="24" y="82" width="166" height="84" rx="12" fill="#24304a" />
          <text x="107" y="109" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fffdf8">
            openbmc/u-boot
          </text>
          <text x="107" y="128" textAnchor="middle" fontSize="10" fill="#a8c3ea">
            bootsidecmd 扳道器
          </text>
          <rect x="44" y="138" width="126" height="20" rx="5" fill="#172033" />
          <text x="107" y="152" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#8ce9b5">
            bootside = {bootside}
          </text>

          {/* Railway Switch Lines */}
          <path
            d="M 190 112 C 250 112, 260 66, 326 66"
            fill="none"
            stroke={bootside === 'a' || trace.fallbackTriggered ? trackColorA : '#cbd3df'}
            strokeWidth={trace.actualBootSide === 'a' ? 3.5 : 2}
          />
          <path
            d="M 190 136 C 250 136, 260 182, 326 182"
            fill="none"
            stroke={bootside === 'b' ? trackColorB : '#cbd3df'}
            strokeWidth={bootside === 'b' ? 3.5 : 2}
            strokeDasharray={!sideBHealthy && bootside === 'b' ? '6 4' : undefined}
          />

          {/* Partition A */}
          <rect
            x="330"
            y="30"
            width="190"
            height="72"
            rx="10"
            fill={trace.actualBootSide === 'a' ? '#e4f4ee' : '#fffdf8'}
            stroke={trackColorA}
            strokeWidth={trace.actualBootSide === 'a' ? 2.4 : 1.4}
          />
          <text x="425" y="55" textAnchor="middle" fontSize="12" fontWeight="700" fill="#24304a">
            part 2 · rofs-a
          </text>
          <text x="425" y="75" textAnchor="middle" fontSize="10" fill="#55637d">
            {trace.actualBootSide === 'a' ? 'Active · 載入 fitImage' : 'Standby 備援映像'}
          </text>

          {/* Partition B */}
          <rect
            x="330"
            y="146"
            width="190"
            height="72"
            rx="10"
            fill={
              !sideBHealthy
                ? '#fbeaea'
                : trace.actualBootSide === 'b'
                  ? '#e4f4ee'
                  : '#fffdf8'
            }
            stroke={trackColorB}
            strokeWidth={trace.actualBootSide === 'b' || !sideBHealthy ? 2.4 : 1.4}
          />
          <text x="425" y="171" textAnchor="middle" fontSize="12" fontWeight="700" fill="#24304a">
            part 3 · rofs-b
          </text>
          <text x="425" y="191" textAnchor="middle" fontSize="10" fill={!sideBHealthy ? '#b23434' : '#55637d'}>
            {!sideBHealthy
              ? 'fitImage 損壞（無法開機）'
              : trace.actualBootSide === 'b'
                ? 'Active · 載入 fitImage'
                : 'Standby 待命映像'}
          </text>

          {/* Fallback diversion arrow if B failed */}
          {trace.fallbackTriggered && (
            <path
              d="M 425 146 L 425 106"
              fill="none"
              stroke="#c77d24"
              strokeWidth="2.8"
              strokeDasharray="4 3"
            />
          )}

          {/* Output to Linux */}
          <path
            d="M 520 66 C 555 66, 560 118, 588 118"
            fill="none"
            stroke={trace.actualBootSide === 'a' ? '#167c5c' : '#cbd3df'}
            strokeWidth={trace.actualBootSide === 'a' ? 3 : 1.5}
          />
          <path
            d="M 520 182 C 555 182, 560 130, 588 130"
            fill="none"
            stroke={trace.actualBootSide === 'b' ? '#167c5c' : '#cbd3df'}
            strokeWidth={trace.actualBootSide === 'b' ? 3 : 1.5}
          />

          <rect x="590" y="84" width="128" height="80" rx="12" fill="#e7f0fc" stroke="#1f5ea8" strokeWidth="2" />
          <text x="654" y="114" textAnchor="middle" fontSize="12" fontWeight="700" fill="#173d6e">
            openbmc/linux
          </text>
          <text x="654" y="133" textAnchor="middle" fontSize="10" fontWeight="700" fill="#167c5c">
            root={trace.rootfsLabel}
          </text>
        </svg>
      </div>

      <div className={`wb-status-banner ${trace.fallbackTriggered ? 'is-warn' : 'is-ok'}`}>
        {trace.fallbackTriggered ? <ShieldAlert size={16} /> : <CheckCircle2 size={16} />}
        <span>
          目標側：<code>bootside={trace.requestedSide}</code> → 實際開機：
          <code>PARTLABEL={trace.rootfsLabel}</code> (part {trace.bootpart})
        </span>
      </div>

      <div className="wb-card">
        <div className="wb-card-title">
          <HardDrive size={16} />
          <span>U-Boot bootsidecmd 開機執行序</span>
        </div>
        <ol className="wb-step-trace">
          {trace.steps.map((step, idx) => (
            <li key={step} className={trace.fallbackTriggered && idx === 1 ? 'is-fail' : 'is-pass'}>
              <code>{step}</code>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
