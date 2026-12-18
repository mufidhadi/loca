import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {DeviceEventEmitter} from 'react-native';
import {Loca} from './native';
import {Category, ModelInfo, Tx, TxInput} from './types';

interface StoreValue {
  loading: boolean;
  txs: Tx[];
  pending: Tx[];
  cats: Category[];
  models: ModelInfo[];
  progress: Record<string, number>;
  threshold: number;
  allowBelow: boolean;
  refresh: () => Promise<void>;
  refreshModels: () => Promise<void>;
  addTx: (input: TxInput) => Promise<number>;
  updateTx: (id: number, input: TxInput) => Promise<void>;
  deleteTx: (id: number) => Promise<void>;
  deleteTxs: (ids: number[]) => Promise<void>;
  approveTx: (id: number) => Promise<void>;
  denyTx: (id: number) => Promise<void>;
  addCat: (name: string, icon: string, color: string) => Promise<void>;
  updateCat: (id: number, name: string, icon: string, color: string) => Promise<void>;
  deleteCat: (id: number) => Promise<void>;
  deleteCats: (ids: number[]) => Promise<void>;
  downloadModel: (id: string) => Promise<void>;
  deleteModel: (id: string) => Promise<void>;
  // security
  pinSet: boolean;
  bioEnabled: boolean;
  bioAvailable: boolean;
  refreshSecurity: () => Promise<void>;
  savePin: (pin: string) => Promise<void>;
  verifyPin: (pin: string) => Promise<boolean>;
  removePin: () => Promise<void>;
  saveBio: (enabled: boolean) => Promise<void>;
  // approval settings
  saveApprovalSettings: (threshold: number, allowBelow: boolean) => Promise<void>;
}

const Ctx = createContext<StoreValue | null>(null);

