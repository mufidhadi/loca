import React, {useState} from 'react';
import {View, ScrollView} from 'react-native';
import Animated, {FadeInDown, LinearTransition} from 'react-native-reanimated';
import {Button, Typography} from 'heroui-native';
import {AudioLines, Brain, Check, ChevronLeft, Eye} from 'lucide-react-native';
import {C} from '../theme';
import {useStore} from '../store';
import {formatBytes} from '../format';
import {Bar} from '../ui';

const MODEL_ICONS: Record<string, React.ComponentType<{size?: number; color?: string; strokeWidth?: number}>> = {
  needle: Brain,
  mirage: Eye,
  whistle: AudioLines,
};

export default function Models({onBack, onDone}: {onBack?: () => void; onDone?: () => void}) {
  const {models, progress, downloadModel, deleteModel} = useStore();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const startDownload = async (id: string) => {
    setError('');
    setBusy(id);
    try {
      await downloadModel(id);
    } catch (e: any) {
      setError(`Gagal mengunduh ${id}: ${e?.message ?? e}`);
    } finally {
      setBusy(null);
    }
  };

  const allReady = models.length > 0 && models.every(m => m.downloaded);

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{paddingHorizontal: 20, paddingTop: 12, paddingBottom: 60}} showsVerticalScrollIndicator={false}>
      <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 6}}>
        {onBack ? (
          <Button size="sm" variant="ghost" onPress={onBack}>
            <ChevronLeft size={16} color={C.text} />
            <Button.Label>Kembali</Button.Label>
          </Button>
        ) : null}
      </View>
      <Typography type="h2" style={{color: C.text}}>Model AI di perangkat</Typography>
      <Typography type="body-sm" style={{color: C.muted, marginTop: 4, lineHeight: 20}}>
        Semua model berjalan 100% lokal di HP ini — tidak ada data yang dikirim ke server. Unduh model sekali saat ada internet.
      </Typography>

      <View style={{gap: 12, marginTop: 18}}>
        {models.map((m, i) => {
          const p = progress[m.id];
          const downloading = typeof p === 'number' && !m.downloaded;
          return (
            <Animated.View key={m.id} entering={FadeInDown.delay(i * 70).duration(380)} layout={LinearTransition.springify().damping(28).stiffness(240)}>
              <View style={{backgroundColor: C.surface, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: C.border, gap: 10}}>
                <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                  <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                    <View style={{width: 42, height: 42, borderRadius: 14, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center'}}>
                      {(() => {
                        const Icon = MODEL_ICONS[m.id] ?? Brain;
                        return <Icon size={22} color={C.accent} strokeWidth={2.1} />;
                      })()}
                    </View>
                    <View>
                      <Typography type="body" style={{color: C.text, fontWeight: '700'}}>{m.name}</Typography>
                      <Typography type="body-xs" style={{color: C.muted}}>{formatBytes(m.sizeBytes)}</Typography>
                    </View>
                  </View>
                  {m.downloaded ? (
                    <View style={{backgroundColor: C.successSoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 4}}>
                      <Check size={12} color={C.success} strokeWidth={3} />
                      <Typography type="body-xs" style={{color: C.success, fontWeight: '700'}}>Siap</Typography>
                    </View>
                  ) : (
                    <View style={{backgroundColor: 'rgba(255,255,255,0.06)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999}}>
                      <Typography type="body-xs" style={{color: C.muted}}>Belum ada</Typography>
                    </View>
                  )}
                </View>
                <Typography type="body-sm" style={{color: C.muted}}>{m.description}</Typography>

                {downloading && (
                  <View style={{gap: 6}}>
                    <Bar value={Math.max(0.02, p)} color={C.accent} height={6} />
                    <Typography type="body-xs" style={{color: C.muted}}>
                      Mengunduh… {Math.round(p * 100)}% dari {formatBytes(m.sizeBytes)}
                    </Typography>
                  </View>
                )}

                <View style={{flexDirection: 'row', gap: 10}}>
                  {m.downloaded ? (
                    <Button size="sm" variant="outline" onPress={() => deleteModel(m.id)}>
                      <Button.Label>Hapus model</Button.Label>
                    </Button>
                  ) : (
                    <Button size="sm" onPress={() => startDownload(m.id)} isDisabled={busy === m.id}>
                      <Button.Label>{busy === m.id ? 'Mengunduh…' : 'Unduh model'}</Button.Label>
                    </Button>
                  )}
                </View>
              </View>
            </Animated.View>
          );
        })}
      </View>

      {error ? (
        <View style={{backgroundColor: C.dangerSoft, borderRadius: 16, padding: 12, marginTop: 14}}>
          <Typography type="body-sm" style={{color: C.danger}}>{error}</Typography>
        </View>
      ) : null}

      {onDone ? (
        <View style={{marginTop: 22}}>
          <Button onPress={onDone}>
            <Button.Label>{allReady ? 'Mulai pakai loca' : 'Lewati dulu'}</Button.Label>
          </Button>
        </View>
      ) : null}
    </ScrollView>
  );
}
