import React, {useMemo, useState} from 'react';
import {View, ScrollView, Pressable} from 'react-native';
import Animated, {FadeInDown, LinearTransition} from 'react-native-reanimated';
import {Button, Chip, Typography} from 'heroui-native';
import {ChevronLeft, ClipboardList, SquarePen} from 'lucide-react-native';
import {C} from '../theme';
import {CategoryIcon} from '../icons';
import {useStore} from '../store';
import {Tx} from '../types';
import {formatDateShort, formatIDR, sourceLabel, todayISO} from '../format';
import {Bar, EmptyState, Pill} from '../ui';

const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return key;
  return `${MONTHS_ID[m - 1]} ${y}`;
}

function totalOf(items: Tx[]): number {
  return items.reduce((a, t) => a + t.amount, 0);
}

function signedIDR(n: number): string {
  if (n > 0) return `+${formatIDR(n)}`;
  return formatIDR(n);
}

function StatCard({
  label,
  value,
  sub,
  valueColor = C.text,
}: {
  label: string;
  value: string;
  sub: string;
  valueColor?: string;
}) {
  return (
    <View style={{flex: 1, backgroundColor: C.surface, borderRadius: 20, padding: 14, borderWidth: 1, borderColor: C.border, gap: 4}}>
      <Typography type="body-xs" style={{color: C.muted}}>{label}</Typography>
      <Typography type="h4" style={{color: valueColor}}>{value}</Typography>
      <Typography type="body-xs" style={{color: C.dim}}>{sub}</Typography>
    </View>
  );
}

/**
 * Per-category analytics: totals, monthly figure, average, largest transaction, share of all
 * spending, and the category's transactions grouped by month. Opened by tapping a category row.
 */
