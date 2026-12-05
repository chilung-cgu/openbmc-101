import { useState } from 'react';
import { Check, Copy, FileCode2, Terminal, GitBranch, Layers, Play } from 'lucide-react';
import type { LessonSpec } from '../../types/curriculum';
import { CORE_REPOS } from '../../data/repos';
import { useVirtualBmc } from '../../context/VirtualBmcContext';
import { canRunInVirtualShell } from '../../lib/bmcShell';

interface UpstreamRefPanelProps {
  lesson: LessonSpec;
  onRunInShell?: (cmd: string) => void;
}

export function UpstreamRefPanel({ lesson, onRunInShell }: UpstreamRefPanelProps) {
  const { state, runCommand } = useVirtualBmc();
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const handleCopy = async (cmd: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedIndex(idx);
      setTimeout(() => setCopiedIndex(null), 1500);
    } catch {
      // Clipboard API may be unavailable in restricted HTTP contexts; fail quietly without alert()
      setCopiedIndex(null);
    }
  };

  const involvedWithChains = lesson.crossRepoGraph.involvedRepoIds
    .map((id) => CORE_REPOS[id])
    .filter((repo) => Boolean(repo.runtimeChain));

  return (
    <div className="wb-stack">
      <div className="wb-card">
        <div className="wb-card-title">
          <FileCode2 size={16} />
          <span>上游 Yocto Recipe 實證來源（openbmc/openbmc）</span>
        </div>
        <div className="recipe-list">
          {lesson.upstreamRef.recipes.map((rec) => {
            const repo = CORE_REPOS[rec.repoId];
            return (
              <div key={`${rec.repoId}-${rec.recipePath}`} className="recipe-item">
                <div className="recipe-header">
                  <strong>{repo.name}</strong>
                  <code className="recipe-path">{rec.recipePath}</code>
                </div>
                <div className="wb-pill-wrap">
                  {rec.artifacts.map((art) => (
                    <code key={art} className="wb-code-pill">
                      {art}
                    </code>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {involvedWithChains.length > 0 && (
        <div className="wb-card">
          <div className="wb-card-title">
            <Layers size={16} />
            <span>執行期四層身分脈絡（systemd → binary → D-Bus 服務 → 物件路徑）</span>
          </div>
          <div className="recipe-list">
            {involvedWithChains.map((repo) => (
              <div key={repo.id} className="runtime-chain-box">
                <div>
                  <strong>{repo.name}</strong> · systemd: <code>{repo.runtimeChain?.systemdService}</code>
                </div>
                <div>
                  └─ 執行檔：<code>{repo.runtimeChain?.binary}</code>
                </div>
                {repo.runtimeChain?.dbusService && (
                  <div>
                    &nbsp;&nbsp;&nbsp;└─ D-Bus 服務：<code>{repo.runtimeChain.dbusService}</code>
                  </div>
                )}
                {repo.runtimeChain?.dbusObjectPath && (
                  <div>
                    &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;└─ 物件路徑：<code>{repo.runtimeChain.dbusObjectPath}</code>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {lesson.upstreamRef.annotatedSnippet && (
        <div className="wb-card">
          <div className="wb-card-title">
            <FileCode2 size={16} />
            <span>真實上游檔案逐行解剖：{lesson.upstreamRef.annotatedSnippet.title}</span>
          </div>
          <div className="recipe-path" style={{ marginBottom: '0.5rem' }}>
            {lesson.upstreamRef.annotatedSnippet.sourcePath}
          </div>
          <div className="annotated-lines">
            {lesson.upstreamRef.annotatedSnippet.lines.map((row, idx) => (
              <div key={`${row.code}-${idx}`} className="annotated-row">
                <code className="annotated-code">{row.code}</code>
                {row.note && <span className="annotated-note">{row.note}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="wb-card">
        <div className="wb-card-title">
          <GitBranch size={16} />
          <span>對外契約 / D-Bus 介面（xyz.openbmc_project.*）</span>
        </div>
        <div className="wb-pill-wrap">
          {lesson.upstreamRef.dbusInterfaces.map((intf) => (
            <code key={intf} className="wb-code-pill is-dbus">
              {intf}
            </code>
          ))}
        </div>
      </div>

      <div className="wb-card">
        <div className="wb-card-title">
          <Terminal size={16} />
          <span>通用 OpenBMC 實機查驗指令</span>
        </div>
        <div className="cli-list">
          {lesson.upstreamRef.cliCommands.map((item, idx) => {
            const runnable = canRunInVirtualShell(item.cmd, state);
            return (
              <div key={item.cmd} className="cli-item">
                <div className="cli-purpose">{item.purpose}</div>
                <div className="cli-cmd-row">
                  <code>{item.cmd}</code>
                  <div className="cli-cmd-actions">
                    {runnable && (
                      <button
                        type="button"
                        className="run-shell-btn"
                        onClick={() => {
                          runCommand(item.cmd);
                          onRunInShell?.(item.cmd);
                        }}
                      >
                        <Play size={13} />
                        <span>在虛擬 Shell 執行</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="copy-btn"
                      onClick={() => handleCopy(item.cmd, idx)}
                      aria-label="複製指令"
                    >
                      {copiedIndex === idx ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copiedIndex === idx ? '已複製' : '複製'}</span>
                    </button>
                  </div>
                </div>
                <pre className="wb-code-block">{item.sampleOutput}</pre>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
