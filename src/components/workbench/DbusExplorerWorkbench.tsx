import { useEffect, useRef, useState } from 'react';
import { Bus, RefreshCw, Search, ShieldCheck, AlertTriangle } from 'lucide-react';
import type { DbusExplorerConfig } from '../../types/curriculum';
import { useVirtualBmc } from '../../context/VirtualBmcContext';
import { isEntityProbeMatched, isFruDetected } from '../../lib/virtualBmc';

export function DbusExplorerWorkbench({ config }: { config: DbusExplorerConfig }) {
  const { state, dispatch } = useVirtualBmc();
  const crashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (crashTimerRef.current) {
        clearTimeout(crashTimerRef.current);
      }
    };
  }, []);

  const bmcwebRunning = state.services['bmcweb.service'] === 'active';
  const [lastIsolationNote, setLastIsolationNote] = useState(
    '四個 daemon 在各自獨立行程中運行，透過 System D-Bus 交換訊息；右側風扇控制全程不中斷。',
  );

  const selectedSchema = state.selectedSchema;
  const extraPropAdded = state.extraPropAdded;
  const callMode = state.callMode;
  const eventLog = state.dbusEventLog;
  const psuSensorOnline = state.services['xyz.openbmc_project.PSUSensor.service'] === 'active';
  const mapperQueryResult = state.mapperQueryResult;
  const fruProductName = state.fruProductName;
  const gpioPresent = state.gpioPresent;

  if (config.mode === 'entity-probe') {
    const fruDetected = isFruDetected(state);
    const probeMatched = isEntityProbeMatched(state);
    const hasBlacklist = state.blacklistedBuses.length > 0;
    const probeJson = `{\n  "Exposes": [\n    { "Name": "Inlet_Temp", "Type": "TMP75", "Bus": 2, "Address": "0x48" },\n    { "Name": "Zone_0", "Type": "Pid.Zone", "MinThermalOutput": 30 }\n  ],\n  "Name": "Baseboard",\n  "Probe": [\n    "xyz.openbmc_project.FruDevice({'BOARD_PRODUCT_NAME': 'Baseboard_RevA'})",\n    "AND",\n    "xyz.openbmc_project.Inventory.Source.GpioPresence({'Present': true})"\n  ]\n}`;
    const dbusTree = probeMatched
      ? `/xyz/openbmc_project/inventory/system/board/Baseboard\n ├─ xyz.openbmc_project.Inventory.Item.Board\n ├─ xyz.openbmc_project.Configuration.TMP75 (Inlet_Temp)\n └─ xyz.openbmc_project.Configuration.Pid.Zone (Zone_0)`
      : hasBlacklist
        ? `/xyz/openbmc_project/inventory/system\n └─ (I2C Bus ${state.blacklistedBuses.join(', ')} 已被 blacklist.json 封鎖，FruDevice 無法掃描 EEPROM)`
        : `/xyz/openbmc_project/inventory/system\n └─ (Probe 條件未命中：BOARD_PRODUCT_NAME="${fruProductName}", Present=${gpioPresent})`;

    return (
      <div className="wb-stack">
        <div className="wb-toolbar">
          <div className="wb-chip-group">
            <button
              type="button"
              className={`wb-toggle ${fruProductName === 'Baseboard_RevA' ? 'is-active' : ''}`}
              onClick={() =>
                dispatch({
                  type: 'SET_FRU_PRODUCT_NAME',
                  productName: fruProductName === 'Baseboard_RevA' ? 'Unknown_Board' : 'Baseboard_RevA',
                })
              }
            >
              FRU BOARD_PRODUCT_NAME: {fruProductName}
            </button>
            <button
              type="button"
              className={`wb-toggle ${gpioPresent ? 'is-active' : ''}`}
              onClick={() => dispatch({ type: 'TOGGLE_GPIO_PRESENT' })}
            >
              GPIO Presence: {gpioPresent ? 'Present (true)' : 'Absent (false)'}
            </button>
          </div>
        </div>

        {hasBlacklist && (
          <div className="wb-status-banner is-warn">
            <AlertTriangle size={16} />
            <span>
              偵測到 EntityManager 黑名單封鎖 I2C Bus [{state.blacklistedBuses.join(', ')}]，FruDevice 掃描已略過該匯流排！
            </span>
          </div>
        )}

        <div className="lab-mat">
          <svg viewBox="0 0 740 220" className="lab-svg" role="img" aria-label="EntityManager JSON Probe 動態組態視覺圖">
            <defs>
              <marker id="em-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#1f5ea8" />
              </marker>
            </defs>

            <rect
              x="22"
              y="32"
              width="178"
              height="66"
              rx="10"
              fill={fruDetected && fruProductName === 'Baseboard_RevA' ? '#e4f4ee' : '#fcf0df'}
              stroke={fruDetected && fruProductName === 'Baseboard_RevA' ? '#167c5c' : '#9e5a0c'}
              strokeWidth="1.8"
            />
            <text x="111" y="57" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
              FruDevice (D-Bus)
            </text>
            <text x="111" y="77" textAnchor="middle" fontSize="9.8" fill="#55637d">
              {fruDetected ? `BOARD_PRODUCT_NAME=${fruProductName}` : 'Bus 2 黑名單封鎖'}
            </text>

            <rect
              x="22"
              y="120"
              width="178"
              height="66"
              rx="10"
              fill={gpioPresent ? '#e4f4ee' : '#fbeaea'}
              stroke={gpioPresent ? '#167c5c' : '#b23434'}
              strokeWidth="1.8"
            />
            <text x="111" y="145" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
              gpio-presence
            </text>
            <text x="111" y="165" textAnchor="middle" fontSize="9.8" fill="#55637d">
              Present = {gpioPresent ? 'true' : 'false'}
            </text>

            <path d="M 200 65 L 258 96" stroke="#1f5ea8" strokeWidth="2" markerEnd="url(#em-arrow)" />
            <path d="M 200 153 L 258 124" stroke="#1f5ea8" strokeWidth="2" markerEnd="url(#em-arrow)" />

            <rect
              x="264"
              y="46"
              width="208"
              height="128"
              rx="12"
              fill={probeMatched ? '#24304a' : '#4a2b32'}
              stroke={probeMatched ? '#4fd1a5' : '#fca5a5'}
              strokeWidth="2"
            />
            <text x="368" y="76" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fffdf8">
              EntityManager Probe
            </text>
            <text x="368" y="99" textAnchor="middle" fontSize="9.8" fill="#a8c3ea">
              比對 JSON Probe 規則
            </text>
            <text x="368" y="128" textAnchor="middle" fontSize="12" fontWeight="800" fill={probeMatched ? '#8ce9b5' : '#fca5a5'}>
              {probeMatched ? 'MATCH → 展開 Exposes' : 'NO MATCH → 不發布'}
            </text>
            <text x="368" y="150" textAnchor="middle" fontSize="9" fill="#c6d3e6">
              /inventory/system/board/Baseboard
            </text>

            <path
              d="M 472 90 L 522 72"
              stroke={probeMatched ? '#167c5c' : '#c7b8a1'}
              strokeWidth="2.2"
              strokeDasharray={probeMatched ? undefined : '4 3'}
              markerEnd="url(#em-arrow)"
            />
            <path
              d="M 472 130 L 522 148"
              stroke={probeMatched ? '#167c5c' : '#c7b8a1'}
              strokeWidth="2.2"
              strokeDasharray={probeMatched ? undefined : '4 3'}
              markerEnd="url(#em-arrow)"
            />

            <rect
              x="528"
              y="34"
              width="190"
              height="64"
              rx="10"
              fill={probeMatched ? '#e4f4ee' : '#f0ece4'}
              stroke={probeMatched ? '#167c5c' : '#b7a585'}
              strokeWidth="1.8"
            />
            <text x="623" y="60" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
              dbus-sensors
            </text>
            <text x="623" y="79" textAnchor="middle" fontSize="9.5" fill={probeMatched ? '#167c5c' : '#55637d'}>
              {probeMatched ? '建立 Inlet_Temp (TMP75)' : '等待 Configuration.TMP75'}
            </text>

            <rect
              x="528"
              y="120"
              width="190"
              height="64"
              rx="10"
              fill={probeMatched ? '#e4f4ee' : '#f0ece4'}
              stroke={probeMatched ? '#167c5c' : '#b7a585'}
              strokeWidth="1.8"
            />
            <text x="623" y="146" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
              swampd (pid-ctrl)
            </text>
            <text x="623" y="165" textAnchor="middle" fontSize="9.5" fill={probeMatched ? '#167c5c' : '#55637d'}>
              {probeMatched ? '套用 Zone_0 PID 設定' : '等待 Configuration.Pid'}
            </text>
          </svg>
        </div>

        <div className="wb-grid-2">
          <div className="wb-card">
            <div className="wb-card-title">
              <span>JSON 設定檔 Probe 與 Exposes</span>
            </div>
            <pre className="wb-code-block">{probeJson}</pre>
          </div>
          <div className="wb-card">
            <div className="wb-card-title">
              <span>D-Bus /inventory/system 動態物件樹</span>
            </div>
            <pre className="wb-code-block">{dbusTree}</pre>
          </div>
        </div>
      </div>
    );
  }

  if (config.mode === 'microservices') {
    const simulateCrash = () => {
      if (crashTimerRef.current) {
        clearTimeout(crashTimerRef.current);
      }
      dispatch({ type: 'SET_SERVICE_STATUS', service: 'bmcweb.service', status: 'failed' });
      setLastIsolationNote(
        'bmcweb.service 崩潰並由 systemd 自動拉起；同時 psusensor 與 swampd 仍透過 D-Bus 維持風扇運轉！',
      );
      crashTimerRef.current = setTimeout(() => {
        dispatch({ type: 'RESTART_SERVICE', service: 'bmcweb.service' });
        crashTimerRef.current = null;
      }, 1100);
    };

    return (
      <div className="wb-stack">
        <div className="wb-toolbar">
          <button type="button" className="wb-action-btn is-danger" onClick={simulateCrash}>
            <AlertTriangle size={14} />
            <span>模擬 bmcweb 崩潰重啟</span>
          </button>
          <button
            type="button"
            className="wb-action-btn"
            onClick={() =>
              setLastIsolationNote(
                'bmcweb 經 D-Bus 詢問 ObjectMapper 後讀取 Sensor.Value，彼此不共享任何指標或記憶體。',
              )
            }
          >
            <Bus size={14} />
            <span>追蹤跨 Daemon 讀取</span>
          </button>
        </div>

        <div className="lab-mat">
          <svg viewBox="0 0 740 250" className="lab-svg" role="img" aria-label="D-Bus 微服務行程隔離圖">
            {/* Daemon Pods */}
            <rect
              x="24"
              y="26"
              width="148"
              height="74"
              rx="10"
              fill={bmcwebRunning ? '#e7f0fc' : '#fbeaea'}
              stroke={bmcwebRunning ? '#1f5ea8' : '#b23434'}
              strokeWidth="2"
            />
            <text x="98" y="53" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
              bmcweb.service
            </text>
            <text x="98" y="74" textAnchor="middle" fontSize="10" fontWeight="700" fill={bmcwebRunning ? '#167c5c' : '#b23434'}>
              {bmcwebRunning ? 'active (running)' : 'restarting...'}
            </text>

            <rect x="192" y="26" width="154" height="74" rx="10" fill="#e4f4ee" stroke="#167c5c" strokeWidth="1.8" />
            <text x="269" y="53" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
              ObjectMapper
            </text>
            <text x="269" y="74" textAnchor="middle" fontSize="10" fill="#167c5c">
              active (running)
            </text>

            <rect x="366" y="26" width="154" height="74" rx="10" fill="#e4f4ee" stroke="#167c5c" strokeWidth="1.8" />
            <text x="443" y="53" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
              psusensor.service
            </text>
            <text x="443" y="74" textAnchor="middle" fontSize="10" fill="#167c5c">
              active (running)
            </text>

            <rect x="540" y="26" width="174" height="74" rx="10" fill="#e4f4ee" stroke="#167c5c" strokeWidth="1.8" />
            <text x="627" y="53" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#24304a">
              swampd (pid-ctrl)
            </text>
            <text x="627" y="74" textAnchor="middle" fontSize="10" fill="#167c5c">
              PWM 持續調控中
            </text>

            {/* Drop lines to D-Bus bus */}
            <line
              x1="98"
              y1="100"
              x2="98"
              y2="148"
              stroke={bmcwebRunning ? '#1f5ea8' : '#b23434'}
              strokeWidth="2.4"
              strokeDasharray={bmcwebRunning ? undefined : '4 3'}
            />
            <line x1="269" y1="100" x2="269" y2="148" stroke="#167c5c" strokeWidth="2.4" />
            <line x1="443" y1="100" x2="443" y2="148" stroke="#167c5c" strokeWidth="2.4" />
            <line x1="627" y1="100" x2="627" y2="148" stroke="#167c5c" strokeWidth="2.4" />

            {/* System D-Bus Backbone */}
            <rect x="24" y="148" width="560" height="42" rx="10" fill="#24304a" />
            <text x="304" y="173" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#fffdf8">
              System D-Bus (/run/dbus/system_bus_socket) — 行程隔離匯流排
            </text>
            <circle cx="443" cy="148" r="4.5" fill="#8ce9b5" className="pulse-dot" />
            <circle cx="627" cy="148" r="4.5" fill="#8ce9b5" className="pulse-dot" />

            {/* Live Spinning Fan Rotor connected to swampd */}
            <g transform="translate(656, 174)">
              <circle cx="0" cy="0" r="34" fill="#fffdf8" stroke="#167c5c" strokeWidth="2" />
              <g className="fan-rotor">
                <path d="M 0 0 C 8 -14, 22 -14, 18 -2 C 14 4, 5 2, 0 0 Z" fill="#167c5c" />
                <path d="M 0 0 C 14 8, 14 22, 2 18 C -4 14, -2 5, 0 0 Z" fill="#167c5c" />
                <path d="M 0 0 C -8 14, -22 14, -18 2 C -14 -4, -5 -2, 0 0 Z" fill="#167c5c" />
                <path d="M 0 0 C -14 -8, -14 -22, -2 -18 C 4 -14, 2 -5, 0 0 Z" fill="#167c5c" />
                <circle cx="0" cy="0" r="5" fill="#24304a" />
              </g>
              <text x="0" y="49" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#167c5c">
                風扇持續運轉
              </text>
            </g>
          </svg>
        </div>

        <div className="wb-status-banner is-ok">
          <ShieldCheck size={16} />
          <span>{lastIsolationNote}</span>
        </div>
      </div>
    );
  }

  if (config.mode === 'yaml-interfaces') {
    const yamlText =
      selectedSchema === 'Sensor.Value'
        ? `description: >\n  Implement to provide sensor readings.\nproperties:\n  - name: Value\n    type: double\n  - name: Unit\n    type: enum[self.Unit]${
            extraPropAdded ? '\n  - name: MinValue\n    type: double' : ''
          }`
        : `description: >\n  Host state management.\nproperties:\n  - name: RequestedHostTransition\n    type: enum[self.Transition]\n  - name: CurrentHostState\n    type: enum[self.HostState]${
            extraPropAdded ? '\n  - name: RestartCause\n    type: enum[self.RestartCause]' : ''
          }`;

    const cppHeader =
      selectedSchema === 'Sensor.Value'
        ? `namespace sdbusplus::xyz::openbmc_project::Sensor::server {\nstruct Value {\n  virtual double value(double val);\n  virtual Unit unit(Unit val);${
            extraPropAdded ? '\n  virtual double minValue(double val);' : ''
          }\n};\n}`
        : `namespace sdbusplus::xyz::openbmc_project::State::server {\nstruct Host {\n  virtual Transition requestedHostTransition(Transition val);\n  virtual HostState currentHostState(HostState val);${
            extraPropAdded ? '\n  virtual RestartCause restartCause(RestartCause val);' : ''
          }\n};\n}`;

    return (
      <div className="wb-stack">
        <div className="wb-toolbar">
          <div className="wb-chip-group">
            <button
              type="button"
              className={`wb-toggle ${selectedSchema === 'Sensor.Value' ? 'is-active' : ''}`}
              onClick={() => dispatch({ type: 'SET_SELECTED_SCHEMA', schema: 'Sensor.Value' })}
            >
              Sensor/Value.interface.yaml
            </button>
            <button
              type="button"
              className={`wb-toggle ${selectedSchema === 'State.Host' ? 'is-active' : ''}`}
              onClick={() => dispatch({ type: 'SET_SELECTED_SCHEMA', schema: 'State.Host' })}
            >
              State/Host.interface.yaml
            </button>
          </div>
          <button
            type="button"
            className={`wb-toggle ${extraPropAdded ? 'is-active' : ''}`}
            onClick={() => dispatch({ type: 'TOGGLE_EXTRA_PROP' })}
          >
            {extraPropAdded ? '已模擬新增 YAML 屬性' : '+ 模擬新增 YAML 屬性'}
          </button>
        </div>

        <div className="lab-mat">
          <svg viewBox="0 0 740 164" className="lab-svg" role="img" aria-label="YAML 契約轉 C++ 插座對接圖">
            <rect x="24" y="34" width="186" height="94" rx="10" fill="#fffdf8" stroke="#1f5ea8" strokeWidth="1.8" />
            <text x="117" y="64" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#1f5ea8">
              YAML 單一真理來源
            </text>
            <text x="117" y="85" textAnchor="middle" fontSize="10.5" fill="#24304a">
              {selectedSchema}
            </text>
            <text x="117" y="106" textAnchor="middle" fontSize="9.5" fill="#167c5c">
              {extraPropAdded ? '已擴充欄位 · 觸發重編' : '標準契約狀態'}
            </text>

            <path d="M 210 81 L 280 81" stroke="#1f5ea8" strokeWidth="2.4" />
            <rect x="284" y="48" width="142" height="66" rx="10" fill="#24304a" />
            <text x="355" y="77" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fffdf8">
              sdbus++
            </text>
            <text x="355" y="96" textAnchor="middle" fontSize="9.5" fill="#a8c3ea">
              建置期生成 C++ 契約
            </text>

            <path d="M 426 65 L 494 52" stroke="#167c5c" strokeWidth="2.2" />
            <path d="M 426 97 L 494 110" stroke="#167c5c" strokeWidth="2.2" />

            <rect x="498" y="20" width="214" height="52" rx="9" fill="#e4f4ee" stroke="#167c5c" strokeWidth="1.6" />
            <text x="605" y="43" textAnchor="middle" fontSize="11" fontWeight="700" fill="#24304a">
              Server 端實作（如 dbus-sensors）
            </text>
            <text x="605" y="59" textAnchor="middle" fontSize="9.5" fill="#167c5c">
              編譯期強制核對方法簽章
            </text>

            <rect x="498" y="90" width="214" height="52" rx="9" fill="#e7f0fc" stroke="#1f5ea8" strokeWidth="1.6" />
            <text x="605" y="113" textAnchor="middle" fontSize="11" fontWeight="700" fill="#24304a">
              Client 端呼叫（如 bmcweb / state）
            </text>
            <text x="605" y="129" textAnchor="middle" fontSize="9.5" fill="#1f5ea8">
              共用同份 Header 零字串拼錯
            </text>
          </svg>
        </div>

        <div className="wb-grid-2">
          <div className="wb-card">
            <div className="wb-card-title">
              <span>1. phosphor-dbus-interfaces (YAML 契約)</span>
            </div>
            <pre className="wb-code-block">{yamlText}</pre>
          </div>
          <div className="wb-card">
            <div className="wb-card-title">
              <span>2. sdbus++ 產生的 C++ Header</span>
            </div>
            <pre className="wb-code-block">{cppHeader}</pre>
          </div>
        </div>
        {extraPropAdded && (
          <div className="wb-status-banner is-warn">
            <AlertTriangle size={16} />
            <span>
              修改 YAML 後，BitBake 會重編 `phosphor-dbus-interfaces` 並連動驗證所有下游 daemon，在編譯期攔截型別不一致。
            </span>
          </div>
        )}
      </div>
    );
  }

  if (config.mode === 'sdbusplus-codegen') {
    const triggerAsync = () => {
      dispatch({ type: 'SET_CALL_MODE', mode: 'async' });
      dispatch({
        type: 'APPEND_DBUS_EVENT',
        line: 'conn->async_method_call(..., "xyz.openbmc_project.PSUSensor", path, "Get", "Value") → 立即讓出執行緒，1.2 ms 後回呼完成',
      });
    };

    const triggerSignal = () => {
      dispatch({ type: 'SET_CALL_MODE', mode: 'signal' });
      dispatch({
        type: 'APPEND_DBUS_EVENT',
        line: 'PropertiesChanged signal 收到通知：inlet_temp Value 更新為 41.5 → 零輪詢開銷！',
      });
    };

    return (
      <div className="wb-stack">
        <div className="wb-toolbar">
          <button
            type="button"
            className={`wb-toggle ${callMode === 'async' ? 'is-active' : ''}`}
            onClick={triggerAsync}
          >
            發送非同步 async_method_call
          </button>
          <button
            type="button"
            className={`wb-toggle ${callMode === 'signal' ? 'is-active' : ''}`}
            onClick={triggerSignal}
          >
            監聽 PropertiesChanged Signal
          </button>
        </div>

        <div className="lab-mat">
          <svg viewBox="0 0 740 160" className="lab-svg" role="img" aria-label="sdbusplus 非同步事件迴圈視覺圖">
            <rect x="24" y="28" width="210" height="104" rx="10" fill="#e7f0fc" stroke="#1f5ea8" strokeWidth="1.8" />
            <text x="129" y="54" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#173d6e">
              boost::asio Event Loop
            </text>
            <text x="129" y="75" textAnchor="middle" fontSize="10" fill="#24304a">
              {callMode === 'async' ? '送出請求後馬上處理下個連線' : '平時休眠，收到訊號才喚醒'}
            </text>
            <rect x="44" y="90" width="170" height="24" rx="6" fill="#167c5c" />
            <text x="129" y="106" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fffdf8">
              非阻塞（零卡頓）
            </text>

            <path
              d="M 234 65 L 492 65"
              stroke={callMode === 'async' ? '#1f5ea8' : '#b7c2d4'}
              strokeWidth="2.4"
            />
            <path
              d="M 492 102 L 234 102"
              stroke={callMode === 'signal' ? '#167c5c' : '#1f5ea8'}
              strokeWidth="2.4"
              strokeDasharray="5 3"
            />
            <text x="363" y="56" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1f5ea8">
              {callMode === 'async' ? '1. async_method_call (叫號不乾等)' : 'match 訂閱規則已註冊'}
            </text>
            <text x="363" y="122" textAnchor="middle" fontSize="10" fontWeight="700" fill="#167c5c">
              {callMode === 'async' ? '2. 回呼 callback 送回結果' : 'PropertiesChanged 主動推播'}
            </text>

            <rect x="496" y="28" width="218" height="104" rx="10" fill="#24304a" />
            <text x="605" y="58" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#fffdf8">
              systemd sd-bus (sdbusplus)
            </text>
            <text x="605" y="82" textAnchor="middle" fontSize="10" fill="#a8c3ea">
              RAII 封裝 · 連線與 match 自動釋放
            </text>
            <text x="605" y="104" textAnchor="middle" fontSize="10" fill="#8ce9b5">
              目標：PSUSensor / State.Host
            </text>
          </svg>
        </div>

        <div className="wb-card">
          <div className="wb-card-title">
            <RefreshCw size={16} />
            <span>sdbusplus 事件迴圈追蹤（{callMode === 'async' ? '非同步 RPC' : '訊號訂閱'}）</span>
          </div>
          <div className="wb-terminal">
            {eventLog.map((line, i) => (
              <div key={`${line}-${i}`} className="term-ok">
                {`[${i + 1}] ${line}`}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // object-mapper mode: Switchboard SVG
  const runGetSubTree = () => {
    const entries = [
      '/xyz/openbmc_project/sensors/temperature/inlet_temp → xyz.openbmc_project.HwmonTempSensor',
      ...(psuSensorOnline
        ? ['/xyz/openbmc_project/sensors/voltage/p12v_rail → xyz.openbmc_project.PSUSensor']
        : []),
    ];
    dispatch({ type: 'RECORD_MAPPER_PATH', path: '/xyz/openbmc_project/sensors' });
    dispatch({ type: 'SET_MAPPER_QUERY_RESULT', result: entries.join('\n') });
  };

  return (
    <div className="wb-stack">
      <div className="wb-toolbar">
        <button
          type="button"
          className={`wb-toggle ${psuSensorOnline ? 'is-active' : ''}`}
          onClick={() => {
            dispatch({
              type: 'SET_SERVICE_STATUS',
              service: 'xyz.openbmc_project.PSUSensor.service',
              status: psuSensorOnline ? 'inactive' : 'active',
            });
            dispatch({ type: 'SET_MAPPER_QUERY_RESULT', result: null });
          }}
        >
          psusensor 服務：{psuSensorOnline ? '已上線 (InterfacesAdded)' : '已離線 (NameOwnerChanged)'}
        </button>
        <button type="button" className="wb-action-btn" onClick={runGetSubTree}>
          <Search size={14} />
          <span>執行 GetSubTree /xyz/openbmc_project/sensors</span>
        </button>
      </div>

      <div className="lab-mat">
        <svg viewBox="0 0 740 212" className="lab-svg" role="img" aria-label="ObjectMapper 全系統交換機路由圖">
          <rect x="24" y="64" width="166" height="82" rx="10" fill="#e7f0fc" stroke="#1f5ea8" strokeWidth="2" />
          <text x="107" y="96" textAnchor="middle" fontSize="12" fontWeight="700" fill="#173d6e">
            bmcweb / ipmid
          </text>
          <text x="107" y="116" textAnchor="middle" fontSize="9.5" fill="#55637d">
            只知道介面：Sensor.Value
          </text>

          <path d="M 190 105 L 268 105" stroke="#1f5ea8" strokeWidth="2.4" />
          <circle cx="230" cy="105" r="4" fill="#1f5ea8" className="pulse-dot" />

          <rect x="272" y="42" width="194" height="126" rx="12" fill="#24304a" />
          <text x="369" y="72" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fffdf8">
            ObjectMapper
          </text>
          <text x="369" y="92" textAnchor="middle" fontSize="9.5" fill="#a8c3ea">
            path → service 動態路由表
          </text>
          <text x="369" y="118" textAnchor="middle" fontSize="9.5" fill="#8ce9b5">
            /inlet_temp → HwmonTempSensor
          </text>
          <text x="369" y="138" textAnchor="middle" fontSize="9.5" fill={psuSensorOnline ? '#8ce9b5' : '#fca5a5'}>
            {psuSensorOnline ? '/p12v_rail → PSUSensor' : '/p12v_rail → (已移除)'}
          </text>

          <path d="M 466 80 L 530 62" stroke="#167c5c" strokeWidth="2.2" />
          <path
            d="M 466 130 L 530 150"
            stroke={psuSensorOnline ? '#167c5c' : '#b23434'}
            strokeWidth="2.2"
            strokeDasharray={psuSensorOnline ? undefined : '5 4'}
          />

          <rect x="534" y="28" width="182" height="66" rx="10" fill="#e4f4ee" stroke="#167c5c" strokeWidth="1.8" />
          <text x="625" y="55" textAnchor="middle" fontSize="11" fontWeight="700" fill="#24304a">
            HwmonTempSensor
          </text>
          <text x="625" y="74" textAnchor="middle" fontSize="9.5" fill="#167c5c">
            inlet_temp (在線)
          </text>

          <rect
            x="534"
            y="118"
            width="182"
            height="66"
            rx="10"
            fill={psuSensorOnline ? '#e4f4ee' : '#fbeaea'}
            stroke={psuSensorOnline ? '#167c5c' : '#b23434'}
            strokeWidth="1.8"
          />
          <text x="625" y="145" textAnchor="middle" fontSize="11" fontWeight="700" fill="#24304a">
            PSUSensor
          </text>
          <text x="625" y="164" textAnchor="middle" fontSize="9.5" fill={psuSensorOnline ? '#167c5c' : '#b23434'}>
            {psuSensorOnline ? 'p12v_rail (在線)' : '已離線 · 路由拔除'}
          </text>
        </svg>
      </div>

      <div className="wb-card">
        <div className="wb-card-title">
          <Search size={16} />
          <span>bmcweb / ipmid 查詢結果</span>
        </div>
        <pre className="wb-code-block">
          {mapperQueryResult ??
            '點擊上方「執行 GetSubTree」，模擬呼叫端向 ObjectMapper 動態反查感測器所在服務。'}
        </pre>
      </div>
    </div>
  );
}