export default function CategoryDetail({
  catId,
  onBack,
  onEdit,
  onOpenTx,
}: {
  catId: number;
  onBack: () => void;
  onEdit: (catId: number) => void;
  onOpenTx: (tx: Tx) => void;
}) {
  const {cats, txs} = useStore();
  const cat = cats.find(c => c.id === catId);
  const [filter, setFilter] = useState<'all' | 'expense' | 'income'>('all');

  const items = useMemo(() => txs.filter(t => t.categoryId === catId), [txs, catId]);
  const filtered = useMemo(() => (filter === 'all' ? items : items.filter(t => t.kind === filter)), [items, filter]);

  const stats = useMemo(() => {
    const expense = items.filter(t => t.kind === 'expense');
    const income = items.filter(t => t.kind === 'income');
    const expenseTotal = totalOf(expense);
    const incomeTotal = totalOf(income);
    const allExpenseTotal = totalOf(txs.filter(t => t.kind === 'expense'));
    const allIncomeTotal = totalOf(txs.filter(t => t.kind === 'income'));
    const primary: 'expense' | 'income' = expenseTotal >= incomeTotal ? 'expense' : 'income';
    const primaryItems = primary === 'expense' ? expense : income;
    const primaryTotal = primary === 'expense' ? expenseTotal : incomeTotal;
    const avg = primaryItems.length > 0 ? primaryTotal / primaryItems.length : 0;
    const largest = primaryItems.reduce<Tx | null>((best, t) => (best == null || t.amount > best.amount ? t : best), null);
    const monthKey = todayISO().slice(0, 7);
    const monthItems = items.filter(t => t.date.startsWith(monthKey));
    const monthExpense = totalOf(monthItems.filter(t => t.kind === 'expense'));
    const monthIncome = totalOf(monthItems.filter(t => t.kind === 'income'));
    const shareBase = primary === 'expense' ? allExpenseTotal : allIncomeTotal;
    const share = shareBase > 0 ? Math.min(1, primaryTotal / shareBase) : 0;
    return {
      expenseCount: expense.length,
      incomeCount: income.length,
      expenseTotal,
      incomeTotal,
      primary,
      primaryTotal,
      avg,
      largest,
      monthCount: monthItems.length,
      monthNet: monthIncome - monthExpense,
      share,
      shareLabel: primary === 'expense' ? 'Porsi dari total pengeluaran' : 'Porsi dari total pemasukan',
      shareCaption: `${formatIDR(primaryTotal)} dari ${formatIDR(shareBase)} ${primary === 'expense' ? 'total pengeluaran' : 'total pemasukan'} keseluruhan`,
    };
  }, [items, txs]);

  const groups = useMemo(() => {
    const map: Record<string, Tx[]> = {};
    for (const t of filtered) {
      const k = t.date.slice(0, 7);
      if (!map[k]) map[k] = [];
      map[k].push(t);
    }
    return Object.keys(map)
      .sort((a, b) => (a < b ? 1 : -1))
      .map(key => {
        const list = map[key].slice().sort((a, b) => (a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1));
        const net = totalOf(list.filter(t => t.kind === 'income')) - totalOf(list.filter(t => t.kind === 'expense'));
        return {key, list, net};
      });
  }, [filtered]);

  if (!cat) {
    return (
      <View style={{flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24}}>
        <Typography type="body" style={{color: C.muted}}>Kategori tidak ditemukan</Typography>
        <Button size="sm" variant="outline" onPress={onBack}>
          <Button.Label>Kembali</Button.Label>
        </Button>
      </View>
    );
  }

  const hasBothKinds = stats.expenseCount > 0 && stats.incomeCount > 0;
  const avgLabel = stats.primary === 'expense' ? 'Rata-rata pengeluaran' : 'Rata-rata pemasukan';

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{paddingHorizontal: 20, paddingTop: 12, paddingBottom: 120}} showsVerticalScrollIndicator={false}>
      <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
        <Button size="sm" variant="ghost" onPress={onBack}>
          <ChevronLeft size={16} color={C.text} />
          <Button.Label>Kembali</Button.Label>
        </Button>
        <Button size="sm" variant="ghost" onPress={() => onEdit(cat.id)}>
          <SquarePen size={15} color={C.text} />
          <Button.Label>Edit kategori</Button.Label>
        </Button>
      </View>

      <Animated.View entering={FadeInDown.duration(320)} style={{alignItems: 'center', marginTop: 10, gap: 8}}>
        <View style={{width: 76, height: 76, borderRadius: 24, backgroundColor: cat.color + '26', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: cat.color + '55'}}>
          <CategoryIcon name={cat.icon} size={36} color={cat.color} />
        </View>
        <Typography type="h2" style={{color: C.text, textAlign: 'center'}}>{cat.name}</Typography>
        <View style={{flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center'}}>
          <Pill label={`${items.length} transaksi`} color={cat.color} bg={cat.color + '22'} />
          {stats.primaryTotal > 0 ? (
            <Pill label={`${stats.primary === 'expense' ? 'Pengeluaran' : 'Pemasukan'} ${formatIDR(stats.primaryTotal)}`} color={C.muted} />
          ) : null}
        </View>
      </Animated.View>

      {items.length === 0 ? (
        <Animated.View entering={FadeInDown.delay(80).duration(320)} style={{marginTop: 18}}>
          <EmptyState
            icon={<ClipboardList size={42} color={C.muted} strokeWidth={1.8} />}
            title="Belum ada transaksi di kategori ini"
            subtitle="Transaksi yang memakai kategori ini (manual, notifikasi, Mirage, atau suara) akan muncul di sini beserta statistiknya."
          />
        </Animated.View>
      ) : (
        <>
          {/* Statistik */}
          <Animated.View entering={FadeInDown.delay(60).duration(340)} style={{marginTop: 18, gap: 10}}>
            <Typography type="h4" style={{color: C.text}}>Statistik</Typography>
            <View style={{flexDirection: 'row', gap: 10}}>
              <StatCard
                label="Total pengeluaran"
                value={formatIDR(stats.expenseTotal)}
                sub={`${stats.expenseCount} transaksi`}
                valueColor={stats.expenseTotal > 0 ? C.text : C.dim}
              />
              <StatCard
                label="Total pemasukan"
                value={formatIDR(stats.incomeTotal)}
                sub={`${stats.incomeCount} transaksi`}
                valueColor={stats.incomeTotal > 0 ? C.success : C.dim}
              />
            </View>
            <View style={{flexDirection: 'row', gap: 10}}>
              <StatCard
                label="Bulan ini (net)"
                value={signedIDR(stats.monthNet)}
                sub={`${stats.monthCount} transaksi bulan ini`}
                valueColor={stats.monthNet > 0 ? C.success : C.text}
              />
              <StatCard
                label={avgLabel}
                value={formatIDR(stats.avg)}
                sub={stats.primary === 'expense' ? 'per transaksi keluar' : 'per transaksi masuk'}
              />
            </View>

            {stats.largest ? (
              <View style={{backgroundColor: C.surface, borderRadius: 20, padding: 14, borderWidth: 1, borderColor: C.border, gap: 4}}>
                <Typography type="body-xs" style={{color: C.muted}}>Transaksi terbesar</Typography>
                <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12}}>
                  <Typography type="body" style={{color: C.text, fontWeight: '600', flex: 1}} numberOfLines={1}>
                    {stats.largest.merchant || stats.largest.categoryName}
                  </Typography>
                  <Typography type="body" style={{color: C.text, fontWeight: '700'}}>
                    {stats.largest.kind === 'income' ? '+' : '-'}
                    {formatIDR(stats.largest.amount)}
                  </Typography>
                </View>
                <Typography type="body-xs" style={{color: C.dim}}>
                  {formatDateShort(stats.largest.date)} · {sourceLabel(stats.largest.source)}
                </Typography>
              </View>
            ) : null}

            <View style={{backgroundColor: C.surface, borderRadius: 20, padding: 14, borderWidth: 1, borderColor: C.border, gap: 8}}>
              <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                <Typography type="body-sm" style={{color: C.text, fontWeight: '600'}}>{stats.shareLabel}</Typography>
                <Typography type="body" style={{color: cat.color, fontWeight: '700'}}>{Math.round(stats.share * 100)}%</Typography>
              </View>
              <Bar value={stats.share} color={cat.color} height={8} />
              <Typography type="body-xs" style={{color: C.muted}}>{stats.shareCaption}</Typography>
            </View>
          </Animated.View>

          {/* Daftar transaksi per bulan */}
          <View style={{marginTop: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
            <Typography type="h4" style={{color: C.text}}>Transaksi per bulan</Typography>
            <Typography type="body-xs" style={{color: C.muted}}>{filtered.length} transaksi</Typography>
          </View>

          {hasBothKinds ? (
            <View style={{flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap'}}>
              {([
                ['all', `Semua (${items.length})`],
                ['expense', `Pengeluaran (${stats.expenseCount})`],
                ['income', `Pemasukan (${stats.incomeCount})`],
              ] as ['all' | 'expense' | 'income', string][]).map(([key, label]) => (
                <Chip key={key} size="sm" variant={filter === key ? 'primary' : 'secondary'} onPress={() => setFilter(key)}>
                  <Chip.Label>{label}</Chip.Label>
                </Chip>
              ))}
            </View>
          ) : null}

          {groups.map(group => (
            <View key={group.key}>
              <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 8}}>
                <Typography type="body-xs" style={{color: C.muted, fontWeight: '700', letterSpacing: 0.4}}>
                  {monthLabel(group.key).toUpperCase()}
                </Typography>
                <Typography type="body-xs" style={{color: group.net > 0 ? C.success : C.muted, fontWeight: '600'}}>
                  {group.list.length} transaksi · {signedIDR(group.net)}
                </Typography>
              </View>
              <View style={{gap: 8}}>
                {group.list.map(t => (
                  <Animated.View key={t.id} entering={FadeInDown.duration(240)} layout={LinearTransition.duration(220)}>
                    <Pressable
                      onPress={() => onOpenTx(t)}
                      style={({pressed}) => ({
                        backgroundColor: pressed ? C.surface2 : C.surface,
                        borderRadius: 18,
                        padding: 14,
                        borderWidth: 1,
                        borderColor: C.border,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                      })}>
                      <View style={{flex: 1, gap: 2}}>
                        <Typography type="body" style={{color: C.text, fontWeight: '600'}} numberOfLines={1}>
                          {t.merchant || t.categoryName}
                        </Typography>
                        <Typography type="body-xs" style={{color: C.muted}} numberOfLines={1}>
                          {formatDateShort(t.date)} · {sourceLabel(t.source)}
                          {t.note ? ` · ${t.note}` : ''}
                        </Typography>
                      </View>
                      <Typography type="body" style={{color: t.kind === 'income' ? C.success : C.text, fontWeight: '700'}}>
                        {t.kind === 'income' ? '+' : '-'}
                        {formatIDR(t.amount)}
                      </Typography>
                    </Pressable>
                  </Animated.View>
                ))}
              </View>
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}
