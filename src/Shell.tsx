import React, {useCallback, useEffect, useRef, useState} from 'react';
import {View, Pressable, DeviceEventEmitter, AppState} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideOutDown,
  ZoomIn,
  ZoomOut,
  LinearTransition,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  Easing,
} from 'react-native-reanimated';
import {Button, Spinner, Typography} from 'heroui-native';
import {Camera, ChevronRight, ClipboardCheck, House, Image as ImageIcon, Mic, PenLine, Plus, ReceiptText, Settings as SettingsIcon, Tags} from 'lucide-react-native';
import {C} from './theme';
import {useStore} from './store';
import {Loca} from './native';
import {Draft} from './types';
import {formatIDR, parseAmountInput, todayISO, sourceLabel} from './format';
import Dashboard from './screens/Dashboard';
import Transactions from './screens/Transactions';
import Categories from './screens/Categories';
import Settings from './screens/Settings';
import Models from './screens/Models';
import Review from './screens/Review';
import Editor from './screens/Editor';
import Detail from './screens/Detail';
import PinSetup from './screens/PinSetup';
import CategoryEdit from './screens/CategoryEdit';
import Voice from './screens/Voice';
import Approvals from './screens/Approvals';
import CategoryDetail from './screens/CategoryDetail';
import {clearBackgroundLockSuppression, suppressNextBackgroundLock} from './lockGuard';

type TabKey = 'home' | 'tx' | 'approval' | 'cat' | 'set';

type Route =
  | {k: 'add'}
  | {k: 'review'; draft: Draft | null; raw: string; source: string; transcript?: string; image?: string}
  | {k: 'detail'; id: number}
  | {k: 'editor'; tx?: import('../src/types').Tx; approveOnSave?: boolean}
  | {k: 'models'}
  | {k: 'pin'; mode: 'set' | 'change'}
  | {k: 'category'; cat?: import('../src/types').Category; backTo?: Route}
  | {k: 'categoryDetail'; catId: number}
  | {k: 'voice'}
  | {k: 'onboarding'};

const TABS: {key: TabKey; Icon: React.ComponentType<{size?: number; color?: string; strokeWidth?: number}>; label: string}[] = [
  {key: 'home', Icon: House, label: 'Beranda'},
  {key: 'tx', Icon: ReceiptText, label: 'Transaksi'},
  {key: 'approval', Icon: ClipboardCheck, label: 'Approval'},
  {key: 'cat', Icon: Tags, label: 'Kategori'},
  {key: 'set', Icon: SettingsIcon, label: 'Atur'},
];

