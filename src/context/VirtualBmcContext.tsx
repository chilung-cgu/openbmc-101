import { createContext, useCallback, useContext, useEffect, useReducer, useState } from 'react';
import type { LessonSpec } from '../types/curriculum';
import type { ShellHistoryEntry, VirtualBmcAction, VirtualBmcState } from '../types/virtualBmc';
import { createInitialVirtualBmcState, virtualBmcReducer } from '../lib/virtualBmc';

export interface CommandExecutionResult {
  output: string[];
  isError?: boolean;
  actions: VirtualBmcAction[];
  syncBadge?: string;
}

export type VirtualBmcCommandExecutor = (
  cmd: string,
  state: VirtualBmcState,
) => CommandExecutionResult;

export interface VirtualBmcContextValue {
  state: VirtualBmcState;
  dispatch: React.Dispatch<VirtualBmcAction>;
  lesson: LessonSpec;
  shellHistory: ShellHistoryEntry[];
  runCommand: (cmd: string) => CommandExecutionResult;
  clearHistory: () => void;
  resetState: () => void;
}

const VirtualBmcContext = createContext<VirtualBmcContextValue | null>(null);

const defaultCommandExecutor: VirtualBmcCommandExecutor = (cmd) => ({
  output: [`sh: command handler unavailable for "${cmd}"`],
  isError: true,
  actions: [],
});

interface VirtualBmcProviderProps {
  lesson: LessonSpec;
  faultPatch?: Partial<VirtualBmcState>;
  resetNonce?: number;
  commandExecutor?: VirtualBmcCommandExecutor;
  children: React.ReactNode;
}

export function VirtualBmcProvider({
  lesson,
  faultPatch,
  resetNonce = 0,
  commandExecutor = defaultCommandExecutor,
  children,
}: VirtualBmcProviderProps) {
  const [state, dispatch] = useReducer(
    virtualBmcReducer,
    { lesson, faultPatch },
    (arg) => createInitialVirtualBmcState(arg.lesson, arg.faultPatch),
  );
  const [shellHistory, setShellHistory] = useState<ShellHistoryEntry[]>([]);
  const [entryCounter, setEntryCounter] = useState(1);

  useEffect(() => {
    dispatch({
      type: 'PATCH_STATE',
      patch: createInitialVirtualBmcState(lesson, faultPatch),
    });
    setShellHistory([]);
  }, [lesson, faultPatch, resetNonce]);

  const runCommand = useCallback(
    (rawCmd: string): CommandExecutionResult => {
      const cmd = rawCmd.trim();
      if (!cmd) {
        return { output: [], actions: [] };
      }

      if (cmd === 'clear') {
        setShellHistory([]);
        return { output: [], actions: [] };
      }

      const result = commandExecutor(cmd, state);
      dispatch({ type: 'RECORD_COMMAND', cmd });
      for (const action of result.actions) {
        dispatch(action);
      }
      if (result.syncBadge) {
        dispatch({ type: 'SET_LAST_SYNC_BADGE', badge: result.syncBadge });
      }

      const id = `sh-${entryCounter}`;
      setEntryCounter((n) => n + 1);
      setShellHistory((prev) => [
        ...prev,
        {
          id,
          cmd,
          output: result.output,
          isError: result.isError,
          syncBadge: result.syncBadge,
        },
      ]);

      return result;
    },
    [commandExecutor, entryCounter, state],
  );

  const clearHistory = useCallback(() => {
    setShellHistory([]);
  }, []);

  const resetState = useCallback(() => {
    dispatch({
      type: 'PATCH_STATE',
      patch: createInitialVirtualBmcState(lesson, faultPatch),
    });
    setShellHistory([]);
  }, [faultPatch, lesson]);

  return (
    <VirtualBmcContext.Provider
      value={{
        state,
        dispatch,
        lesson,
        shellHistory,
        runCommand,
        clearHistory,
        resetState,
      }}
    >
      {children}
    </VirtualBmcContext.Provider>
  );
}

export function useVirtualBmc(): VirtualBmcContextValue {
  const ctx = useContext(VirtualBmcContext);
  if (!ctx) {
    throw new Error('useVirtualBmc must be used inside a VirtualBmcProvider');
  }
  return ctx;
}
