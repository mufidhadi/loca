import React, {useMemo, useState} from 'react';
import {View, ScrollView, Pressable, Alert} from 'react-native';
import Animated, {FadeInDown, LinearTransition} from 'react-native-reanimated';
import {Button, Typography} from 'heroui-native';
import {Check, ChevronRight, Trash2} from 'lucide-react-native';
import {CategoryIcon} from '../icons';
import {formatIDR} from '../format';
import {C} from '../theme';
import {useStore} from '../store';
import {Category} from '../types';
import {Bar, SectionHeader} from '../ui';

export default function Categories({
  onOpen,
  onNew,
  onNotice,
}: {
  onOpen: (cat: Category) => void;
  onNew: () => void;
  onNotice?: (msg: string) => void;
}) {
  const {cats, txs, deleteCats} = useStore();
  const [picking, setPicking] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [deleting, setDeleting] = useState(false);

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
  const allSelected = cats.length > 0 && cats.every(c => selected.has(c.id));

  const toggle = (id: number) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const startPicking = (id?: number) => {
    setPicking(true);
    if (id != null) setSelected(new Set([id]));
  };

  const exitPicking = () => {
    setPicking(false);
    setSelected(new Set());
  };

  const toggleAll = () => {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(cats.map(c => c.id)));
  };

  const confirmBulkDelete = () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    Alert.alert(
      `Hapus ${ids.length} kategori?`,
      'Kategori yang dipilih akan dihapus. Transaksi terkait dipindahkan ke kategori Lainnya (atau kategori lain yang tersisa).',
      [
        {text: 'Batal', style: 'cancel'},
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteCats(ids);
              setPicking(false);
              setSelected(new Set());
              onNotice?.(`${ids.length} kategori dihapus`);
            } catch (e: any) {
              onNotice?.('Gagal menghapus: ' + (e?.message ?? e));
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  };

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

      <SectionHeader
        title="Daftar kategori"
        action={cats.length > 1 ? (picking ? 'Batal' : 'Pilih') : undefined}
        onAction={() => (picking ? exitPicking() : startPicking())}
      />

      {picking ? (
        <Animated.View
          entering={FadeInDown.duration(220)}
          layout={LinearTransition.duration(220)}
          style={{backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 10, gap: 8, marginBottom: 12}}>
          <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
            <Typography type="body-sm" style={{color: C.accent, fontWeight: '700'}}>{selected.size} dipilih</Typography>
            <Pressable onPress={toggleAll} hitSlop={8}>
              <Typography type="body-xs" style={{color: C.accent, fontWeight: '600'}}>
                {allSelected ? 'Kosongkan pilihan' : `Pilih semua (${cats.length})`}
              </Typography>
            </Pressable>
          </View>
          <Button size="sm" variant="danger" onPress={confirmBulkDelete} isDisabled={selected.size === 0 || deleting}>
            <Trash2 size={15} color="#fff" />
            <Button.Label>
              {deleting ? 'Menghapus…' : selected.size > 0 ? `Hapus ${selected.size} kategori` : 'Pilih kategori untuk dihapus'}
            </Button.Label>
          </Button>
        </Animated.View>
      ) : null}

      <View style={{gap: 10}}>
        {cats.map((c, i) => {
          const s = stats[c.id] ?? {count: 0, total: 0, expense: 0, income: 0};
          const isSelected = selected.has(c.id);
          return (
            <Animated.View key={c.id} entering={FadeInDown.delay(Math.min(i, 8) * 40).duration(320)} layout={LinearTransition.duration(220)}>
              <Pressable
                onPress={() => (picking ? toggle(c.id) : onOpen(c))}
                onLongPress={() => (picking ? toggle(c.id) : startPicking(c.id))}
                delayLongPress={350}
                style={({pressed}) => ({
                  backgroundColor: isSelected ? C.accentSoft : pressed ? C.surface2 : C.surface,
                  borderRadius: 20, padding: 14, borderWidth: 1, borderColor: isSelected ? C.accent : C.border,
                  flexDirection: 'row', alignItems: 'center', gap: 12,
                })}>
                {picking ? (
                  <View
                    style={{
                      width: 24, height: 24, borderRadius: 12, borderWidth: 2,
                      borderColor: isSelected ? C.accent : C.border,
                      backgroundColor: isSelected ? C.accent : 'transparent',
                      alignItems: 'center', justifyContent: 'center',
                    }}>
                    {isSelected ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
                  </View>
                ) : null}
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
                {picking ? null : <ChevronRight size={18} color={C.dim} />}
              </Pressable>
            </Animated.View>
          );
        })}
      </View>

      <Typography type="body-xs" style={{color: C.dim, marginTop: 14, lineHeight: 18}}>
        Ketuk kategori untuk melihat statistik dan daftar transaksinya per bulan. Tekan “Pilih” atau tahan satu kategori untuk menghapus banyak kategori sekaligus. Menghapus kategori tidak menghapus transaksinya — transaksi terkait dipindahkan ke kategori Lainnya.
      </Typography>
    </ScrollView>
  );
}
