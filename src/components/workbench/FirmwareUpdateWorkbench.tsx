import { UploadCloud, RotateCcw, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { FwUpdateConfig } from '../../types/curriculum';
import { useVirtualBmc } from '../../context/VirtualBmcContext';

export function FirmwareUpdateWorkbench({ config }: { config: FwUpdateConfig }) {
  const { state, dispatch } = useVirtualBmc();
  const applyTime = state.fwApplyTime;
  const stage = state.fwStage;
  const activeSide = state.fwActiveSide;
  const standbySide = state.fwStandbySide;
  const activation = state.fwActivation;
  const progress = state.fwProgress;
  const logLine = state.fwLogLine;

  const signatureValid = state.fwSignatureValid;
  const isVerifyFailed = stage === 'VerifyFailed';
  const isUploaded = stage !== 'Idle';
  const isVerified = stage === 'Verified' || stage === 'Flashed' || stage === 'Rebooted';
  const isFlashed = stage === 'Flashed' || stage === 'Rebooted';
  const isRebooted = stage === 'Rebooted';

  return (
    <div className="wb-stack">
      <div className="wb-toolbar">
        <div className="wb-chip-group">
          <button
            type="button"
            className={`wb-toggle ${applyTime === 'Immediate' ? 'is-active' : ''}`}
            onClick={() => dispatch({ type: 'SET_FW_APPLY_TIME', applyTime: 'Immediate' })}
          >
            ApplyTime: Immediate
          </button>
          <button
            type="button"
            className={`wb-toggle ${applyTime === 'OnReset' ? 'is-active' : ''}`}
            onClick={() => dispatch({ type: 'SET_FW_APPLY_TIME', applyTime: 'OnReset' })}
          >
            ApplyTime: OnReset
          </button>
          <button
            type="button"
            className={`wb-toggle ${signatureValid ? 'is-active' : ''}`}
            onClick={() => dispatch({ type: 'SET_FW_SIGNATURE_VALID', valid: !signatureValid })}
          >
            {signatureValid ? <ShieldCheck size={14} /> : <ShieldAlert size={14} />}
            <span>RSA-SHA256 驗簽：{signatureValid ? '公鑰相符 (Valid)' : '簽章不符 (Invalid)'}</span>
          </button>
        </div>

        <div className="wb-chip-group">
          <button
            type="button"
            className="wb-action-btn"
            onClick={() => dispatch({ type: 'ADVANCE_FW_UPDATE' })}
          >
            <UploadCloud size={14} />
            <span>{isRebooted || isVerifyFailed ? '重置流程' : '推進更新步驟'}</span>
          </button>
          <button
            type="button"
            className="wb-action-btn"
            onClick={() =>
              dispatch({ type: 'RESET_FW_UPDATE', initialActiveSide: config.initialActiveSide })
            }
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      <div className="lab-mat">
        <svg
          viewBox="0 0 740 232"
          className="lab-svg"
          role="img"
          aria-label="雙映像韌體更新與 bootside 切換電路圖"
        >
          <defs>
            <marker
              id="fw-arrow"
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

          {/* 1. Client -> bmcweb */}
          <rect
            x="22"
            y="42"
            width="104"
            height="68"
            rx="10"
            fill={isUploaded ? '#e7f0fc' : '#fffdf8'}
            stroke={isUploaded ? '#1f5ea8' : '#b7a585'}
            strokeWidth="2"
          />
          <text x="74" y="72" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
            Client
          </text>
          <text x="74" y="90" textAnchor="middle" fontSize="9.2" fill="#55637d">
            UpdateService
          </text>

          <path
            d="M 126 76 L 160 76"
            stroke={isUploaded ? '#1f5ea8' : '#c7b8a1'}
            strokeWidth="2.2"
            markerEnd="url(#fw-arrow)"
          />
          {stage === 'Uploaded' && (
            <circle cx="143" cy="76" r="4" fill="#1f5ea8" className="pulse-dot" />
          )}

          {/* 2. bmcweb */}
          <rect
            x="166"
            y="42"
            width="110"
            height="68"
            rx="10"
            fill={isUploaded ? '#e7f0fc' : '#fffdf8'}
            stroke={isUploaded ? '#1f5ea8' : '#b7a585'}
            strokeWidth="2"
          />
          <text x="221" y="72" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
            bmcweb
          </text>
          <text x="221" y="90" textAnchor="middle" fontSize="9.2" fill="#55637d">
            POST /tmp/images
          </text>

          <path
            d="M 276 76 L 310 76"
            stroke={isVerified ? '#167c5c' : '#c7b8a1'}
            strokeWidth="2.2"
            markerEnd="url(#fw-arrow)"
          />

          {/* 3. phosphor-image-updater + signature shield */}
          <rect
            x="316"
            y="34"
            width="162"
            height="84"
            rx="10"
            fill={isVerifyFailed ? '#fbeaea' : isVerified ? '#e4f4ee' : '#fffdf8'}
            stroke={isVerifyFailed ? '#b23434' : isVerified ? '#167c5c' : '#b7a585'}
            strokeWidth="2"
          />
          <text x="397" y="57" textAnchor="middle" fontSize="11" fontWeight="700" fill="#24304a">
            phosphor-image-updater
          </text>
          <text
            x="397"
            y="74"
            textAnchor="middle"
            fontSize="9.2"
            fontWeight={isVerifyFailed ? '700' : '500'}
            fill={isVerifyFailed ? '#b23434' : '#55637d'}
          >
            {isVerifyFailed
              ? 'RSA 驗簽失敗 (已阻擋燒錄)'
              : isVerified
                ? '驗簽通過 (publickey)'
                : '等待映像上傳'}
          </text>
          <text
            x="397"
            y="96"
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="700"
            fill={isVerifyFailed ? '#b23434' : '#1f5ea8'}
          >
            Activation: {activation}
          </text>

          <path
            d="M 478 76 L 516 76"
            stroke={isFlashed ? '#167c5c' : '#c7b8a1'}
            strokeWidth="2.2"
            markerEnd="url(#fw-arrow)"
          />
          {stage === 'Verified' && (
            <circle cx="497" cy="76" r="4" fill="#167c5c" className="pulse-dot" />
          )}

          {/* 4. Dual Flash Partitions (rofs-a / rofs-b) */}
          <rect x="522" y="22" width="196" height="188" rx="12" fill="#202a3c" stroke="#455675" strokeWidth="2" />
          <text x="620" y="45" textAnchor="middle" fontSize="11" fontWeight="700" fill="#f6eddd">
            Dual-Image Flash
          </text>

          <rect
            x="538"
            y="58"
            width="164"
            height="56"
            rx="7"
            fill={
              activeSide === 'a'
                ? '#1d5444'
                : standbySide === 'a' && isFlashed
                  ? '#23446b'
                  : '#2e3c54'
            }
            stroke={
              activeSide === 'a'
                ? '#4fd1a5'
                : standbySide === 'a' && isFlashed
                  ? '#7ba6d9'
                  : '#4d5f7d'
            }
            strokeWidth="1.8"
          />
          <text x="550" y="80" fontSize="11" fontWeight="700" fill="#fffdf8">
            rofs-a {activeSide === 'a' ? '(Active)' : '(Standby)'}
          </text>
          <text x="550" y="98" fontSize="9.2" fill="#c6d3e6">
            {activeSide === 'a'
              ? isRebooted
                ? '新版本已啟用'
                : '目前運行分區'
              : isFlashed
                ? 'obmc-flash 寫入完成'
                : '待寫入目標'}
          </text>

          <rect
            x="538"
            y="126"
            width="164"
            height="56"
            rx="7"
            fill={
              activeSide === 'b'
                ? '#1d5444'
                : standbySide === 'b' && isFlashed
                  ? '#23446b'
                  : '#2e3c54'
            }
            stroke={
              activeSide === 'b'
                ? '#4fd1a5'
                : standbySide === 'b' && isFlashed
                  ? '#7ba6d9'
                  : '#4d5f7d'
            }
            strokeWidth="1.8"
          />
          <text x="550" y="148" fontSize="11" fontWeight="700" fill="#fffdf8">
            rofs-b {activeSide === 'b' ? '(Active)' : '(Standby)'}
          </text>
          <text x="550" y="166" fontSize="9.2" fill="#c6d3e6">
            {activeSide === 'b'
              ? isRebooted
                ? '新版本已啟用'
                : '目前運行分區'
              : isFlashed
                ? 'obmc-flash 寫入完成'
                : '待寫入目標'}
          </text>

          {/* 5. u-boot-env bootside */}
          <rect
            x="166"
            y="144"
            width="312"
            height="58"
            rx="10"
            fill={isFlashed ? '#fcf0df' : '#f0ece4'}
            stroke={isFlashed ? '#9e5a0c' : '#b7a585'}
            strokeWidth="1.8"
          />
          <text x="322" y="168" textAnchor="middle" fontSize="11" fontWeight="700" fill="#24304a">
            u-boot-env: bootside={isFlashed && !isRebooted ? standbySide : activeSide}
          </text>
          <text x="322" y="186" textAnchor="middle" fontSize="9.5" fill="#55637d">
            {isRebooted
              ? 'phosphor-state-manager 重開機完成切換'
              : isFlashed
                ? `fw_setenv 切換指標 → 等待 ${applyTime} 重開機`
                : '尚未更新開機環境變數'}
          </text>
          <path d="M 397 118 L 397 144" stroke={isFlashed ? '#9e5a0c' : '#c7b8a1'} strokeWidth="2" />
        </svg>
      </div>

      <div className="wb-card">
        <div className="wb-card-title">
          <span>
            雙映像更新進度：{stage} ({progress}%) · Active Side = {activeSide}
          </span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <div className="wb-kv-list" style={{ marginTop: '0.75rem' }}>
          <div className="wb-kv">
            <span>D-Bus Activation</span>
            <code>{activation}</code>
          </div>
          <div className="wb-kv">
            <span>當前動作紀錄</span>
            <code>{logLine}</code>
          </div>
        </div>
      </div>
    </div>
  );
}
