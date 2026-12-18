import './global.css';
import React, {useEffect, useState} from 'react';
import {AppState, View} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {HeroUINativeProvider, Spinner, Typography} from 'heroui-native';
import {StoreProvider, useStore} from './src/store';
import {C} from './src/theme';
import Shell from './src/Shell';
import LockScreen from './src/screens/LockScreen';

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
    if (!loading && !initialised) {
      setLocked(pinSet);
      setInitialised(true);
    }
  }, [loading, initialised, pinSet]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', s => {
      if (s === 'background' && pinSet) setLocked(true);
    });
    return () => sub.remove();
  }, [pinSet]);

  if (loading) {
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
