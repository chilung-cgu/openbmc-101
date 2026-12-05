import { useState } from 'react';
import { Cpu, RefreshCw, ShieldAlert } from 'lucide-react';
import type { FruScannerConfig } from '../../types/curriculum';
import { useVirtualBmc } from '../../context/VirtualBmcContext';
import { isEntityProbeMatched, isFruDetected } from '../../lib/virtualBmc';
import './workbench-v1.css';

const I2C_BUSES = [0, 1, 2, 3] as const;
const FRU_ADDRS = ['0x50', '0x51', '0x52', '0x53', '0x54', '0x55', '0x56', '0x57'] as const;

export function FruScannerWorkbench({ config }: { config: FruScannerConfig }) {
  const { state, dispatch } = useVirtualBmc();
  const [scanNonce, setScanNonce] = useState(0);

  const busBlocked = state.blacklistedBuses.includes(config.defaultBus);
  const fruDetected = isFruDetected(state);
  const probeMatched = isEntityProbeMatched(state);

  const decodedFields = fruDetected
    ? `CHASSIS_TYPE=RackMount\nBOARD_MANUFACTURER=OpenBMC_Ref\nBOARD_PRODUCT_NAME=${state.fruProductName}\nBOARD_SERIAL_NUMBER=SN-0048A\nPRODUCT_PART_NUMBER=PN-101-REV1\nIPMI_FRU_CHECKSUM=OK (0x00)`
    : busBlocked
      ? `(I2C Bus ${config.defaultBus} 位於 /usr/share/entity-manager/blacklist.json，FruDevice 已跳過掃描)`
      : '(I2C Bus 2 Addr 0x50 NACK：EEPROM 未偵測或不存在)';

  const dbusTree = fruDetected
    ? `/xyz/openbmc_project/FruDevice/${state.fruProductName}\n └─ xyz.openbmc_project.FruDevice\n      ├─ ADDRESS = 80 (0x50)\n      ├─ BUS = ${config.defaultBus}\n      └─ BOARD_PRODUCT_NAME = "${state.fruProductName}"\n\nEntityManager 狀態：${probeMatched ? 'Probe 命中 → 已發布組態' : 'Probe 未命中（請確認 ProductName/GPIO）'}`
    : '/xyz/openbmc_project/FruDevice\n └─ (無已解碼 FRU EEPROM 物件)';

  return (
    <div className="wb-stack">
      <div className="wb-toolbar">
        <div className="wb-chip-group">
          <button
            type="button"
            className={`wb-toggle ${state.fruPresent ? 'is-active' : ''}`}
            onClick={() => dispatch({ type: 'TOGGLE_FRU_PRESENT' })}
          >
            FRU EEPROM ({config.defaultAddr})：{state.fruPresent ? 'Present' : 'Removed'}
          </button>
          <button
            type="button"
            className={`wb-toggle ${busBlocked ? 'is-active' : ''}`}
            onClick={() =>
              dispatch({
                type: 'SET_BLACKLISTED_BUSES',
                buses: busBlocked ? [] : [config.defaultBus],
              })
            }
          >
            blacklist.json 封鎖 Bus {config.defaultBus}：{busBlocked ? 'Blocked' : 'Allow'}
          </button>
          <button
            type="button"
            className={`wb-toggle ${state.fruProductName === 'Baseboard_RevA' ? 'is-active' : ''}`}
            onClick={() =>
              dispatch({
                type: 'SET_FRU_PRODUCT_NAME',
                productName:
                  state.fruProductName === 'Baseboard_RevA' ? 'Unknown_Board' : 'Baseboard_RevA',
              })
            }
          >
            EEPROM Payload：{state.fruProductName}
          </button>
        </div>

        <button
          type="button"
          className="wb-action-btn"
          onClick={() => {
            setScanNonce((n) => n + 1);
            dispatch({ type: 'RESTART_SERVICE', service: 'xyz.openbmc_project.EntityManager.service' });
          }}
        >
          <RefreshCw size={14} />
          <span>重新掃描 I2C (ReScan #{scanNonce + 1})</span>
        </button>
      </div>

      {busBlocked && (
        <div className="wb-status-banner is-warn">
          <ShieldAlert size={16} />
          <span>
            注意：/usr/share/entity-manager/blacklist.json 包含 Bus {config.defaultBus}，FruDevice 會直接略過該 I2C 匯流排上的全部 0x50–0x57 位址！
          </span>
        </div>
      )}

      <div className="lab-mat">
        <svg
          viewBox="0 0 740 246"
          className="lab-svg"
          role="img"
          aria-label="FruDevice I2C 匯流排矩陣掃描與 FRU EEPROM 解碼圖"
        >
          <defs>
            <marker
              id="fru-arrow"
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

          {/* Left: I2C Bus Matrix */}
          <rect x="20" y="20" width="330" height="204" rx="12" fill="#202a3c" stroke="#455675" strokeWidth="2" />
          <text x="185" y="42" textAnchor="middle" fontSize="11" fontWeight="700" fill="#f6eddd">
            ASPEED I2C Bus 0–3 · 7-bit FRU 位址掃描矩陣
          </text>

          {I2C_BUSES.map((bus, rowIdx) => {
            const y = 58 + rowIdx * 40;
            const isTargetBus = bus === config.defaultBus;
            const isBusBlacklisted = state.blacklistedBuses.includes(bus);
            return (
              <g key={bus}>
                <text
                  x="34"
                  y={y + 18}
                  fontSize="10"
                  fontWeight="700"
                  fill={isBusBlacklisted ? '#fca5a5' : isTargetBus ? '#8ce9b5' : '#c6d3e6'}
                >
                  i2c-{bus}
                </text>
                {FRU_ADDRS.map((addr, colIdx) => {
                  const x = 76 + colIdx * 32;
                  const isTargetSlot = isTargetBus && addr === config.defaultAddr;
                  let fill = '#2e3c54';
                  let stroke = '#4d5f7d';
                  let textFill = '#9eb0cc';

                  if (isBusBlacklisted) {
                    fill = '#4a252c';
                    stroke = '#b23434';
                    textFill = '#fca5a5';
                  } else if (isTargetSlot) {
                    if (state.fruPresent) {
                      fill = '#1d5444';
                      stroke = '#4fd1a5';
                      textFill = '#fffdf8';
                    } else {
                      fill = '#4a2b32';
                      stroke = '#e57373';
                      textFill = '#fca5a5';
                    }
                  }

                  return (
                    <g key={addr}>
                      <rect x={x} y={y} width="28" height="26" rx="5" fill={fill} stroke={stroke} strokeWidth="1.5" />
                      <text x={x + 14} y={y + 16} textAnchor="middle" fontSize="8.2" fontWeight="700" fill={textFill}>
                        {addr.replace('0x', '')}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Signal Wire to FruDevice */}
          <path
            d="M 350 122 L 414 122"
            stroke={fruDetected ? '#167c5c' : '#b23434'}
            strokeWidth="2.4"
            className={fruDetected ? 'wire-flow' : undefined}
            strokeDasharray={fruDetected ? '6 4' : '4 4'}
            markerEnd="url(#fru-arrow)"
          />

          {/* Middle/Right: FruDevice Decoder */}
          <rect
            x="420"
            y="26"
            width="142"
            height="192"
            rx="11"
            fill="#24304a"
            stroke={fruDetected ? '#4fd1a5' : '#b23434'}
            strokeWidth="2"
          />
          <text x="491" y="54" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#fffdf8">
            FruDevice Daemon
          </text>
          <text x="491" y="72" textAnchor="middle" fontSize="9.2" fill="#a8c3ea">
            解析 IPMI FRU Header
          </text>
          <rect x="434" y="88" width="114" height="58" rx="7" fill="#172033" />
          <text x="491" y="110" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={fruDetected ? '#8ce9b5' : '#fca5a5'}>
            {fruDetected ? 'CRC Checksum OK' : busBlocked ? 'Bus Blacklisted' : 'EEPROM NACK'}
          </text>
          <text x="491" y="130" textAnchor="middle" fontSize="8.8" fill="#c6d3e6">
            {fruDetected ? state.fruProductName : '未發佈介面'}
          </text>
          <text x="491" y="176" textAnchor="middle" fontSize="9" fill="#c6d3e6">
            Scan #{scanNonce + 1}
          </text>
          <text x="491" y="194" textAnchor="middle" fontSize="8.5" fill="#8ce9b5">
            /dev/i2c-{config.defaultBus}
          </text>

          {/* Wire to D-Bus */}
          <path
            d="M 562 122 L 598 122"
            stroke={fruDetected ? '#1f5ea8' : '#c7b8a1'}
            strokeWidth="2.4"
            className={fruDetected ? 'wire-flow' : undefined}
            strokeDasharray={fruDetected ? '6 4' : '4 4'}
            markerEnd="url(#fru-arrow)"
          />

          {/* Far Right: D-Bus FruDevice & EntityManager */}
          <rect
            x="604"
            y="40"
            width="116"
            height="164"
            rx="10"
            fill={fruDetected ? '#e7f0fc' : '#f0ece4'}
            stroke={fruDetected ? '#1f5ea8' : '#b7a585'}
            strokeWidth="2"
          />
          <text x="662" y="70" textAnchor="middle" fontSize="11" fontWeight="800" fill="#173d6e">
            System D-Bus
          </text>
          <text x="662" y="94" textAnchor="middle" fontSize="9" fontWeight="700" fill={fruDetected ? '#167c5c' : '#b23434'}>
            {fruDetected ? 'FruDevice 上線' : '物件從缺'}
          </text>
          <text x="662" y="122" textAnchor="middle" fontSize="8.8" fill="#24304a">
            EntityManager Probe
          </text>
          <text x="662" y="144" textAnchor="middle" fontSize="9.2" fontWeight="800" fill={probeMatched ? '#167c5c' : '#9e5a0c'}>
            {probeMatched ? 'MATCHED' : 'NO MATCH'}
          </text>
        </svg>
      </div>

      <div className="wb-grid-2">
        <div className="wb-card">
          <div className="wb-card-title">
            <Cpu size={16} />
            <span>EEPROM FRU 二進位欄位解碼結果</span>
          </div>
          <pre className="wb-code-block">{decodedFields}</pre>
        </div>
        <div className="wb-card">
          <div className="wb-card-title">
            <span>D-Bus /xyz/openbmc_project/FruDevice 輸出</span>
          </div>
          <pre className="wb-code-block">{dbusTree}</pre>
        </div>
      </div>
    </div>
  );
}
