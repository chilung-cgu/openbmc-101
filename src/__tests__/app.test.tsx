import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';

describe('OpenBMC 101 App UI Interactions', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '#');
  });

  it('renders first lesson with analogy card and switches across 3 stage views', async () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /1\.1 Yocto Layer/ })).toBeInTheDocument();
    expect(screen.getByText(/生活類比：/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Yocto Layer 與映像組裝視覺圖/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /跨 Repo 互動圖/ }));
    expect(await screen.findByText(/本單元跨 Repo 互動拓撲/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /上游 Recipe 與實機指令/ }));
    expect(screen.getByText(/真實上游檔案逐行解剖/)).toBeInTheDocument();
    expect(screen.getByText(/通用 OpenBMC 實機查驗指令/)).toBeInTheDocument();
  });

  it('opens chapter drawer, navigates to 1.3 U-Boot, simulates fallback, and updates progress', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /切換章節目錄/ }));
    fireEvent.click(screen.getByRole('button', { name: /1\.3 U-Boot 與雙映像 bootside 切換/ }));
    expect(screen.getByRole('heading', { name: /1\.3 U-Boot/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /fw_setenv bootside b/ }));
    expect(screen.getAllByText(/PARTLABEL=rofs-b/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /標記為已讀懂/ }));
    expect(screen.getByText('1/28')).toBeInTheDocument();
  });

  it('navigates to Phase 2 lessons and interacts with upgraded lab-mat workbenches', () => {
    render(<App />);

    // 4.1 SensorPidWorkbench
    fireEvent.click(screen.getByRole('button', { name: /切換章節目錄/ }));
    fireEvent.click(screen.getByRole('button', { name: /4\.1 swampd PID/ }));
    expect(screen.getByRole('img', { name: /Sensor 探索與 swampd PID 風扇調速電路圖/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /hwmon 讀取狀態/ }));
    expect(screen.getAllByText(/Failsafe/).length).toBeGreaterThan(0);

    // 5.2 StateTargetsWorkbench
    fireEvent.click(screen.getByRole('button', { name: /切換章節目錄/ }));
    fireEvent.click(screen.getByRole('button', { name: /5\.2 obmc-\*@.target/ }));
    expect(screen.getByRole('img', { name: /State Manager 三層狀態機與 systemd target 編排圖/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /GracefulShutdown/ }));
    expect(screen.getAllByText(/pldmSoftPowerOff\.service/).length).toBeGreaterThan(0);
    expect(screen.getByText(/執行節點 1\//)).toBeInTheDocument();

    // 6.2 ProtocolTraceWorkbench
    fireEvent.click(screen.getByRole('button', { name: /切換章節目錄/ }));
    fireEvent.click(screen.getByRole('button', { name: /6\.2 Redfish GET/ }));
    expect(screen.getByRole('img', { name: /跨儲存庫協定封包傳遞時序圖/ })).toBeInTheDocument();

    // 8.2 FirmwareUpdateWorkbench
    fireEvent.click(screen.getByRole('button', { name: /切換章節目錄/ }));
    fireEvent.click(screen.getByRole('button', { name: /8\.2 obmc-flash-/ }));
    expect(screen.getByRole('img', { name: /雙映像韌體更新與 bootside 切換電路圖/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /推進更新步驟/ }));
    expect(screen.getByText(/Uploaded \(25%\)/)).toBeInTheDocument();
  });

  it('verifies bug fixes: 3.2 EntityManager Probe, 4.2 Manual PID, and 5.3 Quiesced/APR', () => {
    render(<App />);

    // 3.2 EntityManager JSON Probe workbench (was previously mismatched to bmcweb crash)
    fireEvent.click(screen.getByRole('button', { name: /切換章節目錄/ }));
    fireEvent.click(screen.getByRole('button', { name: /3\.2 EntityManager JSON Probe/ }));
    expect(screen.getByRole('img', { name: /EntityManager JSON Probe 動態組態視覺圖/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /FRU BOARD_PRODUCT_NAME/ }));
    expect(screen.getAllByText(/NO MATCH/).length).toBeGreaterThan(0);

    // 4.2 Control.Mode.Manual override
    fireEvent.click(screen.getByRole('button', { name: /切換章節目錄/ }));
    fireEvent.click(screen.getByRole('button', { name: /4\.2 Failsafe PWM/ }));
    fireEvent.click(screen.getByRole('button', { name: /Control\.Mode\.Manual/ }));
    expect(screen.getByText(/Manual Override \(Control\.Mode\.Manual=true\)/)).toBeInTheDocument();

    // 5.3 Quiesced initial state and APR AlwaysOn policy
    fireEvent.click(screen.getByRole('button', { name: /切換章節目錄/ }));
    fireEvent.click(screen.getByRole('button', { name: /5\.3 斷電恢復/ }));
    expect(screen.getAllByText(/Quiesced/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Policy: AlwaysOn/ }));
    fireEvent.click(screen.getByRole('button', { name: /模擬 AC 斷電恢復/ }));
    expect(screen.getAllByText(/Running/).length).toBeGreaterThan(0);
  });

  it('synchronizes Virtual BMC Shell busctl command directly to SensorPidWorkbench UI', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /切換章節目錄/ }));
    fireEvent.click(screen.getByRole('button', { name: /4\.2 Failsafe PWM/ }));

    const shellInput = screen.getByLabelText('虛擬 BMC Shell 指令輸入');
    fireEvent.change(shellInput, {
      target: {
        value:
          'busctl set-property xyz.openbmc_project.State.FanCtrl /xyz/openbmc_project/settings/fanctrl/zone0 xyz.openbmc_project.Control.Mode Manual b true',
      },
    });
    fireEvent.submit(shellInput.closest('form')!);

    expect(screen.getByText(/Manual Override \(Control\.Mode\.Manual=true\)/)).toBeInTheDocument();
    expect(screen.getAllByText(/\[State Synced\]/).length).toBeGreaterThan(0);
  });

  it('renders async React Flow + ELK cross-repo graph, PID oscilloscope controls, and completes Ch1 Debug Mission', async () => {
    render(<App />);

    // 1. React Flow + ELK graph in 跨 Repo 互動圖 tab
    fireEvent.click(screen.getByRole('tab', { name: /跨 Repo 互動圖/ }));
    expect((await screen.findAllByText('openbmc')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('linux')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /重置視角/ })).toBeInTheDocument();

    // 2. PID oscilloscope controls in Lesson 4.1
    fireEvent.click(screen.getByRole('button', { name: /切換章節目錄/ }));
    fireEvent.click(screen.getByRole('button', { name: /4\.1 swampd PID/ }));
    expect(screen.getByRole('img', { name: /即時 PID 溫度與風扇 PWM 波形示波器/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /注入 \+40W 熱負載突波/ }));
    expect(screen.getByRole('button', { name: /已注入 \+40W 熱負載 \(100W\)/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /單步推進 \(\+1s\)/ }));

    // 3. Ch1 Debug Mission tab solve flow
    fireEvent.click(screen.getByRole('button', { name: /切換章節目錄/ }));
    fireEvent.click(screen.getByRole('button', { name: /1\.1 Yocto Layer/ }));
    fireEvent.click(screen.getByRole('tab', { name: /故障除錯關卡/ }));
    expect(screen.getByText(/Ch1 實戰：降級備援映像與失聯的 hwmon 節點/)).toBeInTheDocument();
    expect(screen.getByText('除錯關卡 0/8')).toBeInTheDocument();
    expect(screen.getAllByLabelText('關卡快速診斷指令')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: '切回 Side A' }));
    fireEvent.click(screen.getByRole('button', { name: '綁定 lm75' }));

    expect((await screen.findAllByText(/關卡修復通過/)).length).toBeGreaterThan(0);
    expect(screen.getByText('除錯關卡 1/8')).toBeInTheDocument();
  });

  it('supports v1.1.0 dedicated FruScanner, LoggingSel, Ch3.3 no-PID scope, Ch8.1 signature check, and 15-Repo map', async () => {
    render(<App />);

    // 1. Ch3.1 FruScannerWorkbench
    fireEvent.click(screen.getByRole('button', { name: /切換章節目錄/ }));
    fireEvent.click(screen.getByRole('button', { name: /3\.1 FruDevice 掃描/ }));
    expect(screen.getByRole('img', { name: /FruDevice I2C 匯流排矩陣掃描與 FRU EEPROM 解碼圖/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /blacklist\.json 封鎖 Bus 2/ }));
    expect(screen.getByText(/Bus Blacklisted/)).toBeInTheDocument();

    // 2. Ch3.3 hides PID oscilloscope prematurely
    fireEvent.click(screen.getByRole('button', { name: /切換章節目錄/ }));
    fireEvent.click(screen.getByRole('button', { name: /3\.3 dbus-sensors/ }));
    expect(screen.queryByRole('img', { name: /即時 PID 溫度與風扇 PWM 波形示波器/ })).not.toBeInTheDocument();
    expect(screen.getByText(/dbus-sensors 屬性與警報閾值狀態契約/)).toBeInTheDocument();

    // 3. Ch4.3 LoggingSelWorkbench
    fireEvent.click(screen.getByRole('button', { name: /切換章節目錄/ }));
    fireEvent.click(screen.getByRole('button', { name: /4\.3 phosphor-logging 結構化事件與 SEL/ }));
    expect(screen.getByRole('img', { name: /phosphor-logging 結構化事件與 SEL 管線圖/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /觸發 Host Quiesce 異常/ }));
    expect(screen.getAllByText(/State\.Host\.Error\.Timeout/).length).toBeGreaterThan(0);

    // 4. Ch8.1 FirmwareUpdateWorkbench RSA signature failure toggle
    fireEvent.click(screen.getByRole('button', { name: /切換章節目錄/ }));
    fireEvent.click(screen.getByRole('button', { name: /8\.1 Software\.Version/ }));
    fireEvent.click(screen.getByRole('button', { name: /RSA-SHA256 驗簽/ }));
    fireEvent.click(screen.getByRole('button', { name: /推進更新步驟/ }));
    fireEvent.click(screen.getByRole('button', { name: /推進更新步驟/ }));
    expect(screen.getByText(/RSA 驗簽失敗 \(已阻擋燒錄\)/)).toBeInTheDocument();

    // 5. Global 15-Repo Overview Map & one-click lesson jump
    fireEvent.click(screen.getByRole('button', { name: /15-Repo 總覽地圖/ }));
    expect(await screen.findByText(/全系統 15-Repo 互動總覽地圖/)).toBeInTheDocument();
    expect((await screen.findAllByText('phosphor-objmgr')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /2\.4 ObjectMapper 全系統通訊錄/ }));
    expect(screen.getByRole('heading', { name: /2\.4 ObjectMapper 全系統通訊錄/ })).toBeInTheDocument();
  });

  it('supports v1.2.0 CrossRepoGraph fullscreen/focus reset, wide-stage toggle, Ctrl+K search, and one-click UpstreamRef shell execution', async () => {
    render(<App />);

    // 1. Ctrl+K opens drawer and full-text searches blacklist.json -> Ch3.1
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const searchInput = screen.getByLabelText('搜尋課程');
    fireEvent.change(searchInput, { target: { value: 'blacklist.json' } });
    expect(screen.getByRole('button', { name: /3\.1 FruDevice 掃描/ })).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'pldmSoftPowerOff' } });
    expect(screen.getByRole('button', { name: /7\.4 PLDM 與 IPMI/ })).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: '' } });

    // Select 1.3 U-Boot lesson and test UpstreamRefPanel -> Run in Virtual BMC Shell
    fireEvent.click(screen.getByRole('button', { name: /1\.3 U-Boot 與雙映像 bootside 切換/ }));
    fireEvent.click(screen.getByRole('tab', { name: /上游 Recipe 與實機指令/ }));
    const runButtons = screen.getAllByRole('button', { name: /在虛擬 Shell 執行/ });
    expect(runButtons.length).toBeGreaterThan(0);
    fireEvent.click(runButtons[0]);

    // Switches back to workbench tab and prints command output inside Virtual BMC Shell
    expect(screen.getByRole('tab', { name: /互動模擬工作台/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByText(/bootside=/).length).toBeGreaterThan(0);

    // 2. Wide-stage focus toggle hides & restores LessonGuide
    const wideBtn = screen.getByRole('button', { name: /寬螢幕舞台/ });
    fireEvent.click(wideBtn);
    expect(screen.queryByText(/生活類比：/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /顯示右側導讀/ }));
    expect(screen.getByText(/生活類比：/)).toBeInTheDocument();

    // 3. CrossRepoGraph focus & fullscreen modal + Escape close
    fireEvent.click(screen.getByRole('tab', { name: /跨 Repo 互動圖/ }));
    expect(await screen.findByRole('button', { name: /全螢幕展開/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /全螢幕展開/ }));
    expect(screen.getByRole('dialog', { name: /跨 Repo 互動圖全螢幕檢視/ })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /跨 Repo 互動圖全螢幕檢視/ })).not.toBeInTheDocument();

    // Selecting an edge focuses & reveals 顯示全部 button, which resets focus
    const edgeTrigger = screen.getByText(/燒錄備用分區後寫入/);
    fireEvent.click(edgeTrigger);
    const showAllBtn = screen.getByRole('button', { name: /顯示全部/ });
    fireEvent.click(showAllBtn);
    expect(screen.queryByRole('button', { name: /顯示全部/ })).not.toBeInTheDocument();
  });
});