export default function Shell() {
  const store = useStore();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TabKey>('home');
  const [route, setRoute] = useState<Route | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<any>(null);
  const onboardingShown = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  // First-run: show model download onboarding when no model is present yet.
  useEffect(() => {
    if (!store.loading && store.models.length > 0 && !onboardingShown.current) {
      onboardingShown.current = true;
      if (store.models.every(m => !m.downloaded)) {
        setRoute({k: 'onboarding'});
      }
    }
  }, [store.loading, store.models]);

  const processImage = useCallback(
    async (path: string, source: string) => {
      setBusy('Mirage membaca gambar di perangkat…');
      try {
        const resStr = await Loca.mirageAnalyze(path, '', '');
        const res = JSON.parse(resStr);
        if (!res.ok) {
          if (res.error === 'model_mirage_missing') {
            showToast('Model Mirage belum diunduh');
            setRoute({k: 'models'});
            return;
          }
          throw new Error(res.error || 'Mirage gagal membaca gambar');
        }
        const raw: string = res.raw;
        const draftStr = await Loca.normalizeMirage(raw);
        const draft: Draft | null = draftStr && draftStr !== 'null' ? JSON.parse(draftStr) : null;
        setRoute({k: 'review', draft, raw, source, image: path});
      } catch (e: any) {
        showToast('Gagal memproses gambar: ' + (e?.message ?? e));
      } finally {
        setBusy(null);
      }
    },
    [showToast],
  );

  const takePhoto = useCallback(async () => {
    try {
      setRoute(null);
      suppressNextBackgroundLock();
      const path = await Loca.takePhoto();
      clearBackgroundLockSuppression();
      await processImage(path, 'mirage_camera');
    } catch (e: any) {
      clearBackgroundLockSuppression();
      if (e?.code === 'LOCA_CANCELLED' || String(e?.message ?? '').includes('dibatalkan')) return;
      showToast('Kamera gagal: ' + (e?.message ?? e));
    } finally {
      clearBackgroundLockSuppression();
    }
  }, [processImage, showToast]);

  const pickGallery = useCallback(async () => {
    try {
      setRoute(null);
      suppressNextBackgroundLock();
      const path = await Loca.pickImage();
      clearBackgroundLockSuppression();
      await processImage(path, 'mirage_gallery');
    } catch (e: any) {
      clearBackgroundLockSuppression();
      if (e?.code === 'LOCA_CANCELLED' || String(e?.message ?? '').includes('dibatalkan')) return;
      showToast('Galeri gagal: ' + (e?.message ?? e));
    } finally {
      clearBackgroundLockSuppression();
    }
  }, [processImage, showToast]);

  const runVoiceFile = useCallback(
    async (path: string) => {
      setBusy('Whistle ID mentranskripsi suara…');
      try {
        const res = JSON.parse(await Loca.transcribeWav(path, 'id'));
        if (!res.ok) throw new Error(res.error || 'Whistle gagal');
        const whistleRaw = res.raw as string;
        const transcript = await Loca.normalizeWhistle(whistleRaw);
        if (!transcript) throw new Error('transkrip kosong');
        setBusy('Needle membaca transkrip…');
        const needleOuter = JSON.parse(await Loca.needleExtract(transcript));
        if (!needleOuter.ok) throw new Error(needleOuter.error || 'Needle gagal');
        const raw = needleOuter.raw as string;
        const draftStr = await Loca.normalizeNeedle(raw, transcript);
        const draft = draftStr && draftStr !== 'null' ? (JSON.parse(draftStr) as Draft) : null;
        setRoute({k: 'review', draft, raw, source: 'whistle', transcript});
      } catch (e: any) {
        showToast('Suara gagal diproses: ' + (e?.message ?? e));
      } finally {
        setBusy(null);
      }
    },
    [showToast],
  );

  const runSimulatedNotification = useCallback(
    async (payloadJson: string) => {
      try {
        const p = JSON.parse(payloadJson);
        const raw = await Loca.simulateNotificationFrom(p.pkg || 'simulasi', p.title || 'Simulasi', p.text || '');
        const res = JSON.parse(raw);
        const st = res.status;
        const score = Math.round((res.confidence ?? 0) * 100);
        const thr = Math.round((res.threshold ?? 0) * 100);
        if (st === 'processed') showToast(`Notifikasi dicatat (skor ${score}% ≥ ambang ${thr}%)`);
        else if (st === 'needs_approval') showToast(`Notifikasi perlu approval (skor ${score}% < ambang ${thr}%)`);
        else if (st === 'low_confidence') showToast(`Notifikasi ditolak: skor ${score}% < ambang ${thr}%`);
        else if (st === 'duplicate') showToast(res.duplicateOf ? `Duplikat transaksi #${res.duplicateOf} — notifikasi dilewati` : 'Notifikasi duplikat diabaikan');
        else if (st === 'ignored') showToast('Notifikasi diabaikan (bukan transaksi keuangan)');
        else if (st === 'skipped') showToast('Needle menilai teks ini bukan transaksi');
        else showToast('Notifikasi: ' + st);
      } catch (e: any) {
        showToast('Simulasi notifikasi gagal: ' + (e?.message ?? e));
      }
    },
    [showToast],
  );

  // Shared image handler (share sheet) + debug deep links + cold start pending intents.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('locaShareImage', (path: string) => {
      if (typeof path === 'string' && path) {
        // Drain the cold-start slot so a later remount (e.g. after unlocking) cannot replay it.
        Loca.getPendingShare().catch(() => {});
        processImage(path, 'mirage_share');
      }
    });
    const voiceSub = DeviceEventEmitter.addListener('locaDebugVoice', (path: string) => {
      if (typeof path === 'string' && path) {
        Loca.getPendingDebugVoice().catch(() => {});
        runVoiceFile(path);
      }
    });
    const notifySub = DeviceEventEmitter.addListener('locaDebugNotify', (payload: string) => {
      if (typeof payload === 'string' && payload) {
        Loca.getPendingDebugNotify().catch(() => {});
        runSimulatedNotification(payload);
      }
    });
    (async () => {
      try {
        const pending = await Loca.getPendingShare();
        if (pending) processImage(pending, 'mirage_share');
        const pendingPicker = await Loca.getPendingPickerImage();
        if (pendingPicker) {
          try {
            const pi = JSON.parse(pendingPicker);
            if (pi?.path) processImage(pi.path, pi.source || 'mirage_gallery');
          } catch {}
        }
        const pendingVoice = await Loca.getPendingDebugVoice();
        if (pendingVoice) runVoiceFile(pendingVoice);
        const pendingNotify = await Loca.getPendingDebugNotify();
        if (pendingNotify) runSimulatedNotification(pendingNotify);
      } catch {}
    })();
    const notifSub = DeviceEventEmitter.addListener('locaTransactionsChanged', (src: string) => {
      if (src === 'notification') showToast('Transaksi baru tercatat dari notifikasi (Needle)');
      else if (src === 'notification_pending') showToast('Transaksi perlu approval — cek tab Approval');
    });
    return () => {
      sub.remove();
      voiceSub.remove();
      notifySub.remove();
      notifSub.remove();
    };
  }, [processImage, runVoiceFile, runSimulatedNotification, showToast]);

  const onVoiceResult = useCallback(
    (r: {draft: Draft | null; raw: string; transcript: string}) => {
      setRoute({k: 'review', draft: r.draft, raw: r.raw, source: 'whistle', transcript: r.transcript});
    },
    [],
  );

  // ---------- overlay render ----------
  const renderRoute = () => {
    if (!route) return null;
    switch (route.k) {
      case 'onboarding':
        return (
          <View style={{flex: 1, backgroundColor: C.bg}}>
            <View style={{paddingHorizontal: 20, paddingTop: 28, paddingBottom: 4}}>
              <Typography type="h1" style={{color: C.text}}>Selamat datang di loca</Typography>
              <Typography type="body-sm" style={{color: C.muted, marginTop: 4}}>
                Pencatat keuangan 100% lokal. Unduh model AI sekali, lalu semuanya berjalan offline di HP ini.
              </Typography>
            </View>
            <Models onDone={() => setRoute(null)} />
          </View>
        );
      case 'add':
        return (
          <AddSheet
            onClose={() => setRoute(null)}
            onManual={() => setRoute({k: 'editor'})}
            onCamera={takePhoto}
            onGallery={pickGallery}
            onVoice={() => setRoute({k: 'voice'})}
          />
        );
      case 'voice':
        return <Voice onCancel={() => setRoute(null)} onResult={onVoiceResult} />;
      case 'review':
        return (
          <Review
            draft={route.draft}
            raw={route.raw}
            source={route.source}
            transcript={route.transcript}
            image={route.image}
            onCancel={() => setRoute(null)}
            onSaved={() => {
              setRoute(null);
              showToast('Transaksi tersimpan');
            }}
          />
        );
      case 'editor':
        return (
          <Editor
            tx={route.tx}
            approveOnSave={route.approveOnSave}
            onCancel={() => setRoute(null)}
            onSaved={() => {
              setRoute(null);
              showToast(route.approveOnSave ? 'Perubahan tersimpan & disetujui' : route.tx ? 'Perubahan tersimpan' : 'Transaksi tersimpan');
            }}
            onDeleted={() => {
              setRoute(null);
              showToast('Transaksi dihapus');
            }}
          />
        );
      case 'detail':
        return (
          <Detail
            txId={route.id}
            onBack={() => setRoute(null)}
            onEdit={tx => setRoute({k: 'editor', tx})}
            onDeleted={() => {
              setRoute(null);
              showToast('Transaksi dihapus');
            }}
          />
        );
      case 'models':
        return <Models onBack={() => setRoute(null)} />;
      case 'pin':
        return (
          <PinSetup
            requireCurrent={route.mode === 'change'}
            onDone={() => {
              setRoute(null);
              showToast('PIN diperbarui');
            }}
            onCancel={() => setRoute(null)}
          />
        );
      case 'categoryDetail':
        return (
          <CategoryDetail
            catId={route.catId}
            onBack={() => setRoute(null)}
            onEdit={id => {
              const cat = store.cats.find(c => c.id === id);
              if (cat) setRoute({k: 'category', cat, backTo: {k: 'categoryDetail', catId: id}});
            }}
            onOpenTx={tx => setRoute({k: 'detail', id: tx.id})}
          />
        );
      case 'category':
        return (
          <CategoryEdit
            cat={route.cat}
            onCancel={() => setRoute(route.backTo ?? null)}
            onDone={deleted => {
              setRoute(deleted ? null : route.backTo ?? null);
              showToast(deleted ? 'Kategori dihapus' : 'Kategori disimpan');
            }}
          />
        );
    }
  };

  return (
    <View style={{flex: 1, backgroundColor: C.bg}}>
      <View style={{flex: 1, paddingTop: insets.top}}>
        <Animated.View key={tab} entering={FadeIn.duration(220)} exiting={FadeOut.duration(120)} style={{flex: 1}}>
          {tab === 'home' && (
            <Dashboard
              onSeeAll={() => setTab('tx')}
              onOpenTx={tx => setRoute({k: 'detail', id: tx.id})}
            />
          )}
          {tab === 'tx' && <Transactions onOpenTx={tx => setRoute({k: 'detail', id: tx.id})} onNotice={showToast} />}
          {tab === 'approval' && (
            <Approvals
              onEdit={tx => setRoute({k: 'editor', tx, approveOnSave: true})}
              onNotice={showToast}
            />
          )}
          {tab === 'cat' && (
            <Categories
              onOpen={cat => setRoute({k: 'categoryDetail', catId: cat.id})}
              onNew={() => setRoute({k: 'category'})}
              onNotice={showToast}
            />
          )}
          {tab === 'set' && (
            <Settings
              onOpenModels={() => setRoute({k: 'models'})}
              onPinSetup={mode => setRoute({k: 'pin', mode})}
              onOpenApprovals={() => setTab('approval')}
            />
          )}
        </Animated.View>
      </View>

      {/* Bottom dock + FAB */}
      {route === null ? (
        <>
          <Animated.View entering={SlideInDown.duration(260)} exiting={SlideOutDown.duration(150)} style={{position: 'absolute', left: 16, right: 16, bottom: 16 + insets.bottom}}>
            <View style={{flexDirection: 'row', backgroundColor: C.surface, borderRadius: 28, borderWidth: 1, borderColor: C.border, paddingVertical: 8, paddingHorizontal: 6, justifyContent: 'space-between'}}>
              {TABS.map(t => {
                const active = tab === t.key;
                return (
                  <Pressable key={t.key} onPress={() => setTab(t.key)} style={{flex: 1, alignItems: 'center', paddingVertical: 6, gap: 2}}>
                    <View style={{position: 'relative'}}>
                      <t.Icon size={22} color={active ? C.accent : C.dim} strokeWidth={2} />
                      {t.key === 'approval' && store.pending.length > 0 ? (
                        <View style={{position: 'absolute', top: -5, right: -13, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: C.warning, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4}}>
                          <Typography type="body-xs" style={{color: '#09090B', fontWeight: '800', fontSize: 10, lineHeight: 13}}>{store.pending.length}</Typography>
                        </View>
                      ) : null}
                    </View>
                    <Typography type="body-xs" style={{color: active ? C.accent : C.dim, fontWeight: active ? '700' : '500'}}>{t.label}</Typography>
                    {active ? <View style={{width: 14, height: 3, borderRadius: 2, backgroundColor: C.accent, marginTop: 2}} /> : <View style={{height: 3, marginTop: 2}} />}
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
          <Fab onPress={() => setRoute({k: 'add'})} bottom={96 + insets.bottom} />
        </>
      ) : null}

      {/* Overlay route */}
      {route !== null ? (
        <Animated.View
          key={route.k}
          entering={route.k === 'add' ? SlideInDown.duration(260) : FadeIn.duration(200)}
          exiting={route.k === 'add' ? SlideOutDown.duration(160) : FadeOut.duration(120)}
          style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.bg, paddingTop: insets.top}}>
          {renderRoute()}
        </Animated.View>
      ) : null}

      {/* Busy overlay */}
      {busy ? (
        <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.72)', alignItems: 'center', justifyContent: 'center', gap: 14}}>
          <Animated.View entering={ZoomIn.duration(200)} exiting={ZoomOut.duration(120)} style={{backgroundColor: C.surface, borderRadius: 24, padding: 24, alignItems: 'center', gap: 12, borderWidth: 1, borderColor: C.border, marginHorizontal: 32}}>
            <Spinner />
            <Typography type="body-sm" style={{color: C.text, textAlign: 'center'}}>{busy}</Typography>
          </Animated.View>
        </Animated.View>
      ) : null}

      {/* Toast */}
      {toast ? (
        <Animated.View entering={SlideInDown.duration(260)} exiting={FadeOut.duration(200)} pointerEvents="none" style={{position: 'absolute', left: 20, right: 20, top: insets.top + 12}}>
          <View style={{backgroundColor: C.surface2, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: C.border}}>
            <Typography type="body-sm" style={{color: C.text, textAlign: 'center'}}>{toast}</Typography>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

function Fab({onPress, bottom}: {onPress: () => void; bottom: number}) {
  const scale = useSharedValue(1);
  const glow = useSharedValue(0);
  useEffect(() => {
    glow.value = withRepeat(withTiming(1, {duration: 1800, easing: Easing.inOut(Easing.ease)}), -1, true);
  }, []);
  const pressStyle = useAnimatedStyle(() => ({transform: [{scale: scale.value}]}));
  const glowStyle = useAnimatedStyle(() => ({opacity: 0.10 + glow.value * 0.05, transform: [{scale: 1 + glow.value * 0.03}]}));
  return (
    <Animated.View style={[{position: 'absolute', right: 22, bottom}, pressStyle]} layout={LinearTransition.duration(220)}>
      <Animated.View style={[{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 28, backgroundColor: C.accent}, glowStyle]} pointerEvents="none" />
      <Pressable
        onPressIn={() => {
          scale.value = withTiming(0.975, {duration: 110, easing: Easing.out(Easing.quad)});
        }}
        onPressOut={() => {
          scale.value = withTiming(1, {duration: 150, easing: Easing.out(Easing.quad)});
        }}
        onPress={onPress}
        style={{width: 58, height: 58, borderRadius: 29, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center'}}>
        <Plus size={28} color="#fff" strokeWidth={2.6} />
      </Pressable>
    </Animated.View>
  );
}

function AddSheet({
  onClose,
  onManual,
  onCamera,
  onGallery,
  onVoice,
}: {
  onClose: () => void;
  onManual: () => void;
  onCamera: () => void;
  onGallery: () => void;
  onVoice: () => void;
}) {
  const items = [
    {Icon: PenLine, title: 'Manual', sub: 'Isi nominal, merchant, kategori', onPress: onManual, tint: C.accent},
    {Icon: Camera, title: 'Kamera', sub: 'Foto struk → Mirage membaca', onPress: onCamera, tint: C.success},
    {Icon: ImageIcon, title: 'Galeri', sub: 'Pilih screenshot / foto struk', onPress: onGallery, tint: C.purple},
    {Icon: Mic, title: 'Suara', sub: 'Rekam ucapan → Whistle ID + Needle', onPress: onVoice, tint: C.warning},
  ];
  return (
    <View style={{flex: 1, backgroundColor: C.bg, paddingHorizontal: 20, paddingTop: 12}}>
      <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
        <View>
          <Typography type="h2" style={{color: C.text}}>Tambah transaksi</Typography>
          <Typography type="body-sm" style={{color: C.muted}}>Pilih cara input — semua diproses lokal</Typography>
        </View>
        <Button size="sm" variant="ghost" onPress={onClose}>
          <Button.Label>Tutup</Button.Label>
        </Button>
      </View>

      <View style={{gap: 12, marginTop: 20}}>
        {items.map((it, i) => (
          <Animated.View key={it.title} entering={FadeIn.delay(60 + i * 60).duration(300)} layout={LinearTransition.duration(220)}>
            <Pressable
              onPress={it.onPress}
              style={({pressed}) => ({
                backgroundColor: pressed ? C.surface2 : C.surface,
                borderRadius: 22, padding: 16, borderWidth: 1, borderColor: C.border,
                flexDirection: 'row', alignItems: 'center', gap: 14,
              })}>
              <View style={{width: 52, height: 52, borderRadius: 18, backgroundColor: it.tint + '22', alignItems: 'center', justifyContent: 'center'}}>
                <it.Icon size={24} color={it.tint} strokeWidth={2.1} />
              </View>
              <View style={{flex: 1}}>
                <Typography type="body" style={{color: C.text, fontWeight: '700'}}>{it.title}</Typography>
                <Typography type="body-xs" style={{color: C.muted}}>{it.sub}</Typography>
              </View>
              <ChevronRight size={18} color={C.dim} />
            </Pressable>
          </Animated.View>
        ))}
      </View>

      <Typography type="body-xs" style={{color: C.dim, marginTop: 18, lineHeight: 18}}>
        Tips: kamu juga bisa membagikan (share) foto atau screenshot dari aplikasi lain ke loca — Mirage akan membacanya otomatis.
      </Typography>
    </View>
  );
}
