import React, {useMemo, useState} from 'react';
import {View, ScrollView} from 'react-native';
import Animated, {FadeInDown} from 'react-native-reanimated';
import {Button, Typography} from 'heroui-native';
import {ChevronLeft, SquarePen, Trash2} from 'lucide-react-native';
import {CategoryIcon} from '../icons';
import {C} from '../theme';
import {useStore} from '../store';
import {formatDate, formatIDR, sourceLabel} from '../format';
import {Pill} from '../ui';
import {Tx} from '../types';

export default function Detail({
  txId,
  onBack,
  onEdit,
  onDeleted,
}: {
  txId: number;
  onBack: () => void;
  onEdit: (tx: Tx) => void;
  onDeleted: () => void;
}) {
  const {txs, deleteTx} = useStore();
  const tx = useMemo(() => txs.find(t => t.id === txId), [txs, txId]);
  const [showRaw, setShowRaw] = useState(false);
  const [confirm, setConfirm] = useState(false);

  if (!tx) {
    return (
      <View style={{flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 12}}>
        <Typography type="body" style={{color: C.muted}}>Transaksi tidak ditemukan</Typography>
        <Button size="sm" variant="outline" onPress={onBack}>
          <Button.Label>Kembali</Button.Label>
        </Button>
      </View>
    );
  }

  const deleteNow = async () => {
    await deleteTx(tx.id);
    onDeleted();
  };

  let prettyRaw = tx.rawJson || '';
  try {
    if (prettyRaw) prettyRaw = JSON.stringify(JSON.parse(prettyRaw), null, 2);
  } catch {}

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{paddingHorizontal: 20, paddingTop: 12, paddingBottom: 60}} showsVerticalScrollIndicator={false}>
      <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
        <Button size="sm" variant="ghost" onPress={onBack}>
          <ChevronLeft size={16} color={C.text} />
          <Button.Label>Kembali</Button.Label>
        </Button>
        <Button size="sm" variant="ghost" onPress={() => onEdit(tx)}>
          <SquarePen size={15} color={C.text} />
          <Button.Label>Edit</Button.Label>
        </Button>
      </View>

      <Animated.View entering={FadeInDown.duration(360)} style={{alignItems: 'center', marginTop: 18, gap: 8}}>
        <View style={{width: 72, height: 72, borderRadius: 24, backgroundColor: tx.categoryColor + '26', alignItems: 'center', justifyContent: 'center'}}>
          <CategoryIcon name={tx.categoryIcon} size={34} color={tx.categoryColor} />
        </View>
        <Typography type="h1" style={{color: tx.kind === 'income' ? C.success : C.text}}>
          {tx.kind === 'income' ? '+' : '-'}{formatIDR(tx.amount)}
        </Typography>
        <Typography type="body" style={{color: C.muted}}>{tx.merchant || tx.categoryName}</Typography>
        <View style={{flexDirection: 'row', gap: 8, marginTop: 4}}>
          <Pill label={tx.categoryName} color={tx.categoryColor} bg={tx.categoryColor + '22'} />
          <Pill label={sourceLabel(tx.source)} color={C.muted} />
        </View>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(90).duration(380)} style={{marginTop: 22, backgroundColor: C.surface, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: C.border, gap: 14}}>
        <Row label="Jenis" value={tx.kind === 'income' ? 'Pemasukan' : 'Pengeluaran'} />
        <Row label="Tanggal" value={formatDate(tx.date)} />
        <Row label="Kategori" value={tx.categoryName} />
        <Row label="Merchant" value={tx.merchant || '—'} />
        <Row label="Catatan" value={tx.note || '—'} />
        <Row label="Sumber" value={sourceLabel(tx.source)} />
      </Animated.View>

      {tx.rawJson ? (
        <Animated.View entering={FadeInDown.delay(140).duration(380)} style={{marginTop: 14}}>
          <Button size="sm" variant="tertiary" onPress={() => setShowRaw(v => !v)}>
            <Button.Label>{showRaw ? 'Sembunyikan structured output' : 'Lihat structured output'}</Button.Label>
          </Button>
          {showRaw ? (
            <View style={{marginTop: 10, backgroundColor: C.surface2, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: C.border}}>
              <Typography type="code" style={{color: C.muted, fontSize: 11}}>{prettyRaw}</Typography>
            </View>
          ) : null}
        </Animated.View>
      ) : null}

      <View style={{marginTop: 26}}>
        {confirm ? (
          <View style={{gap: 10}}>
            <Typography type="body-sm" style={{color: C.danger}}>Hapus transaksi ini secara permanen?</Typography>
            <View style={{flexDirection: 'row', gap: 10}}>
              <Button variant="outline" onPress={() => setConfirm(false)}>
                <Button.Label>Batal</Button.Label>
              </Button>
              <Button variant="danger" onPress={deleteNow}>
                <Button.Label>Ya, hapus</Button.Label>
              </Button>
            </View>
          </View>
        ) : (
          <Button variant="danger-soft" onPress={() => setConfirm(true)}>
            <Trash2 size={16} color={C.danger} />
            <Button.Label>Hapus transaksi</Button.Label>
          </Button>
        )}
      </View>
    </ScrollView>
  );
}

function Row({label, value}: {label: string; value: string}) {
  return (
    <View style={{flexDirection: 'row', justifyContent: 'space-between', gap: 16}}>
      <Typography type="body-sm" style={{color: C.muted}}>{label}</Typography>
      <Typography type="body-sm" style={{color: C.text, fontWeight: '600', flex: 1, textAlign: 'right'}}>{value}</Typography>
    </View>
  );
}
