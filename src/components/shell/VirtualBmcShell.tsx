import { useEffect, useRef, useState } from 'react';
import { Terminal, Trash2 } from 'lucide-react';
import { useVirtualBmc } from '../../context/VirtualBmcContext';
import { getQuickCommandsForLesson } from '../../lib/bmcShell';
import './VirtualBmcShell.css';

export interface VirtualBmcShellProps {
  quickCommandsOverride?: { label: string; cmd: string }[];
  quickCommandsLabel?: string;
}

export function VirtualBmcShell({
  quickCommandsOverride,
  quickCommandsLabel = '快速指令',
}: VirtualBmcShellProps = {}) {
  const { lesson, shellHistory, runCommand, clearHistory } = useVirtualBmc();
  const [input, setInput] = useState('');
  const [historyCursor, setHistoryCursor] = useState<number | null>(null);
  const terminalRef = useRef<HTMLDivElement | null>(null);

  const quickCommands = quickCommandsOverride ?? getQuickCommandsForLesson(lesson);
  const enteredCommands = shellHistory.map((item) => item.cmd);

  useEffect(() => {
    setHistoryCursor(null);
  }, [lesson.id]);

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [shellHistory]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    runCommand(trimmed);
    setInput('');
    setHistoryCursor(null);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (enteredCommands.length === 0) return;

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const nextCursor =
        historyCursor === null
          ? enteredCommands.length - 1
          : Math.max(0, historyCursor - 1);
      setHistoryCursor(nextCursor);
      setInput(enteredCommands[nextCursor]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyCursor === null) return;
      if (historyCursor >= enteredCommands.length - 1) {
        setHistoryCursor(null);
        setInput('');
      } else {
        const nextCursor = historyCursor + 1;
        setHistoryCursor(nextCursor);
        setInput(enteredCommands[nextCursor]);
      }
    }
  }

  return (
    <section className="bmc-shell-card" aria-label="虛擬 BMC Shell 沙盒">
      <div className="bmc-shell-header">
        <div className="bmc-shell-title">
          <Terminal size={16} aria-hidden="true" />
          <span>虛擬 BMC Shell 沙盒</span>
          <span className="bmc-shell-hint">輸入 help 查看支援指令</span>
        </div>
        <button
          type="button"
          className="bmc-shell-clear-btn"
          onClick={clearHistory}
          aria-label="清除終端機紀錄"
        >
          <Trash2 size={13} aria-hidden="true" />
          <span>清除</span>
        </button>
      </div>

      <div className="bmc-shell-chips" aria-label={quickCommandsLabel}>
        {quickCommands.map((qc) => (
          <button
            key={qc.cmd}
            type="button"
            className="bmc-shell-chip"
            onClick={() => runCommand(qc.cmd)}
            title={qc.cmd}
          >
            {qc.label}
          </button>
        ))}
      </div>

      <div className="bmc-shell-terminal" ref={terminalRef}>
        {shellHistory.length === 0 ? (
          <div className="bmc-shell-welcome">
            已連線至 OpenBMC 模擬終端機。點擊上方快速指令，或直接輸入指令（支援上下鍵歷史紀錄）。
          </div>
        ) : (
          shellHistory.map((entry) => (
            <div key={entry.id} className="bmc-shell-entry">
              <div className="bmc-shell-cmd-row">
                <span className="bmc-shell-prompt">root@bmc:~# </span>
                <span className="bmc-shell-cmd-text">{entry.cmd}</span>
                {entry.syncBadge && (
                  <span className="bmc-shell-sync-badge" title={entry.syncBadge}>
                    [State Synced] {entry.syncBadge}
                  </span>
                )}
              </div>
              {entry.output.length > 0 && (
                <pre
                  className={`bmc-shell-output ${entry.isError ? 'is-error' : ''}`}
                >
                  {entry.output.join('\n')}
                </pre>
              )}
            </div>
          ))
        )}

        <form className="bmc-shell-input-row" onSubmit={handleSubmit}>
          <span className="bmc-shell-prompt">root@bmc:~# </span>
          <input
            type="text"
            className="bmc-shell-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="輸入指令（例如 obmcutil state 或 help）"
            aria-label="虛擬 BMC Shell 指令輸入"
            autoComplete="off"
            spellCheck={false}
          />
        </form>
      </div>
    </section>
  );
}
