import { AlertTriangle, CheckCircle2, FileText, Trash2 } from 'lucide-react';
import { useVirtualBmc } from '../../context/VirtualBmcContext';
import './workbench-v1.css';

export function LoggingSelWorkbench() {
  const { state, dispatch } = useVirtualBmc();
  const entries = state.loggingEntries;
  const unresolvedCount = entries.filter((e) => !e.resolved).length;

  const redfishPayload = JSON.stringify(
    {
      '@odata.id': '/redfish/v1/Systems/system/LogServices/EventLog/Entries',
      'Members@odata.count': entries.length,
      Members: entries.map((e) => ({
        Id: String(e.id),
        Severity: e.severity,
        Message: e.message,
        Resolved: e.resolved,
        Created: e.timestamp,
      })),
    },
    null,
    2,
  );

  return (
    <div className="wb-stack">
      <div className="wb-toolbar">
        <div className="wb-chip-group">
          <button
            type="button"
            className="wb-action-btn is-danger"
            onClick={() =>
              dispatch({
                type: 'CREATE_LOGGING_ENTRY',
                message: 'xyz.openbmc_project.Sensor.Threshold.Error.Critical',
                severity: 'Critical',
                source: 'xyz.openbmc_project.HwmonTempSensor',
                additionalData: 'SENSOR_DATA=89.0°C THRESHOLD_HIGH=85.0°C',
              })
            }
          >
            <AlertTriangle size={14} />
            <span>觸發溫度越線 Critical</span>
          </button>
          <button
            type="button"
            className="wb-action-btn"
            onClick={() =>
              dispatch({
                type: 'CREATE_LOGGING_ENTRY',
                message: 'xyz.openbmc_project.State.Host.Error.Timeout',
                severity: 'Error',
                source: 'xyz.openbmc_project.State.Host',
                additionalData: 'TIMEOUT_SEC=120 ACTION=HostQuiesce',
              })
            }
          >
            <span>觸發 Host Quiesce 異常</span>
          </button>
          <button
            type="button"
            className="wb-action-btn"
            onClick={() =>
              dispatch({
                type: 'CREATE_LOGGING_ENTRY',
                message: 'xyz.openbmc_project.Software.Version.Error.InvalidSignature',
                severity: 'Warning',
                source: 'xyz.openbmc_project.Software.BMC.Updater',
                additionalData: 'KEY=/etc/activationdata/OpenBMC/publickey',
              })
            }
          >
            <span>觸發韌體驗簽失敗</span>
          </button>
        </div>

        <button
          type="button"
          className="wb-toggle"
          onClick={() => dispatch({ type: 'CLEAR_LOGGING_ENTRIES' })}
        >
          <Trash2 size={14} />
          <span>清除全部日誌 (DeleteAll)</span>
        </button>
      </div>

      <div className="lab-mat">
        <svg
          viewBox="0 0 740 198"
          className="lab-svg"
          role="img"
          aria-label="phosphor-logging 結構化事件與 SEL 管線圖"
        >
          <defs>
            <marker
              id="log-arrow"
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

          {/* Source daemons */}
          <rect x="22" y="44" width="166" height="106" rx="10" fill="#fffdf8" stroke="#c9bba3" strokeWidth="2" />
          <text x="105" y="72" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
            上游 Daemon
          </text>
          <text x="105" y="92" textAnchor="middle" fontSize="9.2" fill="#55637d">
            dbus-sensors / State / Flash
          </text>
          <text x="105" y="116" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#1f5ea8">
            呼叫 Logging.Create()
          </text>
          <text x="105" y="134" textAnchor="middle" fontSize="8.8" fill="#55637d">
            含 Severity 與 AdditionalData
          </text>

          <path
            d="M 188 97 L 254 97"
            stroke="#1f5ea8"
            strokeWidth="2.4"
            className="wire-flow"
            strokeDasharray="6 4"
            markerEnd="url(#log-arrow)"
          />

          {/* phosphor-log-manager */}
          <rect
            x="260"
            y="32"
            width="216"
            height="130"
            rx="12"
            fill="#24304a"
            stroke={unresolvedCount > 0 ? '#fca5a5' : '#4fd1a5'}
            strokeWidth="2.2"
          />
          <text x="368" y="60" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fffdf8">
            phosphor-log-manager
          </text>
          <text x="368" y="78" textAnchor="middle" fontSize="9.2" fill="#a8c3ea">
            /xyz/openbmc_project/logging/entry/*
          </text>
          <rect x="282" y="92" width="172" height="34" rx="7" fill="#172033" />
          <text
            x="368"
            y="113"
            textAnchor="middle"
            fontSize="11"
            fontWeight="800"
            fill={unresolvedCount > 0 ? '#fca5a5' : '#8ce9b5'}
          >
            共 {entries.length} 筆（未解決 {unresolvedCount}）
          </text>
          <text x="368" y="146" textAnchor="middle" fontSize="8.8" fill="#c6d3e6">
            持久化於 /var/lib/phosphor-logging/errors
          </text>

          {/* Fan-out to Redfish & IPMI SEL */}
          <path
            d="M 476 74 L 534 58"
            stroke="#167c5c"
            strokeWidth="2.2"
            className="wire-flow"
            strokeDasharray="6 4"
            markerEnd="url(#log-arrow)"
          />
          <path
            d="M 476 120 L 534 136"
            stroke="#1f5ea8"
            strokeWidth="2.2"
            className="wire-flow"
            strokeDasharray="6 4"
            markerEnd="url(#log-arrow)"
          />

          <rect x="540" y="24" width="178" height="62" rx="10" fill="#e4f4ee" stroke="#167c5c" strokeWidth="1.8" />
          <text x="629" y="50" textAnchor="middle" fontSize="11" fontWeight="700" fill="#24304a">
            bmcweb Redfish EventLog
          </text>
          <text x="629" y="68" textAnchor="middle" fontSize="9" fill="#167c5c">
            /LogServices/EventLog/Entries
          </text>

          <rect x="540" y="106" width="178" height="62" rx="10" fill="#e7f0fc" stroke="#1f5ea8" strokeWidth="1.8" />
          <text x="629" y="132" textAnchor="middle" fontSize="11" fontWeight="700" fill="#24304a">
            IPMI SEL（ipmid）
          </text>
          <text x="629" y="150" textAnchor="middle" fontSize="9" fill="#1f5ea8">
            ipmitool sel list 即時映照
          </text>
        </svg>
      </div>

      <div className="wb-card">
        <div className="wb-card-title">
          <FileText size={16} />
          <span>D-Bus /xyz/openbmc_project/logging/entry 清冊（{entries.length} 筆）</span>
        </div>
        {entries.length === 0 ? (
          <p className="wb-note">目前無事件紀錄，請點擊上方故障事件按鈕觸發 Logging.Create。</p>
        ) : (
          <div className="log-entry-list">
            {entries.map((entry) => (
              <div key={entry.id} className={`log-entry-row ${entry.resolved ? 'is-resolved' : ''}`}>
                <div className="log-entry-main">
                  <div className="log-entry-head">
                    <code>/entry/{entry.id}</code>
                    <span className={`log-sev-pill is-${entry.severity.toLowerCase()}`}>
                      {entry.severity}
                    </span>
                    <span className="log-msg-code">{entry.message}</span>
                  </div>
                  <div className="log-entry-meta">
                    <span>來源：{entry.source}</span>
                    <span>AdditionalData：{entry.additionalData}</span>
                  </div>
                </div>
                <div className="log-entry-actions">
                  <button
                    type="button"
                    className={`wb-toggle ${entry.resolved ? 'is-active' : ''}`}
                    onClick={() => dispatch({ type: 'TOGGLE_LOGGING_RESOLVED', id: entry.id })}
                  >
                    <CheckCircle2 size={13} />
                    <span>{entry.resolved ? 'Resolved=true' : '標記已解決'}</span>
                  </button>
                  <button
                    type="button"
                    className="wb-toggle"
                    onClick={() => dispatch({ type: 'DELETE_LOGGING_ENTRY', id: entry.id })}
                    aria-label={`刪除 entry ${entry.id}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="wb-grid-2">
        <div className="wb-card">
          <div className="wb-card-title">
            <span>同步 Redfish EventLog JSON</span>
          </div>
          <pre className="wb-code-block">{redfishPayload}</pre>
        </div>
        <div className="wb-card">
          <div className="wb-card-title">
            <span>同步 IPMI SEL 視圖（ipmitool sel list）</span>
          </div>
          <pre className="wb-code-block">
            {entries.length === 0
              ? 'SEL has no entries.'
              : entries
                  .map(
                    (e) =>
                      `   ${e.id} | ${e.timestamp.slice(0, 10)} | ${e.timestamp.slice(11, 19)} | ${e.severity} | ${e.resolved ? 'Deasserted' : 'Asserted'}`,
                  )
                  .join('\n')}
          </pre>
        </div>
      </div>
    </div>
  );
}
