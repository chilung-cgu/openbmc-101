import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../App';

describe('OpenBMC 101 App UI Interactions', () => {
  it('renders first lesson with analogy card and switches across 3 stage views', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /1\.1 Yocto Layer/ })).toBeInTheDocument();
    expect(screen.getByText(/生活類比：/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Yocto Layer 與映像組裝視覺圖/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /跨 Repo 互動圖/ }));
    expect(screen.getByText(/本單元跨 Repo 互動拓撲/)).toBeInTheDocument();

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
    expect(screen.getByText('1/7')).toBeInTheDocument();
  });
});
