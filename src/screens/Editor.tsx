import React, {useMemo, useState} from 'react';
import {View, ScrollView} from 'react-native';
import Animated, {FadeInDown, LinearTransition} from 'react-native-reanimated';
import {Button, Chip, Input, Label, TextField, Typography} from 'heroui-native';
import {C} from '../theme';
import {CategoryIcon} from '../icons';
import {useStore} from '../store';
import {Tx} from '../types';
import {formatIDR, parseAmountInput, todayISO} from '../format';
import {Pill} from '../ui';

export default function Editor({
  tx,
  approveOnSave,
  onCancel,
  onSaved,
  onDeleted,
}: {
  tx?: Tx;
  approveOnSave?: boolean;
  onCancel: () => void;
  onSaved: (id: number) => void;
  onDeleted?: () => void;
}) {
  const {cats, addTx, updateTx, deleteTx, approveTx} = useStore();
  const editing = !!tx;
  const [kind, setKind] = useState<'expense' | 'income'>(tx?.kind ?? 'expense');
  const [amountText, setAmountText] = useState(tx ? String(Math.round(tx.amount)) : '');
  const [merchant, setMerchant] = useState(tx?.merchant ?? '');
  const [categoryName, setCategoryName] = useState(tx?.categoryName ?? 'Lainnya');
  const [date, setDate] = useState(tx?.date ?? todayISO());
  const [note, setNote] = useState(tx?.note ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const amount = parseAmountInput(amountText);

  const save = async () => {
    if (amount <= 0) {
      setError('Nominal harus lebih dari 0');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Format tanggal harus YYYY-MM-DD');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const input = {
        amount,
        kind,
        categoryName,
        merchant: merchant.trim(),
        note: note.trim(),
        date,
        source: tx?.source ?? 'manual',
        rawJson: tx?.rawJson ?? '',
      };
      if (editing && tx) {
        await updateTx(tx.id, input);
        if (approveOnSave) await approveTx(tx.id);
        onSaved(tx.id);
      } else {
        const id = await addTx(input);
        onSaved(id);
      }
    } catch (e: any) {
      setError(e?.message ?? 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!tx) return;
    await deleteTx(tx.id);
    onDeleted?.();
  };

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{paddingHorizontal: 20, paddingTop: 12, paddingBottom: 60}} showsVerticalScrollIndicator={false}>
      <Animated.View entering={FadeInDown.duration(320)} style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
        <Typography type="h2" style={{color: C.text}}>{editing ? 'Edit transaksi' : 'Tambah transaksi'}</Typography>
        <Button size="sm" variant="ghost" onPress={onCancel}>
          <Button.Label>Batal</Button.Label>
        </Button>
      </Animated.View>

      {editing && tx ? (
        <View style={{marginTop: 8, flexDirection: 'row', gap: 8, flexWrap: 'wrap'}}>
          <Pill label={`Sumber: ${tx.source}`} color={C.muted} />
          {tx.status === 'pending' ? <Pill label="Need approval" color={C.warning} bg={C.warningSoft} /> : null}
        </View>
      ) : null}

      <View style={{marginTop: 16, gap: 14}}>
        <View style={{flexDirection: 'row', gap: 8}}>
          {(
            [
              ['expense', 'Pengeluaran'],
              ['income', 'Pemasukan'],
            ] as ['expense' | 'income', string][]
          ).map(([k, label]) => (
            <Chip key={k} size="md" variant={kind === k ? 'primary' : 'secondary'} onPress={() => setKind(k)}>
              <Chip.Label>{label}</Chip.Label>
            </Chip>
          ))}
        </View>

        <TextField>
          <Label>Nominal</Label>
          <Input
            keyboardType="number-pad"
            placeholder="0"
            value={amountText}
            onChangeText={t => setAmountText(t.replace(/[^0-9]/g, ''))}
          />
        </TextField>
        <Typography type="body-sm" style={{color: amount > 0 ? C.accent : C.muted, fontWeight: '700'}}>
          {amount > 0 ? formatIDR(amount) : 'Masukkan nominal'}
        </Typography>

        <TextField>
          <Label>Merchant / penerima</Label>
          <Input placeholder="Contoh: Warung Makan" value={merchant} onChangeText={setMerchant} />
        </TextField>

        <View style={{gap: 8}}>
          <Typography type="body-sm" style={{color: C.text}}>Kategori</Typography>
          <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
            {cats.map(c => (
              <Animated.View key={c.id} layout={LinearTransition.duration(220)}>
                <Chip size="sm" variant={categoryName === c.name ? 'primary' : 'secondary'} onPress={() => setCategoryName(c.name)}>
                  <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                    <CategoryIcon name={c.icon} size={14} color={categoryName === c.name ? '#fff' : C.muted} />
                    <Chip.Label>{c.name}</Chip.Label>
                  </View>
                </Chip>
              </Animated.View>
            ))}
          </View>
        </View>

        <TextField>
          <Label>Tanggal (YYYY-MM-DD)</Label>
          <Input placeholder={todayISO()} value={date} onChangeText={setDate} autoCapitalize="none" />
        </TextField>

        <TextField>
          <Label>Catatan</Label>
          <Input placeholder="Opsional" value={note} onChangeText={setNote} />
        </TextField>
      </View>

      {error ? (
        <View style={{backgroundColor: C.dangerSoft, borderRadius: 14, padding: 12, marginTop: 14}}>
          <Typography type="body-sm" style={{color: C.danger}}>{error}</Typography>
        </View>
      ) : null}

      <View style={{flexDirection: 'row', gap: 10, marginTop: 22}}>
        <View style={{flex: 1}}>
          <Button variant="outline" onPress={onCancel}>
            <Button.Label>Batal</Button.Label>
          </Button>
        </View>
        <View style={{flex: 2}}>
          <Button onPress={save} isDisabled={saving}>
            <Button.Label>{saving ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Simpan transaksi'}</Button.Label>
          </Button>
        </View>
      </View>

      {editing ? (
        <View style={{marginTop: 26}}>
          {confirmDelete ? (
            <View style={{gap: 10}}>
              <Typography type="body-sm" style={{color: C.danger}}>Hapus transaksi ini secara permanen?</Typography>
              <View style={{flexDirection: 'row', gap: 10}}>
                <Button variant="outline" onPress={() => setConfirmDelete(false)}>
                  <Button.Label>Batal</Button.Label>
                </Button>
                <Button variant="danger" onPress={remove}>
                  <Button.Label>Ya, hapus</Button.Label>
                </Button>
              </View>
            </View>
          ) : (
            <Button variant="danger-soft" onPress={() => setConfirmDelete(true)}>
              <Button.Label>Hapus transaksi</Button.Label>
            </Button>
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}
