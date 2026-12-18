import React, {useCallback, useState} from 'react';
import {View, Pressable, Vibration} from 'react-native';
import Animated, {useSharedValue, useAnimatedStyle, withTiming, Easing, FadeInDown, FadeIn} from 'react-native-reanimated';
import {Button, Typography} from 'heroui-native';
import {Delete} from 'lucide-react-native';
import {C} from '../theme';
import {useStore} from '../store';

const PIN_LEN = 6;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

type Step = 'current' | 'new' | 'confirm';

export default function PinSetup({
  requireCurrent,
  onDone,
  onCancel,
}: {
  requireCurrent: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const store = useStore();
  const [step, setStep] = useState<Step>(requireCurrent ? 'current' : 'new');
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState('');
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({transform: [{translateX: shake.value}]}));

  const fail = (message: string) => {
    Vibration.vibrate(70);
    setError(message);
    setPin('');
    shake.value = 0;
  };

  const submit = useCallback(
    async (value: string) => {
      if (step === 'current') {
        const ok = await store.verifyPin(value);
        if (!ok) return fail('PIN saat ini salah');
        setPin('');
        setError('');
        setStep('new');
        return;
      }
      if (step === 'new') {
        setFirstPin(value);
        setPin('');
        setError('');
        setStep('confirm');
        return;
      }
      if (value !== firstPin) {
        setFirstPin('');
        setStep('new');
        return fail('PIN tidak sama, ulangi');
      }
      await store.savePin(value);
      onDone();
    },
    [firstPin, step, store, onDone],
  );

  const press = useCallback(
    (key: string) => {
      if (key === 'del') {
        setPin(p => p.slice(0, -1));
        return;
      }
      if (!key) return;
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
    [submit],
  );

  const title =
    step === 'current' ? 'Masukkan PIN saat ini' : step === 'new' ? 'Buat PIN baru' : 'Ulangi PIN baru';
  const subtitle =
    step === 'current' ? 'Verifikasi dulu sebelum mengganti PIN' : 'Gunakan 6 angka yang mudah kamu ingat';

  return (
    <View style={{flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 40, paddingBottom: 28}}>
      <View style={{width: '100%', flexDirection: 'row', alignItems: 'center'}}>
        <Button size="sm" variant="ghost" onPress={onCancel}>
          <Button.Label>Batal</Button.Label>
        </Button>
      </View>

      <Animated.View key={step} entering={FadeInDown.duration(300)} style={{alignItems: 'center', gap: 10}}>
        <Typography type="h2" style={{color: C.text, textAlign: 'center'}}>{title}</Typography>
        <Typography type="body-sm" style={{color: C.muted, textAlign: 'center'}}>{subtitle}</Typography>
        <Animated.View style={[shakeStyle, {flexDirection: 'row', gap: 12, marginTop: 14}]}>
          {Array.from({length: PIN_LEN}).map((_, i) => {
            const filled = i < pin.length;
            return (
              <View
                key={i}
                style={{
                  width: 14, height: 14, borderRadius: 7,
                  backgroundColor: filled ? C.accent : 'transparent',
                  borderWidth: 2, borderColor: filled ? C.accent : C.border,
                }}
              />
            );
          })}
        </Animated.View>
        {error ? (
          <Animated.Text entering={FadeIn} style={{color: C.danger, fontSize: 13, fontWeight: '600', marginTop: 4}}>
            {error}
          </Animated.Text>
        ) : null}
      </Animated.View>

      <View style={{width: '100%', maxWidth: 320, gap: 12}}>
        {[0, 1, 2, 3].map(row => (
          <View key={row} style={{flexDirection: 'row', justifyContent: 'space-between'}}>
            {KEYS.slice(row * 3, row * 3 + 3).map((key, idx) =>
              key === '' ? (
                <View key={idx} style={{width: 76, height: 64}} />
              ) : (
                <PinKey
                  key={idx}
                  label={key}
                  node={key === 'del' ? <Delete size={22} color={C.muted} /> : undefined}
                  muted={key === 'del'}
                  onPress={() => press(key)}
                />
              ),
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

function PinKey({label, onPress, muted, node}: {label?: string; onPress: () => void; muted?: boolean; node?: React.ReactNode}) {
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
          width: 76, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
          backgroundColor: muted ? 'transparent' : C.surface, borderWidth: muted ? 0 : 1, borderColor: C.border,
        }}>
        {node ?? <Typography type="h3" style={{color: muted ? C.muted : C.text}}>{label}</Typography>}
      </Pressable>
    </Animated.View>
  );
}
