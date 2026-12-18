import React, {useCallback, useEffect, useState} from 'react';
import {View, ScrollView, Alert} from 'react-native';
import Animated, {FadeInDown} from 'react-native-reanimated';
import {Button, Switch, Typography} from 'heroui-native';
import {C} from '../theme';
import {useStore} from '../store';
import {Loca} from '../native';
import {formatBytes} from '../format';
import {Pill, SectionHeader} from '../ui';

export default function Settings({
  onOpenModels,
  onPinSetup,
}: {
  onOpenModels: () => void;
  onPinSetup: (mode: 'set' | 'change') => void;
}) {
  const {pinSet, bioEnabled, bioAvailable, saveBio, removePin, models, refresh} = useStore();
  const [notifGranted, setNotifGranted] = useState<boolean | null>(null);
  const [notifLogs, setNotifLogs] = useState<any[]>([]);
  const [testResult, setTestResult] = useState('');
  const [testing, setTesting] = useState(false);

  const loadNotif = useCallback(async () => {
    try {
      const granted = await Loca.notificationAccessGranted();
      setNotifGranted(granted);
      const logs = JSON.parse(await Loca.getPendingNotifications());
      setNotifLogs(logs);
    } catch {}
  }, []);

  useEffect(() => {
    loadNotif();
  }, [loadNotif]);

  const openNotifSettings = async () => {
    await Loca.openNotificationSettings();
  };

  const runNotifTest = async () => {
    setTesting(true);
    setTestResult('');
    try {
      const raw = await Loca.simulateNotification(
        'BCA Mobile',
        'Pembayaran Rp 25.000 ke Kopi Kenangan berhasil. Terima kasih.',
      );
      const res = JSON.parse(raw);
      const status = res.status ?? 'unknown';
      if (status === 'processed') setTestResult('Berhasil: transaksi dicatat dari notifikasi (Needle).');
      else if (status === 'skipped') setTestResult('Needle menilai teks ini bukan transaksi keuangan.');
      else if (status === 'no_model') setTestResult('Model Needle belum diunduh.');
      else if (status === 'duplicate') setTestResult('Notifikasi yang sama baru saja diproses.');
      else setTestResult(`Status: ${status}${res.error ? ' · ' + res.error : ''}`);
      await refresh();
      await loadNotif();
    } catch (e: any) {
      setTestResult('Gagal: ' + (e?.message ?? e));
    } finally {
      setTesting(false);
    }
  };

  const confirmRemovePin = () => {
    Alert.alert('Hapus PIN?', 'Aplikasi tidak akan terkunci lagi dengan PIN maupun biometrik.', [
      {text: 'Batal', style: 'cancel'},
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          await removePin();
        },
      },
    ]);
  };

  const downloaded = models.filter(m => m.downloaded).length;
  const totalBytes = models.reduce((a, m) => a + (m.downloaded ? m.fileSize : 0), 0);

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{paddingHorizontal: 20, paddingTop: 12, paddingBottom: 140}} showsVerticalScrollIndicator={false}>
      <Animated.View entering={FadeInDown.duration(350)}>
        <Typography type="h2" style={{color: C.text}}>Pengaturan</Typography>
        <Typography type="body-sm" style={{color: C.muted}}>Keamanan, notifikasi, dan model lokal</Typography>
      </Animated.View>

      {/* Keamanan */}
      <SectionHeader title="Keamanan" />
      <View style={{backgroundColor: C.surface, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: C.border, gap: 14}}>
        <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
          <View style={{gap: 2}}>
            <Typography type="body" style={{color: C.text, fontWeight: '600'}}>PIN aplikasi</Typography>
            <Typography type="body-xs" style={{color: C.muted}}>{pinSet ? 'PIN aktif — diminta saat membuka loca' : 'Belum diatur'}</Typography>
          </View>
          {pinSet ? <Pill label="Aktif" color={C.success} bg={C.successSoft} /> : <Pill label="Nonaktif" color={C.muted} />}
        </View>
        <View style={{flexDirection: 'row', gap: 10, flexWrap: 'wrap'}}>
          {pinSet ? (
            <>
              <Button size="sm" variant="outline" onPress={() => onPinSetup('change')}>
                <Button.Label>Ganti PIN</Button.Label>
              </Button>
              <Button size="sm" variant="danger-soft" onPress={confirmRemovePin}>
                <Button.Label>Hapus PIN</Button.Label>
              </Button>
            </>
          ) : (
            <Button size="sm" onPress={() => onPinSetup('set')}>
              <Button.Label>Atur PIN</Button.Label>
            </Button>
          )}
        </View>

        <View style={{height: 1, backgroundColor: C.border, opacity: 0.6}} />

        <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12}}>
          <View style={{flex: 1, gap: 2}}>
            <Typography type="body" style={{color: C.text, fontWeight: '600'}}>Akses biometrik</Typography>
            <Typography type="body-xs" style={{color: C.muted}}>
              {!pinSet
                ? 'Atur PIN terlebih dahulu untuk mengaktifkan biometrik'
                : bioAvailable
                  ? 'Gunakan sidik jari / wajah untuk membuka aplikasi'
                  : 'Perangkat ini tidak mendukung biometrik yang tersedia'}
            </Typography>
          </View>
          <Switch
            isSelected={bioEnabled}
            isDisabled={!pinSet || !bioAvailable}
            onSelectedChange={v => saveBio(v)}
          />
        </View>
      </View>

      {/* Notifikasi */}
      <SectionHeader title="Notifikasi keuangan" />
      <View style={{backgroundColor: C.surface, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: C.border, gap: 12}}>
        <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
          <View style={{flex: 1, gap: 2}}>
            <Typography type="body" style={{color: C.text, fontWeight: '600'}}>Akses baca notifikasi</Typography>
            <Typography type="body-xs" style={{color: C.muted}}>
              Needle membaca notifikasi di latar belakang dan mencatat transaksi otomatis ke database lokal.
            </Typography>
          </View>
          {notifGranted === null ? null : notifGranted ? (
            <Pill label="Diizinkan" color={C.success} bg={C.successSoft} />
          ) : (
            <Pill label="Belum" color={C.warning} bg={C.warningSoft} />
          )}
        </View>
        <View style={{flexDirection: 'row', gap: 10, flexWrap: 'wrap'}}>
          <Button size="sm" variant="outline" onPress={openNotifSettings}>
            <Button.Label>Buka izin notifikasi</Button.Label>
          </Button>
          <Button size="sm" variant="secondary" onPress={runNotifTest} isDisabled={testing}>
            <Button.Label>{testing ? 'Memproses…' : 'Tes notifikasi'}</Button.Label>
          </Button>
        </View>
        {testResult ? (
          <View style={{backgroundColor: C.surface2, borderRadius: 14, padding: 10}}>
            <Typography type="body-xs" style={{color: C.text}}>{testResult}</Typography>
          </View>
        ) : null}
        {notifLogs.length > 0 ? (
          <View style={{gap: 8}}>
            <Typography type="body-xs" style={{color: C.muted, fontWeight: '700'}}>RIWAYAT NOTIFIKASI</Typography>
            {notifLogs.slice(0, 4).map((l: any) => (
              <View key={l.id} style={{flexDirection: 'row', justifyContent: 'space-between', gap: 10}}>
                <Typography type="body-xs" style={{color: C.text, flex: 1}} numberOfLines={1}>
                  {l.title || l.packageName}: {l.content}
                </Typography>
                <Typography type="body-xs" style={{color: l.status === 'processed' ? C.success : C.muted}}>{l.status}</Typography>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {/* Model */}
      <SectionHeader title="Model AI" />
      <View style={{backgroundColor: C.surface, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: C.border, gap: 12}}>
        <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
          <View style={{flex: 1, gap: 2}}>
            <Typography type="body" style={{color: C.text, fontWeight: '600'}}>{downloaded}/{models.length} model terpasang</Typography>
            <Typography type="body-xs" style={{color: C.muted}}>Terpakai {formatBytes(totalBytes)} · Needle · Mirage · Whistle ID</Typography>
          </View>
        </View>
        <Button size="sm" onPress={onOpenModels}>
          <Button.Label>Kelola model</Button.Label>
        </Button>
      </View>

      <SectionHeader title="Tentang" />
      <View style={{backgroundColor: C.surface, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: C.border, gap: 6}}>
        <Typography type="body" style={{color: C.text, fontWeight: '700'}}>loca</Typography>
        <Typography type="body-xs" style={{color: C.muted, lineHeight: 18}}>
          Pencatat keuangan pribadi yang berjalan 100% di perangkat. Semua inferensi (Needle, Mirage, Whistle ID) berjalan lokal lewat Cactus — tidak ada data yang dikirim ke server.
        </Typography>
      </View>
    </ScrollView>
  );
}
