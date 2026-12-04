import { Activity, Fan, Thermometer } from 'lucide-react';
import type { SensorPidConfig } from '../../types/curriculum';
import { computePidAndThreshold } from '../../lib/simulators';
import { useVirtualBmc } from '../../context/VirtualBmcContext';
import { isInletTempOnline } from '../../lib/virtualBmc';

export function SensorPidWorkbench({ config: _config }: { config: SensorPidConfig }) {
  const { state, dispatch } = useVirtualBmc();
  const tempC = state.rawRegTempC;
  const fruPresent = state.fruPresent;
  const sensorFunctional = state.sensorFunctional;
  const manualMode = state.manualMode;
  const manualPwm = state.manualPwm;

  const sensorOk = isInletTempOnline(state);
  const pid = computePidAndThreshold(
    tempC,
    state.pidParams.targetTempC,
    state.warningHighC,
    state.criticalHighC,
    sensorOk,
  );

  const effectivePwm = manualMode ? manualPwm : pid.pwmPercent;
  const effectiveRpm = manualMode
    ? Math.round(1800 + (effectivePwm / 100) * 10200)
    : pid.rpm;

  const stateColor =
    pid.thresholdState === 'Failsafe' || pid.thresholdState === 'CriticalHigh'
      ? '#b23434'
      : pid.thresholdState === 'WarningHigh'
        ? '#c77d24'
        : '#167c5c';

  const tempBarWidth = Math.round(((Math.min(95, Math.max(20, tempC)) - 20) / 75) * 116);
  const spinDuration =
    effectivePwm > 0 ? `${(2.2 - (effectivePwm / 100) * 1.85).toFixed(2)}s` : '0s';

  const manualWarning = manualMode && (pid.thresholdState === 'CriticalHigh' || !sensorOk);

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
              進氣溫度：{tempC} °C（目標 {state.pidParams.targetTempC} °C）
            </span>
            <input
              type="range"
              min={20}
              max={95}
              value={tempC}
              onChange={(e) => dispatch({ type: 'SET_RAW_REG_TEMP', tempC: Number(e.target.value) })}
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
            fill={fruPresent ? '#fffdf8' : '#fbeaea'}
            stroke={fruPresent ? '#167c5c' : '#b23434'}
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
            fill={fruPresent ? '#167c5c' : '#b23434'}
          >
            {fruPresent ? 'Present · 已掃描' : 'Removed · 失聯'}
          </text>

          {/* Link 1 -> 2 */}
          <path
            d="M 158 64 L 194 64"
            stroke={fruPresent ? '#1f5ea8' : '#c7b8a1'}
            strokeWidth="2.2"
            strokeDasharray={fruPresent ? undefined : '4 3'}
            markerEnd="url(#pid-arrow)"
          />

          {/* 2. EntityManager */}
          <rect
            x="200"
            y="28"
            width="148"
            height="72"
            rx="10"
            fill={fruPresent ? '#e7f0fc' : '#f0ece4'}
            stroke={fruPresent ? '#1f5ea8' : '#b7a585'}
            strokeWidth="2"
          />
          <text x="274" y="52" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#173d6e">
            EntityManager
          </text>
          <text x="274" y="69" textAnchor="middle" fontSize="9.5" fill="#55637d">
            JSON Probe 組態
          </text>
          <text x="274" y="87" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1f5ea8">
            {fruPresent ? 'Configuration.* 上線' : '組態未發布'}
          </text>

          {/* Link 2 -> 3 */}
          <path
            d="M 274 100 L 274 134"
            stroke={fruPresent ? '#1f5ea8' : '#c7b8a1'}
            strokeWidth="2.2"
            strokeDasharray={fruPresent ? undefined : '4 3'}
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
            Sensor.Value · {sensorOk ? `${pid.tempC} °C` : 'NaN (ENXIO)'}
          </text>
          <rect x="216" y="187" width="116" height="9" rx="4.5" fill="#e9dfc9" />
          {sensorOk && (
            <rect x="216" y="187" width={tempBarWidth} height="9" rx="4.5" fill={stateColor} />
          )}
          <text x="274" y="214" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={stateColor}>
            Threshold: {pid.thresholdState}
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
            stroke={manualMode ? '#f0b65a' : pid.thresholdState === 'Failsafe' ? '#fca5a5' : '#4d5f7d'}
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
              : pid.thresholdState === 'Failsafe'
                ? 'Failsafe 100% 保護'
                : `Error = ${pid.errorC} °C`}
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
          <div className="metric-big">{sensorOk ? `${pid.tempC} °C` : 'NaN'}</div>
          <div className="wb-kv">
            <span>Threshold 狀態</span>
            <code>{pid.thresholdState}</code>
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
                : pid.thresholdState === 'Failsafe'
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
