import React, {useMemo, useState} from 'react';
import {View, ScrollView, Image} from 'react-native';
import Animated, {FadeInDown, LinearTransition} from 'react-native-reanimated';
import {Button, Chip, Input, Label, TextField, Typography} from 'heroui-native';
import {C} from '../theme';
import {CategoryIcon} from '../icons';
import {useStore} from '../store';
import {Draft} from '../types';
import {formatIDR, parseAmountInput, sourceLabel, todayISO} from '../format';
import {Pill} from '../ui';

export default function Review({
  draft,
  raw,
  source,
  transcript,
  image,
  onCancel,
  onSaved,
}: {
  draft: Draft | null;
  raw: string;
  source: string;
  transcript?: string;
  image?: string;
  onCancel: () => void;
  onSaved: (id: number) => void;
}) {
  const {cats, addTx} = useStore();
  const [kind, setKind] = useState<'expense' | 'income'>(draft?.kind ?? 'expense');
  const [amountText, setAmountText] = useState(draft?.amount ? String(Math.round(draft.amount)) : '');
  const [merchant, setMerchant] = useState(draft?.merchant ?? '');
  const [categoryName, setCategoryName] = useState(draft?.category ?? 'Lainnya');
  const [date, setDate] = useState(draft?.date ?? todayISO());
  const [note, setNote] = useState(draft?.note ?? '');
  const [showRaw, setShowRaw] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const amount = parseAmountInput(amountText);
  const prettyRaw = useMemo(() => {
    try {
      return JSON.stringify(JSON.parse(raw || '{}'), null, 2);
    } catch {
      return raw;
    }
  }, [raw]);

  const yesterday = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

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
      const id = await addTx({
        amount,
        kind,
        categoryName,
        merchant: merchant.trim(),
        note: note.trim(),
        date,
        source,
        rawJson: raw,
      });
      onSaved(id);
    } catch (e: any) {
      setError(e?.message ?? 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{paddingHorizontal: 20, paddingTop: 12, paddingBottom: 60}} showsVerticalScrollIndicator={false}>
      <Animated.View entering={FadeInDown.duration(350)} style={{gap: 6}}>
        <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
          <Typography type="h2" style={{color: C.text}}>Koreksi hasil</Typography>
          <Button size="sm" variant="ghost" onPress={onCancel}>
            <Button.Label>Batal</Button.Label>
          </Button>
        </View>
        <View style={{flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap'}}>
          <Pill label={sourceLabel(source)} color={C.accent} bg={C.accentSoft} />
          {draft?.confidence ? (
            <Pill label={`Keyakinan ${Math.round((draft.confidence ?? 0) * 100)}%`} color={C.muted} />
          ) : null}
          {!draft ? <Pill label="Tidak yakin — isi manual" color={C.warning} bg={C.warningSoft} /> : null}
        </View>
      </Animated.View>

      {image ? (
        <Animated.View entering={FadeInDown.delay(80).duration(380)} style={{marginTop: 14}}>
          <Image source={{uri: 'file://' + image}} style={{width: '100%', height: 190, borderRadius: 20, backgroundColor: C.surface}} resizeMode="cover" />
        </Animated.View>
      ) : null}

      {transcript ? (
        <Animated.View entering={FadeInDown.delay(90).duration(380)} style={{marginTop: 14, backgroundColor: C.surface, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: C.border, gap: 4}}>
          <Typography type="body-xs" style={{color: C.muted}}>Transkrip suara (Whistle ID)</Typography>
          <Typography type="body-sm" style={{color: C.text}}>“{transcript}”</Typography>
        </Animated.View>
      ) : null}

      <View style={{marginTop: 16, gap: 14}}>
        <View style={{flexDirection: 'row', gap: 8}}>
          {(
            [
              ['expense', 'Pengeluaran', C.danger],
              ['income', 'Pemasukan', C.success],
            ] as ['expense' | 'income', string, string][]
          ).map(([k, label, color]) => (
            <Chip key={k} size="md" variant={kind === k ? 'primary' : 'secondary'} color={kind === k ? 'accent' : 'default'} onPress={() => setKind(k)}>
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
          <Input placeholder="Contoh: Kopi Kenangan" value={merchant} onChangeText={setMerchant} />
        </TextField>

        <View style={{gap: 8}}>
          <Typography type="body-sm" style={{color: C.text}}>Kategori</Typography>
          <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
            {cats.map(c => (
              <Animated.View key={c.id} layout={LinearTransition.springify().damping(28).stiffness(240)}>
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
        <View style={{flexDirection: 'row', gap: 8}}>
          <Chip size="sm" variant="secondary" onPress={() => setDate(todayISO())}><Chip.Label>Hari ini</Chip.Label></Chip>
          <Chip size="sm" variant="secondary" onPress={() => setDate(yesterday)}><Chip.Label>Kemarin</Chip.Label></Chip>
        </View>

        <TextField>
          <Label>Catatan</Label>
          <Input placeholder="Opsional" value={note} onChangeText={setNote} />
        </TextField>
      </View>

      <View style={{marginTop: 18}}>
        <Button size="sm" variant="tertiary" onPress={() => setShowRaw(v => !v)}>
          <Button.Label>{showRaw ? 'Sembunyikan structured output' : 'Lihat structured output'}</Button.Label>
        </Button>
        {showRaw ? (
          <Animated.View entering={FadeInDown.duration(220)} style={{marginTop: 10, backgroundColor: C.surface2, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: C.border}}>
            <Typography type="code" style={{color: C.muted, fontSize: 11}}>{prettyRaw}</Typography>
          </Animated.View>
        ) : null}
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
            <Button.Label>{saving ? 'Menyimpan…' : 'Simpan transaksi'}</Button.Label>
          </Button>
        </View>
      </View>
    </ScrollView>
  );
}
