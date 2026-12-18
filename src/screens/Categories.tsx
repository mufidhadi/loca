import React, {useMemo} from 'react';
import {View, ScrollView, Pressable} from 'react-native';
import Animated, {FadeInDown, LinearTransition} from 'react-native-reanimated';
import {Button, Typography} from 'heroui-native';
import {ChevronRight} from 'lucide-react-native';
import {CategoryIcon} from '../icons';
import {formatIDR} from '../format';
import {C} from '../theme';
import {useStore} from '../store';
import {Category} from '../types';
import {Bar, SectionHeader} from '../ui';

export default function Categories({onOpen, onNew}: {onOpen: (cat: Category) => void; onNew: () => void}) {
  const {cats, txs} = useStore();

  const stats = useMemo(() => {
    const counts: Record<number, {count: number; total: number; expense: number; income: number}> = {};
    for (const t of txs) {
      if (t.categoryId == null) continue;
      if (!counts[t.categoryId]) counts[t.categoryId] = {count: 0, total: 0, expense: 0, income: 0};
      counts[t.categoryId].count += 1;
      counts[t.categoryId].total += t.amount;
      if (t.kind === 'income') counts[t.categoryId].income += t.amount;
      else counts[t.categoryId].expense += t.amount;
    }
    return counts;
  }, [txs]);

  const maxTotal = Math.max(1, ...cats.map(c => stats[c.id]?.total ?? 0));

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{paddingHorizontal: 20, paddingTop: 12, paddingBottom: 140}} showsVerticalScrollIndicator={false}>
      <Animated.View entering={FadeInDown.duration(350)} style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
        <View>
          <Typography type="h2" style={{color: C.text}}>Kategori</Typography>
          <Typography type="body-sm" style={{color: C.muted}}>Kelola kategori transaksi kamu</Typography>
        </View>
        <Button size="sm" onPress={onNew}>
          <Button.Label>+ Kategori</Button.Label>
        </Button>
      </Animated.View>

      <SectionHeader title="Daftar kategori" />
      <View style={{gap: 10}}>
        {cats.map((c, i) => {
          const s = stats[c.id] ?? {count: 0, total: 0, expense: 0, income: 0};
          return (
            <Animated.View key={c.id} entering={FadeInDown.delay(Math.min(i, 8) * 40).duration(320)} layout={LinearTransition.duration(220)}>
              <Pressable
                onPress={() => onOpen(c)}
                style={({pressed}) => ({
                  backgroundColor: pressed ? C.surface2 : C.surface,
                  borderRadius: 20, padding: 14, borderWidth: 1, borderColor: C.border,
                  flexDirection: 'row', alignItems: 'center', gap: 12,
                })}>
                <View style={{width: 46, height: 46, borderRadius: 15, backgroundColor: c.color + '26', alignItems: 'center', justifyContent: 'center'}}>
                  <CategoryIcon name={c.icon} size={24} color={c.color} />
                </View>
                <View style={{flex: 1, gap: 5}}>
                  <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8}}>
                    <Typography type="body" style={{color: C.text, fontWeight: '600'}}>{c.name}</Typography>
                    <Typography type="body-xs" style={{color: C.muted}} numberOfLines={1}>
                      {s.count > 0 ? `${s.count} transaksi · ${formatIDR(s.total)}` : 'Belum ada transaksi'}
                    </Typography>
                  </View>
                  <Bar value={s.total / maxTotal} color={c.color} height={4} />
                </View>
                <ChevronRight size={18} color={C.dim} />
              </Pressable>
            </Animated.View>
          );
        })}
      </View>

      <Typography type="body-xs" style={{color: C.dim, marginTop: 14, lineHeight: 18}}>
        Ketuk kategori untuk melihat statistik dan daftar transaksinya per bulan. Menghapus kategori tidak menghapus transaksinya — transaksi terkait dipindahkan ke kategori Lainnya.
      </Typography>
    </ScrollView>
  );
}
