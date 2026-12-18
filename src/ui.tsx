import React, {useEffect} from 'react';
import {Pressable, View, ViewStyle, StyleProp, TextStyle} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedProps,
  withTiming,
  withRepeat,
  withSequence,
  Easing,
  cancelAnimation,
} from 'react-native-reanimated';
import Svg, {Circle} from 'react-native-svg';
import {Mic} from 'lucide-react-native';
import {Typography, Button} from 'heroui-native';
import {C} from './theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Pressable with subtle timing scale feedback (no spring / bounce). */
export function Press({
  children,
  onPress,
  disabled,
  style,
  scaleTo = 0.9875,
  className,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  className?: string;
}) {
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({transform: [{scale: scale.value}]}));
  return (
    <Animated.View style={[anim, style]}>
      <Pressable
        className={className}
        disabled={disabled}
        onPressIn={() => {
          scale.value = withTiming(scaleTo, {duration: 110, easing: Easing.out(Easing.quad)});
        }}
        onPressOut={() => {
          scale.value = withTiming(1, {duration: 150, easing: Easing.out(Easing.quad)});
        }}
        onPress={onPress}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

/** Animated health-score ring. */
export function HealthRing({
  score,
  size = 148,
  stroke = 12,
  color = C.accent,
  track = 'rgba(255,255,255,0.08)',
  children,
}: {
  score: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(Math.max(0, Math.min(1, score / 100)), {
      duration: 900,
      easing: Easing.out(Easing.cubic),
    });
  }, [score]);
  const props = useAnimatedProps(() => ({
    strokeDashoffset: circ * (1 - progress.value),
  }));
  return (
    <View style={{width: size, height: size, alignItems: 'center', justifyContent: 'center'}}>
      <Svg width={size} height={size} style={{position: 'absolute', transform: [{rotate: '-90deg'}]}}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${circ} ${circ}`}
          fill="none"
          animatedProps={props}
        />
      </Svg>
      {children}
    </View>
  );
}

/** Thin animated progress bar. */
export function Bar({value, color = C.accent, height = 6, track = 'rgba(255,255,255,0.08)'}: {value: number; color?: string; height?: number; track?: string}) {
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withTiming(Math.max(0, Math.min(1, value)), {duration: 600, easing: Easing.out(Easing.cubic)});
  }, [value]);
  const style = useAnimatedStyle(() => ({width: `${w.value * 100}%`}));
  return (
    <View style={{height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden'}}>
      <Animated.View style={[{height, borderRadius: height / 2, backgroundColor: color}, style]} />
    </View>
  );
}

/** Pulsing rings used while recording voice. */
export function Pulse({active, color = C.accent, size = 96, icon}: {active: boolean; color?: string; size?: number; icon?: React.ReactNode}) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (active) {
      p.value = withRepeat(withTiming(1, {duration: 1300, easing: Easing.out(Easing.cubic)}), -1, false);
    } else {
      cancelAnimation(p);
      p.value = 0;
    }
  }, [active]);
  const ring = useAnimatedStyle(() => ({
    opacity: 1 - p.value,
    transform: [{scale: 1 + p.value * 0.225}],
  }));
  return (
    <View style={{width: size, height: size, alignItems: 'center', justifyContent: 'center'}}>
      {active && (
        <>
          <Animated.View style={[{position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: color}, ring]} />
          <Animated.View style={[{position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity: 0.18}, ring]} />
        </>
      )}
      <View style={{width: size * 0.62, height: size * 0.62, borderRadius: size, backgroundColor: color, alignItems: 'center', justifyContent: 'center'}}>
        {icon ?? <Mic size={Math.round(size * 0.28)} color="#fff" strokeWidth={2.2} />}
      </View>
    </View>
  );
}

export function Pill({
  label,
  color = C.accent,
  bg,
  textStyle,
}: {
  label: string;
  color?: string;
  bg?: string;
  textStyle?: TextStyle;
}) {
  return (
    <View style={{backgroundColor: bg ?? 'rgba(255,255,255,0.08)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, alignSelf: 'flex-start'}}>
      <Typography type="body-xs" style={[{color, fontWeight: '600'}, textStyle]}>{label}</Typography>
    </View>
  );
}

export function SectionHeader({title, action, onAction}: {title: string; action?: string; onAction?: () => void}) {
  return (
    <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 10}}>
      <Typography type="h4" style={{color: C.text}}>{title}</Typography>
      {action ? (
        <Button size="sm" variant="ghost" onPress={onAction}>
          <Button.Label>{action}</Button.Label>
        </Button>
      ) : null}
    </View>
  );
}

export function EmptyState({icon, title, subtitle}: {icon: React.ReactNode; title: string; subtitle: string}) {
  return (
    <View style={{alignItems: 'center', paddingVertical: 36, gap: 8}}>
      <View style={{height: 44, alignItems: 'center', justifyContent: 'center'}}>{icon}</View>
      <Typography type="body" style={{color: C.text, fontWeight: '600'}}>{title}</Typography>
      <Typography type="body-sm" style={{color: C.muted, textAlign: 'center', paddingHorizontal: 28}}>{subtitle}</Typography>
    </View>
  );
}

export function Divider() {
  return <View style={{height: 1, backgroundColor: C.border, opacity: 0.5}} />;
}
