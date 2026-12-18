import React, {useMemo, useState} from 'react';
import {View, SectionList, Pressable, Alert} from 'react-native';
import Animated, {FadeInDown, LinearTransition} from 'react-native-reanimated';
import {Button, Chip, Input, TextField, Typography} from 'heroui-native';
import {ReceiptText, Trash2} from 'lucide-react-native';
import {C} from '../theme';
import {useStore} from '../store';
import {relativeDay} from '../format';
import {TxRow} from './Dashboard';
import {EmptyState} from '../ui';
import {Tx} from '../types';

type Filter = 'all' | 'expense' | 'income';

export default function Transactions({
  onOpenTx,
  onNotice,
}: {
  onOpenTx: (tx: Tx) => void;
  onNotice?: (msg: string) => void;
}) {
  const {txs, deleteTxs} = useStore();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [picking, setPicking] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [deleting, setDeleting] = useState(false);

  const sections = useMemo(() => {
    const query = q.trim().toLowerCase();
    const filtered = txs.filter(t => {
      if (filter !== 'all' && t.kind !== filter) return false;
      if (!query) return true;
      return (
        t.merchant.toLowerCase().includes(query) ||
        t.note.toLowerCase().includes(query) ||
        t.categoryName.toLowerCase().includes(query)
      );
    });
    const map: Record<string, Tx[]> = {};
    for (const t of filtered) {
      if (!map[t.date]) map[t.date] = [];
      map[t.date].push(t);
    }
    return Object.keys(map)
      .sort((a, b) => (a < b ? 1 : -1))
      .map(date => ({title: date, data: map[date]}));
  }, [txs, q, filter]);

  const visibleIds = useMemo(() => sections.flatMap(s => s.data.map(t => t.id)), [sections]);
  const allSelected = visibleIds.length > 0 && visibleIds.every(id => selected.has(id));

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
    setSelected(prev => {
      if (allSelected) return new Set();
      const next = new Set(prev);
      for (const id of visibleIds) next.add(id);
      return next;
    });
  };

  const confirmBulkDelete = () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    Alert.alert(
      `Hapus ${ids.length} transaksi?`,
      'Transaksi yang dipilih akan dihapus permanen dari perangkat ini.',
      [
        {text: 'Batal', style: 'cancel'},
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteTxs(ids);
              setPicking(false);
              setSelected(new Set());
              onNotice?.(`${ids.length} transaksi dihapus`);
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
    <View className="flex-1 bg-background" style={{paddingTop: 12}}>
      <View style={{paddingHorizontal: 20, gap: 12}}>
        <Animated.View entering={FadeInDown.duration(350)} style={{flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10}}>
          <View style={{flex: 1}}>
            <Typography type="h2" style={{color: C.text}}>Transaksi</Typography>
            <Typography type="body-sm" style={{color: C.muted}}>{txs.length} transaksi tercatat lokal</Typography>
          </View>
          {txs.length > 0 ? (
            <Pressable
              onPress={() => (picking ? exitPicking() : startPicking())}
              hitSlop={8}
              style={{
                paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
                backgroundColor: picking ? C.surface2 : C.surface,
                borderWidth: 1, borderColor: picking ? C.border : C.accent + '66',
              }}>
              <Typography type="body-xs" style={{color: picking ? C.text : C.accent, fontWeight: '700'}}>
                {picking ? 'Batal' : 'Pilih'}
              </Typography>
            </Pressable>
          ) : null}
        </Animated.View>

        <TextField>
          <Input
            placeholder="Cari merchant, catatan, kategori…"
            value={q}
            onChangeText={setQ}
            autoCorrect={false}
          />
        </TextField>

        <View style={{flexDirection: 'row', gap: 8}}>
          {(
            [
              ['all', 'Semua'],
              ['expense', 'Pengeluaran'],
              ['income', 'Pemasukan'],
            ] as [Filter, string][]
          ).map(([key, label]) => (
            <Chip key={key} variant={filter === key ? 'primary' : 'secondary'} size="sm" onPress={() => setFilter(key)}>
              <Chip.Label>{label}</Chip.Label>
            </Chip>
          ))}
        </View>

        {picking ? (
          <Animated.View
            entering={FadeInDown.duration(220)}
            layout={LinearTransition.duration(220)}
            style={{backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 10, gap: 8}}>
            <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
              <Typography type="body-sm" style={{color: C.accent, fontWeight: '700'}}>{selected.size} dipilih</Typography>
              <Pressable onPress={toggleAll} hitSlop={8} disabled={visibleIds.length === 0}>
                <Typography type="body-xs" style={{color: C.accent, fontWeight: '600'}}>
                  {allSelected ? 'Kosongkan pilihan' : `Pilih semua (${visibleIds.length})`}
                </Typography>
              </Pressable>
            </View>
            <Button size="sm" variant="danger" onPress={confirmBulkDelete} isDisabled={selected.size === 0 || deleting}>
              <Trash2 size={15} color="#fff" />
              <Button.Label>
                {deleting ? 'Menghapus…' : selected.size > 0 ? `Hapus ${selected.size} transaksi` : 'Pilih transaksi untuk dihapus'}
              </Button.Label>
            </Button>
          </Animated.View>
        ) : null}
      </View>

      <SectionList
        sections={sections}
        keyExtractor={item => String(item.id)}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{paddingHorizontal: 20, paddingBottom: 140, paddingTop: 12}}
        showsVerticalScrollIndicator={false}
        extraData={`${picking}|${Array.from(selected).join(',')}`}
        renderSectionHeader={({section}) => (
          <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 18, marginBottom: 8}}>
            <Typography type="body-xs" style={{color: C.muted, fontWeight: '700', letterSpacing: 0.4}}>
              {relativeDay(section.title).toUpperCase()}
            </Typography>
            <Typography type="body-xs" style={{color: C.dim}}>
              {section.data.reduce((a, t) => a + (t.kind === 'income' ? t.amount : -t.amount), 0) < 0 ? '-' : '+'}
              {formatSum(section.data)}
            </Typography>
          </View>
        )}
        renderItem={({item, index}) => (
          <Animated.View entering={FadeInDown.delay(Math.min(index, 6) * 30).duration(260)} style={{marginBottom: 10}} layout={LinearTransition.duration(220)}>
            <TxRow
              tx={item}
              selectable={picking}
              selected={selected.has(item.id)}
              onPress={() => (picking ? toggle(item.id) : onOpenTx(item))}
              onLongPress={() => (picking ? toggle(item.id) : startPicking(item.id))}
            />
          </Animated.View>
        )}
        ListEmptyComponent={
          <EmptyState
            icon={<ReceiptText size={42} color={C.muted} strokeWidth={1.8} />}
            title="Belum ada transaksi"
            subtitle="Catat manual lewat tombol +, atau bagikan screenshot/foto struk ke loca."
          />
        }
      />
    </View>
  );
}

function formatSum(items: Tx[]): string {
  const total = items.reduce((a, t) => a + (t.kind === 'income' ? t.amount : -t.amount), 0);
  const abs = Math.abs(Math.round(total)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `Rp ${abs}`;
}
