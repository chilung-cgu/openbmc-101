import { useState } from 'react';
import { Activity, Fan, Thermometer } from 'lucide-react';
import type { SensorPidConfig } from '../../types/curriculum';
import { computePidAndThreshold } from '../../lib/simulators';

export function SensorPidWorkbench({ config }: { config: SensorPidConfig }) {
  const [tempC, setTempC] = useState(config.defaultTempC);
  const [fruPresent, setFruPresent] = useState(config.fruPresent);
  const [sensorFunctional, setSensorFunctional] = useState(true);

  const pid = computePidAndThreshold(
    tempC,
    config.targetTempC,
    config.warningHighC,
    config.criticalHighC,
    fruPresent && sensorFunctional,
  );

  return (
    <div className="wb-stack">
      <div className="wb-toolbar">
        <div className="wb-chip-group">
          <button
            type="button"
            className={`wb-toggle ${fruPresent ? 'is-active' : ''}`}
            onClick={() => setFruPresent((v) => !v)}
          >
            FRU EEPROM 在位：{fruPresent ? 'Present' : 'Removed'}
          </button>
          <button
            type="button"
            className={`wb-toggle ${sensorFunctional ? 'is-active' : ''}`}
            onClick={() => setSensorFunctional((v) => !v)}
          >
            hwmon 讀取狀態：{sensorFunctional ? 'Functional' : 'ENXIO 失敗'}
          </button>
        </div>

        <label className="wb-slider-label">
          <span>進氣溫度：{tempC} °C（目標 {config.targetTempC} °C）</span>
          <input
            type="range"
            min={20}
            max={95}
            value={tempC}
            onChange={(e) => setTempC(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="wb-grid-3">
        <div className="wb-card">
          <div className="wb-card-title">
            <Thermometer size={16} />
            <span>dbus-sensors 狀態</span>
          </div>
          <div className="metric-big">{fruPresent && sensorFunctional ? `${pid.tempC} °C` : 'NaN'}</div>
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
          <div className="metric-big">{pid.pwmPercent}% PWM</div>
          <div className="wb-kv">
            <span>模式</span>
            <code>{pid.thresholdState === 'Failsafe' ? 'Failsafe (100%)' : 'PID Closed-Loop'}</code>
          </div>
        </div>

        <div className="wb-card">
          <div className="wb-card-title">
            <Fan size={16} />
            <span>風扇轉速回饋</span>
          </div>
          <div className="metric-big">{pid.rpm} RPM</div>
          <div className="wb-kv">
            <span>sysfs 節點</span>
            <code>/sys/class/hwmon/hwmon1/pwm1</code>
          </div>
        </div>
      </div>
    </div>
  );
}
