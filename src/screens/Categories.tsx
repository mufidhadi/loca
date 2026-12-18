import React, {useMemo} from 'react';
import {View, ScrollView} from 'react-native';
import Animated, {FadeInDown, LinearTransition} from 'react-native-reanimated';
import {Button, Typography} from 'heroui-native';
import {Pencil} from 'lucide-react-native';
import {CategoryIcon} from '../icons';
import {C} from '../theme';
import {useStore} from '../store';
import {Category} from '../types';
import {Bar, SectionHeader} from '../ui';

export default function Categories({onEdit}: {onEdit: (cat?: Category) => void}) {
  const {cats, txs} = useStore();

  const stats = useMemo(() => {
    const counts: Record<number, {count: number; total: number}> = {};
    for (const t of txs) {
      if (t.kind !== 'expense' || t.categoryId == null) continue;
      if (!counts[t.categoryId]) counts[t.categoryId] = {count: 0, total: 0};
      counts[t.categoryId].count += 1;
      counts[t.categoryId].total += t.amount;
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
        <Button size="sm" onPress={() => onEdit(undefined)}>
          <Button.Label>+ Kategori</Button.Label>
        </Button>
      </Animated.View>

      <SectionHeader title="Daftar kategori" />
      <View style={{gap: 10}}>
        {cats.map((c, i) => {
          const s = stats[c.id] ?? {count: 0, total: 0};
          return (
            <Animated.View key={c.id} entering={FadeInDown.delay(Math.min(i, 8) * 40).duration(320)} layout={LinearTransition.springify().damping(28).stiffness(240)}>
              <View style={{backgroundColor: C.surface, borderRadius: 20, padding: 14, borderWidth: 1, borderColor: C.border, flexDirection: 'row', alignItems: 'center', gap: 12}}>
                <View style={{width: 46, height: 46, borderRadius: 15, backgroundColor: c.color + '26', alignItems: 'center', justifyContent: 'center'}}>
                  <CategoryIcon name={c.icon} size={24} color={c.color} />
                </View>
                <View style={{flex: 1, gap: 5}}>
                  <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                    <Typography type="body" style={{color: C.text, fontWeight: '600'}}>{c.name}</Typography>
                    <Typography type="body-xs" style={{color: C.muted}}>{s.count} transaksi</Typography>
                  </View>
                  <Bar value={s.total / maxTotal} color={c.color} height={4} />
                </View>
                <Button size="sm" variant="ghost" isIconOnly onPress={() => onEdit(c)}>
                  <Pencil size={17} color={C.muted} />
                </Button>
              </View>
            </Animated.View>
          );
        })}
      </View>

      <Typography type="body-xs" style={{color: C.dim, marginTop: 14, lineHeight: 18}}>
        Menghapus kategori tidak menghapus transaksinya — transaksi terkait dipindahkan ke kategori Lainnya.
      </Typography>
    </ScrollView>
  );
}
