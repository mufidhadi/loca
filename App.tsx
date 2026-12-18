import './global.css';
import {Uniwind} from 'uniwind';
import React, {useEffect, useState} from 'react';
import {AppState, View} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {HeroUINativeProvider, Spinner, Typography} from 'heroui-native';
import {StoreProvider, useStore} from './src/store';
import {C} from './src/theme';
import Shell from './src/Shell';
import LockScreen from './src/screens/LockScreen';
import {consumeSuppressedBackgroundLock} from './src/lockGuard';
import {Loca} from './src/native';

// Loca's palette is dark-only; keep Uniwind/Hero UI tokens in sync regardless of system theme.
Uniwind.setTheme('dark');

export default function App() {
  return (
    <GestureHandlerRootView style={{flex: 1}}>
      <SafeAreaProvider>
        <HeroUINativeProvider>
          <StoreProvider>
            <Gate />
          </StoreProvider>
        </HeroUINativeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Gate() {
  const {loading, pinSet} = useStore();
  const [locked, setLocked] = useState(false);
  const [initialised, setInitialised] = useState(false);

  useEffect(() => {
    if (loading || initialised) return;
    let cancelled = false;
    (async () => {
      // If Android killed the app while our camera/gallery picker was open, the picker result
      // arrived on the recreated activity: skip the lock once so Review opens directly.
      let skipLock = false;
      try {
        skipLock = await Loca.consumePickerUnlock();
      } catch {}
      if (cancelled) return;
      setLocked(skipLock ? false : pinSet);
      setInitialised(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [loading, initialised, pinSet]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', s => {
      if (s === 'background' && pinSet) {
        // Camera / gallery pickers briefly background the app on purpose; don't lock for those.
        if (consumeSuppressedBackgroundLock()) return;
        setLocked(true);
      }
    });
    return () => sub.remove();
  }, [pinSet]);

  if (loading || !initialised) {
    return (
      <View style={{flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 12}}>
        <Typography type="h1" style={{color: C.text}}>loca</Typography>
        <Spinner />
      </View>
    );
  }
  if (locked) return <LockScreen onUnlocked={() => setLocked(false)} />;
  return <Shell />;
}
