import React, {useCallback, useEffect, useRef, useState} from 'react';
import {View, Pressable, Vibration} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSequence,
  withTiming,
  Easing,
  FadeIn,
  FadeInDown,
} from 'react-native-reanimated';
import {Typography} from 'heroui-native';
import {Delete, FingerprintPattern, Wallet} from 'lucide-react-native';
import {C} from '../theme';
import {Loca} from '../native';
import {useStore} from '../store';

const PIN_LEN = 6;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'];

export default function LockScreen({onUnlocked}: {onUnlocked: () => void}) {
  const store = useStore();
  const bioOn = store.bioEnabled;
  const bioOk = store.bioAvailable;
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const shake = useSharedValue(0);
  const bioTried = useRef(false);

  const shakeStyle = useAnimatedStyle(() => ({transform: [{translateX: shake.value}]}));

  const tryBiometric = useCallback(async () => {
    if (!bioOn || !bioOk) return;
    try {
      const ok = await Loca.authenticateBiometric();
      if (ok) onUnlocked();
    } catch {}
  }, [bioOn, bioOk, onUnlocked]);

  useEffect(() => {
    if (bioOn && bioOk && !bioTried.current) {
      bioTried.current = true;
      const t = setTimeout(() => tryBiometric(), 350);
      return () => clearTimeout(t);
    }
  }, [bioOn, bioOk, tryBiometric]);

  const submit = useCallback(
    async (candidate: string) => {
      setChecking(true);
      const ok = await store.verifyPin(candidate);
      setChecking(false);
      if (ok) {
        onUnlocked();
      } else {
        Vibration.vibrate(80);
        setError('PIN salah, coba lagi');
        setPin('');
        shake.value = withSequence(
          withTiming(-10, {duration: 50}),
          withTiming(10, {duration: 60}),
          withTiming(-8, {duration: 60}),
          withTiming(8, {duration: 60}),
          withTiming(0, {duration: 50}),
        );
      }
    },
    [onUnlocked, shake, store],
  );

  const press = useCallback(
    (key: string) => {
      if (checking) return;
      if (key === 'bio') {
        tryBiometric();
        return;
      }
      if (key === 'del') {
        setPin(p => p.slice(0, -1));
        setError('');
        return;
      }
      setError('');
      setPin(p => {
        if (p.length >= PIN_LEN) return p;
        const next = p + key;
        if (next.length === PIN_LEN) {
          setTimeout(() => submit(next), 60);
        }
        return next;
      });
    },
    [checking, submit, tryBiometric],
  );

  return (
    <View className="flex-1 bg-background items-center justify-between px-6 pt-24 pb-10">
      <Animated.View entering={FadeInDown.duration(450)} style={{alignItems: 'center', gap: 8}}>
        <View style={{width: 64, height: 64, borderRadius: 20, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center'}}>
          <Wallet size={30} color="#fff" strokeWidth={2.2} />
        </View>
        <Typography type="h2" style={{color: C.text, marginTop: 8}}>Selamat datang kembali</Typography>
        <Typography type="body-sm" style={{color: C.muted}}>Masukkan PIN untuk membuka loca</Typography>
      </Animated.View>

      <Animated.View style={[shakeStyle, {alignItems: 'center', gap: 14}]}>
        <View style={{flexDirection: 'row', gap: 12}}>
          {Array.from({length: PIN_LEN}).map((_, i) => {
            const filled = i < pin.length;
            return (
              <Animated.View
                key={i}
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  backgroundColor: filled ? C.accent : 'transparent',
                  borderWidth: 2,
                  borderColor: filled ? C.accent : C.border,
                  transform: [{scale: filled ? 1.025 : 1}],
                }}
              />
            );
          })}
        </View>
        <View style={{height: 22}}>
          {error ? (
            <Animated.Text entering={FadeIn.duration(150)} style={{color: C.danger, fontSize: 13, fontWeight: '600'}}>
              {error}
            </Animated.Text>
          ) : checking ? (
            <Typography type="body-xs" style={{color: C.muted}}>Memeriksa…</Typography>
          ) : null}
        </View>
      </Animated.View>

      <View style={{width: '100%', maxWidth: 320, gap: 12}}>
        {[0, 1, 2, 3].map(row => (
          <View key={row} style={{flexDirection: 'row', justifyContent: 'space-between'}}>
            {KEYS.slice(row * 3, row * 3 + 3).map(key => {
              if (key === 'bio') {
                return bioOn && bioOk ? (
                  <KeyButton key={key} node={<FingerprintPattern size={25} color={C.muted} />} onPress={() => press('bio')} muted />
                ) : (
                  <View key={key} style={{width: 76, height: 64}} />
                );
              }
              if (key === 'del') {
                return <KeyButton key={key} node={<Delete size={22} color={C.muted} />} onPress={() => press('del')} muted />;
              }
              return <KeyButton key={key} label={key} onPress={() => press(key)} />;
            })}
          </View>
        ))}
        {bioOn && bioOk ? (
          <Typography type="body-xs" style={{color: C.muted, textAlign: 'center', marginTop: 2}}>
            Ketuk ikon sidik jari untuk membuka dengan biometrik
          </Typography>
        ) : null}
      </View>
    </View>
  );
}

function KeyButton({label, onPress, muted, node}: {label?: string; onPress: () => void; muted?: boolean; node?: React.ReactNode}) {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({transform: [{scale: scale.value}]}));
  return (
    <Animated.View style={style}>
      <Pressable
        onPressIn={() => {
          scale.value = withTiming(0.975, {duration: 110, easing: Easing.out(Easing.quad)});
        }}
        onPressOut={() => {
          scale.value = withTiming(1, {duration: 150, easing: Easing.out(Easing.quad)});
        }}
        onPress={onPress}
        style={{
          width: 76,
          height: 64,
          borderRadius: 22,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: muted ? 'transparent' : C.surface,
          borderWidth: muted ? 0 : 1,
          borderColor: C.border,
        }}>
        {node ?? <Typography type="h3" style={{color: muted ? C.muted : C.text}}>{label}</Typography>}
      </Pressable>
    </Animated.View>
  );
}