export function StoreProvider({children}: {children: React.ReactNode}) {
  const [loading, setLoading] = useState(true);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [pending, setPending] = useState<Tx[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [pinSet, setPinSet] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(false);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [threshold, setThreshold] = useState(0.65);
  const [allowBelow, setAllowBelow] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const [t, c, p] = await Promise.all([
        Loca.listTransactions(),
        Loca.listCategories(),
        Loca.listPendingTransactions(),
      ]);
      setTxs(JSON.parse(t));
      setCats(JSON.parse(c));
      setPending(JSON.parse(p));
    } catch (e) {
      console.warn('refresh failed', e);
    }
  }, []);

  const refreshModels = useCallback(async () => {
    try {
      setModels(JSON.parse(await Loca.modelStatus()));
    } catch (e) {
      console.warn('refreshModels failed', e);
    }
  }, []);

  const refreshSecurity = useCallback(async () => {
    try {
      const [p, b, a] = await Promise.all([Loca.hasPin(), Loca.isBiometricEnabled(), Loca.biometricAvailable()]);
      setPinSet(p);
      setBioEnabled(b);
      setBioAvailable(a);
    } catch (e) {
      console.warn('refreshSecurity failed', e);
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const s = JSON.parse(await Loca.getApprovalSettings());
      if (typeof s.threshold === 'number') setThreshold(s.threshold);
      setAllowBelow(!!s.allowBelowThreshold);
    } catch (e) {
      console.warn('refreshSettings failed', e);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await Promise.all([refresh(), refreshModels(), refreshSecurity(), refreshSettings()]);
      setLoading(false);
    })();
    const subs = [
      DeviceEventEmitter.addListener('locaTransactionsChanged', () => {
        refresh();
      }),
      DeviceEventEmitter.addListener('locaModelsChanged', () => {
        refreshModels();
      }),
      DeviceEventEmitter.addListener('locaModelProgress', (payload: any) => {
        try {
          const p = typeof payload === 'string' ? JSON.parse(payload) : payload;
          setProgress(prev => ({...prev, [p.id]: p.progress}));
        } catch {}
      }),
    ];
    return () => subs.forEach(s => s.remove());
  }, [refresh, refreshModels, refreshSecurity, refreshSettings]);

  const addTx = useCallback(
    async (input: TxInput) => {
      const id = await Loca.addTransaction(JSON.stringify(input));
      await refresh();
      return id;
    },
    [refresh],
  );

  const updateTx = useCallback(
    async (id: number, input: TxInput) => {
      await Loca.updateTransaction(id, JSON.stringify(input));
      await refresh();
    },
    [refresh],
  );

  const deleteTx = useCallback(
    async (id: number) => {
      await Loca.deleteTransaction(id);
      await refresh();
    },
    [refresh],
  );

  const deleteTxs = useCallback(
    async (ids: number[]) => {
      await Loca.deleteTransactions(ids);
      await refresh();
    },
    [refresh],
  );

  const approveTx = useCallback(
    async (id: number) => {
      await Loca.approveTransaction(id);
      await refresh();
    },
    [refresh],
  );

  const denyTx = useCallback(
    async (id: number) => {
      await Loca.denyTransaction(id);
      await refresh();
    },
    [refresh],
  );

  const addCat = useCallback(
    async (name: string, icon: string, color: string) => {
      await Loca.addCategory(JSON.stringify({name, icon, color}));
      await refresh();
    },
    [refresh],
  );

  const updateCat = useCallback(
    async (id: number, name: string, icon: string, color: string) => {
      await Loca.updateCategory(id, JSON.stringify({name, icon, color}));
      await refresh();
    },
    [refresh],
  );

  const deleteCat = useCallback(
    async (id: number) => {
      await Loca.deleteCategory(id);
      await refresh();
    },
    [refresh],
  );

  const deleteCats = useCallback(
    async (ids: number[]) => {
      await Loca.deleteCategories(ids);
      await refresh();
    },
    [refresh],
  );

  const downloadModel = useCallback(
    async (id: string) => {
      setProgress(prev => ({...prev, [id]: 0}));
      try {
        await Loca.downloadModel(id);
        await refreshModels();
      } finally {
        setProgress(prev => {
          const next = {...prev};
          delete next[id];
          return next;
        });
      }
    },
    [refreshModels],
  );

  const deleteModel = useCallback(
    async (id: string) => {
      await Loca.deleteModel(id);
      await refreshModels();
    },
    [refreshModels],
  );

  const savePin = useCallback(async (pin: string) => {
    await Loca.setPin(pin);
    await refreshSecurity();
  }, [refreshSecurity]);

  const verifyPin = useCallback(async (pin: string) => Loca.verifyPin(pin), []);

  const removePin = useCallback(async () => {
    await Loca.clearPin();
    await refreshSecurity();
  }, [refreshSecurity]);

  const saveBio = useCallback(async (enabled: boolean) => {
    await Loca.setBiometricEnabled(enabled);
    await refreshSecurity();
  }, [refreshSecurity]);

  const saveApprovalSettings = useCallback(async (nextThreshold: number, nextAllowBelow: boolean) => {
    const clamped = Math.min(1, Math.max(0, nextThreshold));
    setThreshold(clamped);
    setAllowBelow(nextAllowBelow);
    await Loca.setApprovalSettings(JSON.stringify({threshold: clamped, allowBelowThreshold: nextAllowBelow}));
  }, []);

  const value = useMemo<StoreValue>(
    () => ({
      loading,
      txs,
      pending,
      cats,
      models,
      progress,
      threshold,
      allowBelow,
      refresh,
      refreshModels,
      addTx,
      updateTx,
      deleteTx,
      deleteTxs,
      approveTx,
      denyTx,
      addCat,
      updateCat,
      deleteCat,
      deleteCats,
      downloadModel,
      deleteModel,
      pinSet,
      bioEnabled,
      bioAvailable,
      refreshSecurity,
      savePin,
      verifyPin,
      removePin,
      saveBio,
      saveApprovalSettings,
    }),
    [
      loading, txs, pending, cats, models, progress, threshold, allowBelow, refresh, refreshModels, addTx,
      updateTx, deleteTx, deleteTxs, approveTx, denyTx, addCat, updateCat, deleteCat, deleteCats, downloadModel, deleteModel,
      pinSet, bioEnabled, bioAvailable, refreshSecurity, savePin, verifyPin, removePin, saveBio,
      saveApprovalSettings,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): StoreValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}
