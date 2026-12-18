import React, {useMemo} from 'react';
import {View, ScrollView, Pressable} from 'react-native';
import Animated, {FadeInDown, LinearTransition, useSharedValue, useAnimatedStyle, withTiming, Easing} from 'react-native-reanimated';
import {Button, Card, Chip, Typography} from 'heroui-native';
import {ArrowDownLeft, ArrowUpRight, Check} from 'lucide-react-native';
import {C} from '../theme';
import {CategoryIcon} from '../icons';
import {useStore} from '../store';
import {computeDashboard} from '../finance';
import {formatCompact, formatIDR, relativeDay, sourceLabel, sourceTone} from '../format';
import {Bar, HealthRing, Pill, SectionHeader} from '../ui';
import {Tx} from '../types';

export default function Dashboard({onSeeAll, onOpenTx}: {onSeeAll: () => void; onOpenTx: (tx: Tx) => void}) {
  const {txs} = useStore();
  const d = useMemo(() => computeDashboard(txs), [txs]);
  const recent = txs.slice(0, 4);

  const toneColor =
    d.scoreTone === 'success' ? C.success : d.scoreTone === 'warning' ? C.warning : d.scoreTone === 'danger' ? C.danger : C.accent;

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{paddingHorizontal: 20, paddingTop: 12, paddingBottom: 140}} showsVerticalScrollIndicator={false}>
      <Animated.View entering={FadeInDown.duration(400)} style={{marginBottom: 16}}>
        <Typography type="body-sm" style={{color: C.muted}}>Ringkasan keuangan</Typography>
        <Typography type="h1" style={{color: C.text}}>loca</Typography>
      </Animated.View>

      {/* Health score */}
      <Animated.View entering={FadeInDown.delay(60).duration(420)} layout={LinearTransition.duration(220)}>
        <Card>
          <Card.Body className="gap-3">
            <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
              <Typography type="h5" style={{color: C.text}}>Kesehatan keuangan</Typography>
              <Pill label={d.monthLabel} color={C.muted} />
            </View>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 18}}>
              <HealthRing score={d.score} color={toneColor}>
                <View style={{alignItems: 'center'}}>
                  <Typography type="h1" style={{color: C.text, fontSize: 34}}>{d.hasData ? d.score : '—'}</Typography>
                  <Typography type="body-xs" style={{color: C.muted}}>/ 100</Typography>
                </View>
              </HealthRing>
              <View style={{flex: 1, gap: 9}}>
                <Pill label={d.scoreLabel} color={toneColor} bg={toneColor + '22'} />
                {d.subScores.map(s => (
                  <View key={s.label} style={{gap: 3}}>
                    <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
                      <Typography type="body-xs" style={{color: C.muted}}>{s.label}</Typography>
                      <Typography type="body-xs" style={{color: C.text}}>{s.value}/{s.max}</Typography>
                    </View>
                    <Bar value={s.value / s.max} color={toneColor} height={5} />
                  </View>
                ))}
              </View>
            </View>
            {!d.hasData ? (
              <Typography type="body-xs" style={{color: C.muted}}>
                Belum ada transaksi bulan ini. Mulai dengan menekan tombol + di bawah, atau bagikan foto/notifikasi.
              </Typography>
            ) : null}
          </Card.Body>
        </Card>
      </Animated.View>

      {/* Income / Expense */}
      <View style={{flexDirection: 'row', gap: 12, marginTop: 12}}>
        <Animated.View entering={FadeInDown.delay(120).duration(420)} style={{flex: 1}} layout={LinearTransition.duration(220)}>
          <View style={{backgroundColor: C.surface, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: C.border, gap: 4}}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 5}}>
              <ArrowDownLeft size={13} color={C.success} />
              <Typography type="body-xs" style={{color: C.muted}}>Pemasukan</Typography>
            </View>
            <Typography type="h5" style={{color: C.success}}>{formatCompact(d.income)}</Typography>
            <Typography type="body-xs" style={{color: C.dim}}>{formatIDR(d.income)}</Typography>
          </View>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(160).duration(420)} style={{flex: 1}} layout={LinearTransition.duration(220)}>
          <View style={{backgroundColor: C.surface, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: C.border, gap: 4}}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 5}}>
              <ArrowUpRight size={13} color={C.danger} />
              <Typography type="body-xs" style={{color: C.muted}}>Pengeluaran</Typography>
            </View>
            <Typography type="h5" style={{color: C.danger}}>{formatCompact(d.expense)}</Typography>
            <Typography type="body-xs" style={{color: C.dim}}>{formatIDR(d.expense)}</Typography>
          </View>
        </Animated.View>
      </View>

      <Animated.View entering={FadeInDown.delay(200).duration(420)} style={{marginTop: 12}}>
        <View style={{backgroundColor: C.surface, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: C.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
          <View>
            <Typography type="body-xs" style={{color: C.muted}}>Arus kas bulan ini</Typography>
            <Typography type="h4" style={{color: d.net >= 0 ? C.success : C.danger}}>{formatIDR(d.net)}</Typography>
          </View>
          <View style={{alignItems: 'flex-end'}}>
            <Typography type="body-xs" style={{color: C.muted}}>Rasio tabungan</Typography>
            <Typography type="body" style={{color: C.text, fontWeight: '700'}}>
              {d.income > 0 ? `${Math.round(d.savingsRate * 100)}%` : '—'}
            </Typography>
          </View>
        </View>
      </Animated.View>

      {/* Weekly bars */}
      <Animated.View entering={FadeInDown.delay(240).duration(420)}>
        <SectionHeader title="Pengeluaran 7 hari" />
        <View style={{backgroundColor: C.surface, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: C.border}}>
          <WeekBars week={d.week} />
          <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 10}}>
            <Typography type="body-xs" style={{color: C.muted}}>Total 7 hari</Typography>
            <Typography type="body-xs" style={{color: C.text, fontWeight: '700'}}>{formatIDR(d.weekTotal)}</Typography>
          </View>
        </View>
      </Animated.View>

      {/* Category breakdown */}
      {d.slices.length > 0 && (
        <Animated.View entering={FadeInDown.delay(280).duration(420)}>
          <SectionHeader title="Kategori teratas" />
          <View style={{backgroundColor: C.surface, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: C.border, gap: 14}}>
            {d.slices.slice(0, 5).map(s => (
              <View key={s.name} style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
                <View style={{width: 38, height: 38, borderRadius: 13, backgroundColor: s.color + '26', alignItems: 'center', justifyContent: 'center'}}>
                  <CategoryIcon name={s.icon} size={20} color={s.color} />
                </View>
                <View style={{flex: 1, gap: 4}}>
                  <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
                    <Typography type="body-sm" style={{color: C.text, fontWeight: '600'}}>{s.name}</Typography>
                    <Typography type="body-sm" style={{color: C.text}}>{formatIDR(s.amount)}</Typography>
                  </View>
                  <Bar value={s.share} color={s.color} height={5} />
                </View>
              </View>
            ))}
          </View>
        </Animated.View>
      )}

      {/* Recent transactions */}
      <SectionHeader title="Transaksi terbaru" action="Lihat semua" onAction={onSeeAll} />
      {recent.length === 0 ? (
        <View style={{backgroundColor: C.surface, borderRadius: 22, padding: 20, borderWidth: 1, borderColor: C.border}}>
          <Typography type="body-sm" style={{color: C.muted}}>
            Belum ada transaksi. Tekan + untuk mencatat manual, pakai kamera, suara, atau bagikan foto ke loca.
          </Typography>
        </View>
      ) : (
        <View style={{gap: 10}}>
          {recent.map(tx => (
            <Animated.View key={tx.id} entering={FadeInDown.duration(300)} layout={LinearTransition.duration(220)}>
              <TxRow tx={tx} onPress={() => onOpenTx(tx)} />
            </Animated.View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

export function TxRow({
  tx,
  onPress,
  onLongPress,
  selectable,
  selected,
}: {
  tx: Tx;
  onPress: () => void;
  onLongPress?: () => void;
  selectable?: boolean;
  selected?: boolean;
}) {
  const tone = sourceTone(tx.source);
  const toneColor = tone === 'accent' ? C.accent : tone === 'success' ? C.success : tone === 'warning' ? C.warning : C.muted;
  return (
    <PressableRow onPress={onPress} onLongPress={onLongPress} selected={selected}>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
        {selectable ? (
          <View
            style={{
              width: 24, height: 24, borderRadius: 12, borderWidth: 2,
              borderColor: selected ? C.accent : C.border,
              backgroundColor: selected ? C.accent : 'transparent',
              alignItems: 'center', justifyContent: 'center',
            }}>
            {selected ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
          </View>
        ) : null}
        <View style={{width: 44, height: 44, borderRadius: 15, backgroundColor: tx.categoryColor + '26', alignItems: 'center', justifyContent: 'center'}}>
          <CategoryIcon name={tx.categoryIcon} size={22} color={tx.categoryColor} />
        </View>
        <View style={{flex: 1, gap: 2}}>
          <Typography type="body" style={{color: C.text, fontWeight: '600'}} numberOfLines={1}>
            {tx.merchant || tx.categoryName}
          </Typography>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
            <Typography type="body-xs" style={{color: C.muted}}>{tx.categoryName} · {relativeDay(tx.date)}</Typography>
          </View>
        </View>
        <View style={{alignItems: 'flex-end', gap: 3}}>
          <Typography type="body" style={{color: tx.kind === 'income' ? C.success : C.text, fontWeight: '700'}}>
            {tx.kind === 'income' ? '+' : '-'}{formatIDR(tx.amount)}
          </Typography>
          <Typography type="body-xs" style={{color: toneColor}}>{sourceLabel(tx.source)}</Typography>
        </View>
      </View>
    </PressableRow>
  );
}

function PressableRow({
  children,
  onPress,
  onLongPress,
  selected,
}: {
  children: React.ReactNode;
  onPress: () => void;
  onLongPress?: () => void;
  selected?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({pressed}) => ({
        backgroundColor: selected ? C.accentSoft : pressed ? C.surface2 : C.surface,
        borderRadius: 20,
        padding: 14,
        borderWidth: 1,
        borderColor: selected ? C.accent : C.border,
      })}>
      {children}
    </Pressable>
  );
}

function WeekBars({week}: {week: {label: string; amount: number; date: string}[]}) {
  const max = Math.max(1, ...week.map(w => w.amount));
  return (
    <View style={{flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 96}}>
      {week.map((w, i) => (
        <WeekBar key={w.date + i} label={w.label} amount={w.amount} ratio={w.amount / max} index={i} />
      ))}
    </View>
  );
}

function WeekBar({label, amount, ratio, index}: {label: string; amount: number; ratio: number; index: number}) {
  const h = useSharedValue(0);
  React.useEffect(() => {
    h.value = withTiming(Math.max(0.06, ratio), {duration: 500 + index * 40, easing: Easing.out(Easing.cubic)});
  }, [ratio]);
  const style = useAnimatedStyle(() => ({height: 6 + h.value * 68}));
  const active = amount > 0;
  return (
    <View style={{alignItems: 'center', gap: 6, flex: 1}}>
      <Animated.View style={[{width: 20, borderRadius: 8, backgroundColor: active ? C.accent : 'rgba(255,255,255,0.08)'}, style]} />
      <Typography type="body-xs" style={{color: active ? C.text : C.dim}}>{label}</Typography>
    </View>
  );
}
