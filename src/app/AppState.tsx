import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Analysis, MachineProfile } from '../types';
import type { StoredMachine } from '../storage/machines';
import { listMachines } from '../storage/machines';
import { getEngineerMode, setEngineerMode as saveEngineerMode } from '../storage/settings';

export type MachineOrigin = 'own' | 'sample' | 'ghost';

export interface AppStateValue {
  machines: StoredMachine[];
  refreshMachines: () => void;
  currentMachine: MachineProfile | null;
  origin: MachineOrigin;
  /** Set when a sample's own healthy recording was analyzed first. */
  sampleBaselineFeatures: Analysis['features'] | undefined;
  analysis: Analysis | null;
  setCurrentMachine: (m: MachineProfile | null, origin?: MachineOrigin) => void;
  setAnalysis: (a: Analysis | null, baseline?: Analysis['features']) => void;
  engineerMode: boolean;
  setEngineerMode: (v: boolean) => void;
  /** False when localStorage writes failed (shows the "saving unavailable" banner). */
  storageOk: boolean;
}

const AppStateContext = createContext<AppStateValue | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [machines, setMachines] = useState<StoredMachine[]>(() => listMachines());
  const [currentMachine, setMachine] = useState<MachineProfile | null>(null);
  const [origin, setOrigin] = useState<MachineOrigin>('own');
  const [analysis, setAnalysisState] = useState<Analysis | null>(null);
  const [sampleBaselineFeatures, setSampleBaseline] = useState<Analysis['features'] | undefined>(undefined);
  const [engineerMode, setEngineer] = useState<boolean>(() => getEngineerMode());
  const [storageOk, setStorageOk] = useState(true);

  const refreshMachines = useCallback(() => setMachines(listMachines()), []);

  const setCurrentMachine = useCallback((m: MachineProfile | null, o: MachineOrigin = 'own') => {
    setMachine(m);
    setOrigin(o);
  }, []);

  const setAnalysis = useCallback((a: Analysis | null, baseline?: Analysis['features']) => {
    setAnalysisState(a);
    setSampleBaseline(baseline);
  }, []);

  const setEngineerMode = useCallback((v: boolean) => {
    setEngineer(v);
    setStorageOk(saveEngineerMode(v));
  }, []);

  const value = useMemo<AppStateValue>(
    () => ({
      machines,
      refreshMachines,
      currentMachine,
      origin,
      sampleBaselineFeatures,
      analysis,
      setCurrentMachine,
      setAnalysis,
      engineerMode,
      setEngineerMode,
      storageOk,
    }),
    [
      machines,
      refreshMachines,
      currentMachine,
      origin,
      sampleBaselineFeatures,
      analysis,
      setCurrentMachine,
      setAnalysis,
      engineerMode,
      setEngineerMode,
      storageOk,
    ],
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppStateValue {
  const v = useContext(AppStateContext);
  if (!v) throw new Error('useAppState must be used inside AppStateProvider');
  return v;
}
