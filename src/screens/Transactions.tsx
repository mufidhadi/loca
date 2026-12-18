import React, {useMemo, useState} from 'react';
import {View, SectionList} from 'react-native';
import Animated, {FadeInDown} from 'react-native-reanimated';
import {Chip, Input, Label, TextField, Typography} from 'heroui-native';
import {ReceiptText} from 'lucide-react-native';
import {C} from '../theme';
import {useStore} from '../store';
import {relativeDay} from '../format';
import {TxRow} from './Dashboard';
import {EmptyState} from '../ui';
import {Tx} from '../types';

type Filter = 'all' | 'expense' | 'income';

export default function Transactions({onOpenTx}: {onOpenTx: (tx: Tx) => void}) {
  const {txs} = useStore();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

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

  return (
    <View className="flex-1 bg-background" style={{paddingTop: 12}}>
      <View style={{paddingHorizontal: 20, gap: 12}}>
        <Animated.View entering={FadeInDown.duration(350)}>
          <Typography type="h2" style={{color: C.text}}>Transaksi</Typography>
          <Typography type="body-sm" style={{color: C.muted}}>{txs.length} transaksi tercatat lokal</Typography>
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
      </View>

      <SectionList
        sections={sections}
        keyExtractor={item => String(item.id)}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{paddingHorizontal: 20, paddingBottom: 140, paddingTop: 12}}
        showsVerticalScrollIndicator={false}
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
          <Animated.View entering={FadeInDown.delay(Math.min(index, 6) * 30).duration(260)} style={{marginBottom: 10}}>
            <TxRow tx={item} onPress={() => onOpenTx(item)} />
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
