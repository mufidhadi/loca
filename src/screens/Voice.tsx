import React, {useCallback, useEffect, useRef, useState} from 'react';
import {View} from 'react-native';
import Animated, {FadeInDown} from 'react-native-reanimated';
import {Button, Spinner, Typography} from 'heroui-native';
import {Mic, Square} from 'lucide-react-native';
import {C} from '../theme';
import {ensureMicPermission, Loca} from '../native';
import {Draft} from '../types';
import {Pulse} from '../ui';

export default function Voice({
  onCancel,
  onResult,
}: {
  onCancel: () => void;
  onResult: (r: {draft: Draft | null; raw: string; transcript: string}) => void;
}) {
  const [phase, setPhase] = useState<'init' | 'recording' | 'processing' | 'error'>('init');
  const [seconds, setSeconds] = useState(0);
  const [message, setMessage] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const granted = await ensureMicPermission();
      if (!granted) {
        setPhase('error');
        setMessage('Izin mikrofon ditolak. Aktifkan izin mikrofon untuk memakai input suara.');
        return;
      }
      try {
        await Loca.startVoiceCapture();
        setPhase('recording');
      } catch (e: any) {
        setPhase('error');
        setMessage(e?.message ?? 'Gagal memulai rekaman');
      }
    })();
  }, []);

  useEffect(() => {
    if (phase !== 'recording') return;
    const t = setInterval(() => setSeconds(s => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const finish = useCallback(async () => {
    if (phase !== 'recording') return;
    setPhase('processing');
    setMessage('Whistle ID mentranskripsi suara…');
    try {
      const resStr = await Loca.stopVoiceCapture();
      const res = JSON.parse(resStr);
      if (!res.ok) {
        if (res.error === 'model_whistle_missing') {
          setPhase('error');
          setMessage('Model Whistle ID belum diunduh. Unduh lewat menu Model AI.');
        } else {
          setPhase('error');
          setMessage('Whistle gagal: ' + (res.error || 'unknown'));
        }
        return;
      }
      const whistleRaw = res.raw as string;
      const transcript = await Loca.normalizeWhistle(whistleRaw);
      if (!transcript) {
        setPhase('error');
        setMessage('Suara tidak tertangkap. Coba lagi lebih dekat ke mikrofon.');
        return;
      }
      setMessage('Needle membaca transkrip…');
      const needleOuter = await Loca.needleExtract(transcript);
      const needleRes = JSON.parse(needleOuter);
      if (needleRes.ok) {
        const raw = needleRes.raw as string;
        const draftStr = await Loca.normalizeNeedle(raw, transcript);
        const draft = draftStr && draftStr !== 'null' ? (JSON.parse(draftStr) as Draft) : null;
        onResult({draft, raw: raw || whistleRaw, transcript});
      } else {
        if (needleRes.error === 'model_needle_missing') {
          setPhase('error');
          setMessage('Model Needle belum diunduh. Unduh lewat menu Model AI.');
          return;
        }
        onResult({draft: null, raw: whistleRaw, transcript});
      }
    } catch (e: any) {
      setPhase('error');
      setMessage(e?.message ?? 'Gagal memproses suara');
    }
  }, [onResult, phase]);

  const mm = String(Math.floor(seconds / 60)).padStart(1, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  return (
    <View style={{flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 40, paddingBottom: 40}}>
      <View style={{width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
        <Button size="sm" variant="ghost" onPress={onCancel}>
          <Button.Label>Batal</Button.Label>
        </Button>
        <Typography type="body-sm" style={{color: C.muted}}>Whistle ID · lokal</Typography>
      </View>

      <Animated.View entering={FadeInDown.duration(400)} style={{alignItems: 'center', gap: 18}}>
        <Pulse active={phase === 'recording'} color={C.accent} size={132} icon={<Mic size={36} color="#fff" strokeWidth={2.2} />} />
        <Typography type="h4" style={{color: C.text}}>
          {phase === 'recording' ? 'Mendengarkan…' : phase === 'processing' ? 'Memproses…' : phase === 'error' ? 'Ups' : 'Menyiapkan mikrofon…'}
        </Typography>
        <Typography type="h2" style={{color: C.accent, fontVariant: ['tabular-nums']}}>{mm}:{ss}</Typography>
        <Typography type="body-sm" style={{color: C.muted, textAlign: 'center', lineHeight: 20}}>
          {phase === 'recording'
            ? 'Ucapkan transaksi, misalnya: “Beli kopi dua puluh lima ribu rupe di Kopi Kenangan”.'
            : message || 'Suara diproses di perangkat ini.'}
        </Typography>
        {phase === 'processing' ? <Spinner /> : null}
      </Animated.View>

      <View style={{width: '100%', gap: 12}}>
        {phase === 'recording' ? (
          <Button size="lg" onPress={finish}>
            <Square size={14} color="#fff" fill="#fff" />
            <Button.Label>Selesai & baca transaksi</Button.Label>
          </Button>
        ) : phase === 'error' ? (
          <Button size="lg" variant="outline" onPress={onCancel}>
            <Button.Label>Tutup</Button.Label>
          </Button>
        ) : null}
      </View>
    </View>
  );
}
