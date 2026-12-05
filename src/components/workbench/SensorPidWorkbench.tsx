import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Fan, Flame, Pause, Play, RotateCcw, StepForward, Thermometer } from 'lucide-react';
import type { SensorPidConfig } from '../../types/curriculum';
import { useVirtualBmc } from '../../context/VirtualBmcContext';
import { isFruDetected, isInletTempOnline } from '../../lib/virtualBmc';
import {
  evaluateThresholdState,
  generateInitialPidHistory,
  pwmToRpm,
  stepThermalPid,
  type PidSimState,
  type PidStepInput,
} from '../../lib/pidSimulation';
import './workbench-v1.css';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function SensorPidWorkbench({ config }: { config: SensorPidConfig }) {
  const { state, dispatch } = useVirtualBmc();
  const showOsc = config.showPidOscilloscope !== false;
  const tempC = state.rawRegTempC;
  const fruPresent = state.fruPresent;
  const sensorFunctional = state.sensorFunctional;
  const manualMode = state.manualMode;
  const manualPwm = state.manualPwm;
  const { kp, ki, kd, targetTempC, loadWatts } = state.pidParams;

  const fruDetected = isFruDetected(state);
  const sensorOk = isInletTempOnline(state);

  const pidInput: PidStepInput = useMemo(
    () => ({
      kp,
      ki,
      kd,
      targetTempC,
      loadWatts,
      manualMode,
      manualPwm,
      sensorOk,
      warningHighC: state.warningHighC,
      criticalHighC: state.criticalHighC,
    }),
    [kp, ki, kd, targetTempC, loadWatts, manualMode, manualPwm, sensorOk, state.warningHighC, state.criticalHighC],
  );

  const [pidSim, setPidSim] = useState<PidSimState>(() =>
    generateInitialPidHistory(tempC, pidInput, 24),
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(() => !prefersReducedMotion());
  const lastExternalTempRef = useRef<number>(tempC);

  // Sync external temperature changes (e.g. slider or Shell / reset)
  useEffect(() => {
    if (Math.abs(tempC - lastExternalTempRef.current) > 0.05) {
      lastExternalTempRef.current = tempC;
      setPidSim((prev) => ({
        ...prev,
        tempC,
        thresholdState: evaluateThresholdState(
          tempC,
          state.warningHighC,
          state.criticalHighC,
          sensorOk,
        ),
      }));
    }
  }, [tempC, sensorOk, state.warningHighC, state.criticalHighC]);

  // Continuous physics loop
  useEffect(() => {
    if (!isPlaying) return;
    const id = setInterval(() => {
      setPidSim((prev) => stepThermalPid(prev, pidInput));
    }, 700);
    return () => clearInterval(id);
  }, [isPlaying, pidInput]);

  const effectiveTempC = pidSim.tempC;
  const effectiveThreshold = evaluateThresholdState(
    effectiveTempC,
    state.warningHighC,
    state.criticalHighC,
    sensorOk,
  );
  const effectivePwm = manualMode ? manualPwm : !sensorOk ? 100 : pidSim.pwmPercent;
  const effectiveRpm = pwmToRpm(effectivePwm);
  const errorC = Number((effectiveTempC - targetTempC).toFixed(1));

  const stateColor =
    effectiveThreshold === 'Failsafe' || effectiveThreshold === 'CriticalHigh'
      ? '#b23434'
      : effectiveThreshold === 'WarningHigh'
        ? '#c77d24'
        : '#167c5c';

  const tempBarWidth = Math.round(((Math.min(95, Math.max(20, effectiveTempC)) - 20) / 75) * 116);
  const spinDuration =
    effectivePwm > 0 ? `${(2.2 - (effectivePwm / 100) * 1.85).toFixed(2)}s` : '0s';
  const manualWarning = manualMode && (effectiveThreshold === 'CriticalHigh' || !sensorOk);

  // Oscilloscope SVG geometry (680 x 190)
  const oscW = 680;
  const oscH = 190;
  const padL = 42;
  const padR = 42;
  const padT = 16;
  const padB = 26;
  const plotW = oscW - padL - padR;
  const plotH = oscH - padT - padB;
  const history = pidSim.history;
  const count = Math.max(1, history.length);

  const mapX = (idx: number) =>
    count <= 1 ? padL : padL + (idx / (count - 1)) * plotW;
  const mapTempY = (t: number) => {
    const norm = Math.max(0, Math.min(1, (t - 20) / 80)); // 20..100 °C
    return padT + (1 - norm) * plotH;
  };
  const mapPwmY = (p: number) => {
    const norm = Math.max(0, Math.min(1, p / 100)); // 0..100 %
    return padT + (1 - norm) * plotH;
  };

  const tempPoints = history.map((pt, i) => `${mapX(i).toFixed(1)},${mapTempY(pt.tempC).toFixed(1)}`).join(' ');
  const targetY = mapTempY(targetTempC).toFixed(1);
  const pwmLinePoints = history.map((pt, i) => `${mapX(i).toFixed(1)},${mapPwmY(pt.pwmPercent).toFixed(1)}`).join(' ');
  const pwmAreaPath =
    history.length > 0
      ? `M ${mapX(0).toFixed(1)},${(padT + plotH).toFixed(1)} ` +
        history.map((pt, i) => `L ${mapX(i).toFixed(1)},${mapPwmY(pt.pwmPercent).toFixed(1)}`).join(' ') +
        ` L ${mapX(history.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} Z`
      : '';

  const isBurstActive = loadWatts >= 90;

  return (
    <div className="wb-stack">
      <div className="wb-toolbar">
        <div className="wb-chip-group">
          <button
            type="button"
            className={`wb-toggle ${fruPresent ? 'is-active' : ''}`}
            onClick={() => dispatch({ type: 'TOGGLE_FRU_PRESENT' })}
          >
            FRU EEPROM 在位：{fruPresent ? 'Present' : 'Removed'}
          </button>
          <button
            type="button"
            className={`wb-toggle ${sensorFunctional ? 'is-active' : ''}`}
            onClick={() => dispatch({ type: 'TOGGLE_SENSOR_FUNCTIONAL' })}
          >
            hwmon 讀取狀態：{sensorFunctional ? 'Functional' : 'ENXIO 失敗'}
          </button>
          <button
            type="button"
            className={`wb-toggle ${manualMode ? 'is-active' : ''}`}
            onClick={() => dispatch({ type: 'SET_MANUAL_MODE', manual: !manualMode })}
          >
            Control.Mode.Manual：{manualMode ? 'true (手動接管)' : 'false (Auto PID)'}
          </button>
        </div>

        <div className="wb-chip-group">
          <label className="wb-slider-label">
            <span>
              進氣溫度：{Math.round(effectiveTempC)} °C（目標 {targetTempC} °C）
            </span>
            <input
              type="range"
              min={20}
              max={95}
              value={Math.round(effectiveTempC)}
              onChange={(e) => {
                const next = Number(e.target.value);
                lastExternalTempRef.current = next;
                dispatch({ type: 'SET_RAW_REG_TEMP', tempC: next });
                setPidSim((prev) => ({
                  ...prev,
                  tempC: next,
                  thresholdState: evaluateThresholdState(
                    next,
                    state.warningHighC,
                    state.criticalHighC,
                    sensorOk,
                  ),
                }));
              }}
            />
          </label>
          {manualMode && (
            <label className="wb-slider-label">
              <span>手動 PWM 覆寫：{manualPwm}%</span>
              <input
                type="range"
                min={20}
                max={100}
                value={manualPwm}
                onChange={(e) => dispatch({ type: 'SET_MANUAL_PWM', pwm: Number(e.target.value) })}
              />
            </label>
          )}
        </div>
      </div>

      {/* Real-time PID Physics Oscilloscope (shown in thermal PID lessons, hidden in Ch3.3/3.4) */}
      {showOsc ? (
        <div className="pid-osc-wrap">
        <div className="pid-osc-header">
          <div className="pid-osc-title">
            即時 PID 波形示波器（離散熱模型 · 熱負載 {loadWatts} W · Tick #{pidSim.tick}）
          </div>
          <div className="pid-osc-legend">
            <span className="pid-legend-chip">
              <span className="pid-legend-swatch" style={{ background: stateColor }} />
              Temp (°C)
            </span>
            <span className="pid-legend-chip">
              <span className="pid-legend-swatch" style={{ background: '#9e5a0c' }} />
              Target ({targetTempC} °C)
            </span>
            <span className="pid-legend-chip">
              <span className="pid-legend-swatch" style={{ background: '#1f5ea8' }} />
              PWM (%)
            </span>
          </div>
        </div>

        <div className="wb-chip-group">
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => setIsPlaying((p) => !p)}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            <span>{isPlaying ? '暫停波形' : '播放波形'}</span>
          </button>
          <button
            type="button"
            className="wb-toggle"
            onClick={() => setPidSim((prev) => stepThermalPid(prev, pidInput))}
          >
            <StepForward size={14} />
            <span>單步推進 (+1s)</span>
          </button>
          <button
            type="button"
            className="wb-toggle"
            onClick={() => setPidSim(generateInitialPidHistory(tempC, pidInput, 24))}
          >
            <RotateCcw size={14} />
            <span>重置波形</span>
          </button>
          <button
            type="button"
            className={`wb-toggle ${isBurstActive ? 'is-active' : ''}`}
            onClick={() =>
              dispatch({
                type: 'SET_PID_PARAMS',
                params: { loadWatts: isBurstActive ? 60 : 100 },
              })
            }
          >
            <Flame size={14} />
            <span>{isBurstActive ? '已注入 +40W 熱負載 (100W)' : '注入 +40W 熱負載突波'}</span>
          </button>
        </div>

        <svg
          viewBox={`0 0 ${oscW} ${oscH}`}
          className="pid-osc-svg"
          role="img"
          aria-label="即時 PID 溫度與風扇 PWM 波形示波器"
        >
          {/* Grid lines */}
          {[20, 40, 60, 80, 100].map((t) => {
            const y = mapTempY(t);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={oscW - padR} y2={y} stroke="#ebe3d2" strokeWidth="1" />
                <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#55637d">
                  {t}°C
                </text>
              </g>
            );
          })}
          {[0, 50, 100].map((p) => {
            const y = mapPwmY(p);
            return (
              <text key={p} x={oscW - padR + 6} y={y + 3} textAnchor="start" fontSize="9" fill="#1f5ea8">
                {p}%
              </text>
            );
          })}

          {/* PWM Area & Curve */}
          {pwmAreaPath && <path d={pwmAreaPath} fill="rgba(31, 94, 168, 0.14)" />}
          {pwmLinePoints && (
            <polyline fill="none" stroke="#1f5ea8" strokeWidth="1.6" points={pwmLinePoints} />
          )}

          {/* Target dashed line */}
          <line
            x1={padL}
            y1={targetY}
            x2={oscW - padR}
            y2={targetY}
            stroke="#9e5a0c"
            strokeWidth="1.4"
            strokeDasharray="5 4"
          />

          {/* Temp curve */}
          {tempPoints && (
            <polyline fill="none" stroke={stateColor} strokeWidth="2.4" points={tempPoints} />
          )}

          <text x={padL} y={oscH - 6} fontSize="9" fill="#55637d">
            過去 {history.length} 拍 (最近 60s 視窗)
          </text>
          <text x={oscW - padR} y={oscH - 6} textAnchor="end" fontSize="9" fontWeight="700" fill={stateColor}>
            目前：{effectiveTempC.toFixed(1)} °C · {effectivePwm}% PWM
          </text>
        </svg>

        <div className="pid-gains-grid">
          <div className="pid-gain-card">
            <label htmlFor="pid-kp">
              <span>Kp (比例)</span>
              <span>{kp.toFixed(1)}</span>
            </label>
            <input
              id="pid-kp"
              type="range"
              min={0.5}
              max={5}
              step={0.1}
              value={kp}
              onChange={(e) =>
                dispatch({ type: 'SET_PID_PARAMS', params: { kp: Number(e.target.value) } })
              }
            />
          </div>
          <div className="pid-gain-card">
            <label htmlFor="pid-ki">
              <span>Ki (積分)</span>
              <span>{ki.toFixed(2)}</span>
            </label>
            <input
              id="pid-ki"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={ki}
              onChange={(e) =>
                dispatch({ type: 'SET_PID_PARAMS', params: { ki: Number(e.target.value) } })
              }
            />
          </div>
          <div className="pid-gain-card">
            <label htmlFor="pid-kd">
              <span>Kd (微分)</span>
              <span>{kd.toFixed(1)}</span>
            </label>
            <input
              id="pid-kd"
              type="range"
              min={0}
              max={3}
              step={0.1}
              value={kd}
              onChange={(e) =>
                dispatch({ type: 'SET_PID_PARAMS', params: { kd: Number(e.target.value) } })
              }
            />
          </div>
          <div className="pid-gain-card">
            <label htmlFor="pid-target">
              <span>Target °C</span>
              <span>{targetTempC} °C</span>
            </label>
            <input
              id="pid-target"
              type="range"
              min={35}
              max={65}
              step={1}
              value={targetTempC}
              onChange={(e) =>
                dispatch({ type: 'SET_PID_PARAMS', params: { targetTempC: Number(e.target.value) } })
              }
            />
          </div>
        </div>
      </div>
      ) : (
        <div className="pid-osc-wrap">
          <div className="pid-osc-header">
            <div className="pid-osc-title">
              dbus-sensors 屬性與警報閾值狀態契約（無需超前顯示 PID 調參）
            </div>
          </div>
          <div className="wb-grid-3">
            <div className="wb-kv">
              <span>Available</span>
              <code>{String(fruDetected)}</code>
            </div>
            <div className="wb-kv">
              <span>Functional</span>
              <code>{String(sensorOk)}</code>
            </div>
            <div className="wb-kv">
              <span>WarningHigh / CriticalHigh</span>
              <code>
                {state.warningHighC} °C / {state.criticalHighC} °C
              </code>
            </div>
          </div>
        </div>
      )}

      <div className="lab-mat">
        <svg
          viewBox="0 0 740 248"
          className="lab-svg"
          role="img"
          aria-label="Sensor 探索與 swampd PID 風扇調速電路圖"
        >
          <defs>
            <marker
              id="pid-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#1f5ea8" />
            </marker>
          </defs>

          {/* 1. FRU EEPROM */}
          <rect
            x="22"
            y="28"
            width="136"
            height="72"
            rx="10"
            fill={fruDetected ? '#fffdf8' : '#fbeaea'}
            stroke={fruDetected ? '#167c5c' : '#b23434'}
            strokeWidth="2"
          />
          <text x="90" y="52" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
            FRU EEPROM
          </text>
          <text x="90" y="69" textAnchor="middle" fontSize="9.5" fill="#55637d">
            FruDevice (I2C)
          </text>
          <text
            x="90"
            y="87"
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="700"
            fill={fruDetected ? '#167c5c' : '#b23434'}
          >
            {fruDetected
              ? 'Present · 已掃描'
              : fruPresent && state.blacklistedBuses.includes(2)
                ? 'Bus 2 黑名單阻斷'
                : 'Removed · 失聯'}
          </text>

          {/* Link 1 -> 2 */}
          <path
            d="M 158 64 L 194 64"
            stroke={fruDetected ? '#1f5ea8' : '#c7b8a1'}
            strokeWidth="2.2"
            strokeDasharray={fruDetected ? undefined : '4 3'}
            markerEnd="url(#pid-arrow)"
          />

          {/* 2. EntityManager */}
          <rect
            x="200"
            y="28"
            width="148"
            height="72"
            rx="10"
            fill={fruDetected ? '#e7f0fc' : '#f0ece4'}
            stroke={fruDetected ? '#1f5ea8' : '#b7a585'}
            strokeWidth="2"
          />
          <text x="274" y="52" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#173d6e">
            EntityManager
          </text>
          <text x="274" y="69" textAnchor="middle" fontSize="9.5" fill="#55637d">
            JSON Probe 組態
          </text>
          <text x="274" y="87" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1f5ea8">
            {fruDetected ? 'Configuration.* 上線' : '組態未發布'}
          </text>

          {/* Link 2 -> 3 */}
          <path
            d="M 274 100 L 274 134"
            stroke={fruDetected ? '#1f5ea8' : '#c7b8a1'}
            strokeWidth="2.2"
            strokeDasharray={fruDetected ? undefined : '4 3'}
            markerEnd="url(#pid-arrow)"
          />

          {/* 3. dbus-sensors (sysfs hwmon) */}
          <rect
            x="194"
            y="140"
            width="160"
            height="86"
            rx="10"
            fill="#fffdf8"
            stroke={stateColor}
            strokeWidth="2.2"
          />
          <text x="274" y="161" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
            dbus-sensors (hwmon)
          </text>
          <text x="274" y="177" textAnchor="middle" fontSize="9.2" fill="#55637d">
            Sensor.Value · {sensorOk ? `${effectiveTempC.toFixed(1)} °C` : 'NaN (ENXIO)'}
          </text>
          <rect x="216" y="187" width="116" height="9" rx="4.5" fill="#e9dfc9" />
          {sensorOk && (
            <rect x="216" y="187" width={tempBarWidth} height="9" rx="4.5" fill={stateColor} />
          )}
          <text x="274" y="214" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={stateColor}>
            Threshold: {effectiveThreshold}
          </text>

          {/* Link 3 -> 4 */}
          <path d="M 354 183 L 402 183" stroke="#1f5ea8" strokeWidth="2.4" markerEnd="url(#pid-arrow)" />
          <circle cx="378" cy="183" r="4" fill={stateColor} className="pulse-dot" />

          {/* 4. swampd (State.FanCtrl / zone0) */}
          <rect
            x="408"
            y="136"
            width="164"
            height="92"
            rx="10"
            fill={manualMode ? '#3b2b18' : '#24304a'}
            stroke={manualMode ? '#f0b65a' : effectiveThreshold === 'Failsafe' ? '#fca5a5' : '#4d5f7d'}
            strokeWidth="2"
          />
          <text x="490" y="159" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fffdf8">
            swampd (PID)
          </text>
          <text x="490" y="176" textAnchor="middle" fontSize="9.2" fill="#a8c3ea">
            State.FanCtrl · zone0
          </text>
          <text
            x="490"
            y="196"
            textAnchor="middle"
            fontSize="13"
            fontWeight="800"
            fill={manualMode ? '#f7c97e' : '#8ce9b5'}
          >
            {effectivePwm}% PWM
          </text>
          <text x="490" y="214" textAnchor="middle" fontSize="9" fill="#f6eddd">
            {manualMode
              ? 'Manual Override (手動)'
              : effectiveThreshold === 'Failsafe'
                ? 'Failsafe 100% 保護'
                : `Error = ${errorC} °C`}
          </text>

          {/* Link 4 -> 5 */}
          <path d="M 572 183 L 606 183" stroke="#167c5c" strokeWidth="2.4" markerEnd="url(#pid-arrow)" />

          {/* 5. Animated PWM Fan Rotor */}
          <rect x="612" y="34" width="108" height="194" rx="12" fill="#202a3c" stroke="#455675" strokeWidth="2" />
          <text x="666" y="57" textAnchor="middle" fontSize="11" fontWeight="700" fill="#f6eddd">
            PWM 風扇
          </text>
          <circle cx="666" cy="120" r="38" fill="#172030" stroke="#4d5f7d" strokeWidth="2" />
          <g
            className="fan-rotor"
            style={{
              animationDuration: spinDuration,
              animationPlayState: effectivePwm > 0 ? 'running' : 'paused',
            }}
          >
            <path d="M 666 120 C 660 95, 675 86, 678 106 Z" fill="#4fd1a5" />
            <path d="M 666 120 C 691 114, 700 129, 680 132 Z" fill="#4fd1a5" />
            <path d="M 666 120 C 672 145, 657 154, 654 134 Z" fill="#4fd1a5" />
            <path d="M 666 120 C 641 126, 632 111, 652 108 Z" fill="#4fd1a5" />
            <circle cx="666" cy="120" r="6" fill="#fffdf8" />
          </g>
          <text x="666" y="182" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#8ce9b5">
            {effectiveRpm} RPM
          </text>
          <text x="666" y="202" textAnchor="middle" fontSize="9" fill="#c6d3e6">
            hwmon1/pwm1
          </text>
        </svg>
      </div>

      {manualWarning && (
        <div className="wb-status-banner is-warn">
          <span>
            注意：目前處於 Manual=true 手動接管模式，即使溫度過高或感測器失效，PID 與 Failsafe 自動保護也不會主動拉升 PWM！
          </span>
        </div>
      )}

      <div className="wb-grid-3">
        <div className="wb-card">
          <div className="wb-card-title">
            <Thermometer size={16} />
            <span>dbus-sensors 狀態</span>
          </div>
          <div className="metric-big">{sensorOk ? `${effectiveTempC.toFixed(1)} °C` : 'NaN'}</div>
          <div className="wb-kv">
            <span>Threshold 狀態</span>
            <code>{effectiveThreshold}</code>
          </div>
        </div>

        <div className="wb-card">
          <div className="wb-card-title">
            <Activity size={16} />
            <span>swampd PID 輸出</span>
          </div>
          <div className="metric-big">{effectivePwm}% PWM</div>
          <div className="wb-kv">
            <span>模式</span>
            <code>
              {manualMode
                ? 'Manual Override (Control.Mode.Manual=true)'
                : effectiveThreshold === 'Failsafe'
                  ? 'Failsafe (100%)'
                  : 'PID Closed-Loop'}
            </code>
          </div>
        </div>

        <div className="wb-card">
          <div className="wb-card-title">
            <Fan size={16} />
            <span>風扇轉速回饋</span>
          </div>
          <div className="metric-big">{effectiveRpm} RPM</div>
          <div className="wb-kv">
            <span>sysfs 節點</span>
            <code>/sys/class/hwmon/hwmon1/pwm1</code>
          </div>
        </div>
      </div>
    </div>
  );
}
