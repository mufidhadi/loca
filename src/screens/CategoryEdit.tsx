import React, {useState} from 'react';
import {View, ScrollView} from 'react-native';
import Animated, {FadeInDown} from 'react-native-reanimated';
import {Button, Chip, Input, Label, TextField, Typography} from 'heroui-native';
import {C, CATEGORY_PALETTE} from '../theme';
import {CATEGORY_ICON_KEYS, CategoryIcon} from '../icons';
import {useStore} from '../store';
import {Category} from '../types';

export default function CategoryEdit({
  cat,
  onCancel,
  onDone,
}: {
  cat?: Category;
  onCancel: () => void;
  onDone: (deleted?: boolean) => void;
}) {
  const {cats, addCat, updateCat, deleteCat} = useStore();
  const editing = !!cat;
  const [name, setName] = useState(cat?.name ?? '');
  const [icon, setIcon] = useState(cat?.icon ?? 'package');
  const [color, setColor] = useState(cat?.color ?? CATEGORY_PALETTE[0]);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);

  const save = async () => {
    const n = name.trim();
    if (!n) {
      setError('Nama kategori wajib diisi');
      return;
    }
    const dup = cats.some(c => c.name.toLowerCase() === n.toLowerCase() && c.id !== cat?.id);
    if (dup) {
      setError('Nama kategori sudah dipakai');
      return;
    }
    try {
      if (editing && cat) await updateCat(cat.id, n, icon, color);
      else await addCat(n, icon, color);
      onDone();
    } catch (e: any) {
      setError(e?.message ?? 'Gagal menyimpan kategori');
    }
  };

  const remove = async () => {
    if (!cat) return;
    await deleteCat(cat.id);
    onDone(true);
  };

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{paddingHorizontal: 20, paddingTop: 12, paddingBottom: 60}} showsVerticalScrollIndicator={false}>
      <Animated.View entering={FadeInDown.duration(300)} style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
        <Typography type="h2" style={{color: C.text}}>{editing ? 'Edit kategori' : 'Kategori baru'}</Typography>
        <Button size="sm" variant="ghost" onPress={onCancel}>
          <Button.Label>Batal</Button.Label>
        </Button>
      </Animated.View>

      <View style={{alignItems: 'center', marginTop: 18}}>
        <View style={{width: 84, height: 84, borderRadius: 28, backgroundColor: color + '26', borderWidth: 2, borderColor: color, alignItems: 'center', justifyContent: 'center'}}>
          <CategoryIcon name={icon} size={38} color={color} />
        </View>
      </View>

      <View style={{marginTop: 18, gap: 14}}>
        <TextField>
          <Label>Nama kategori</Label>
          <Input placeholder="Contoh: Kopi" value={name} onChangeText={setName} />
        </TextField>

        <View style={{gap: 8}}>
          <Typography type="body-sm" style={{color: C.text}}>Ikon</Typography>
          <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
            {CATEGORY_ICON_KEYS.map(k => {
              const selected = icon === k;
              return (
                <Chip key={k} size="lg" variant={selected ? 'primary' : 'secondary'} onPress={() => setIcon(k)}>
                  <CategoryIcon name={k} size={18} color={selected ? C.accent : C.muted} />
                </Chip>
              );
            })}
          </View>
        </View>

        <View style={{gap: 8}}>
          <Typography type="body-sm" style={{color: C.text}}>Warna</Typography>
          <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 10}}>
            {CATEGORY_PALETTE.map(c => (
              <React.Fragment key={c}>
                <View
                  onTouchEnd={() => setColor(c)}
                  style={{
                    width: 38, height: 38, borderRadius: 19, backgroundColor: c,
                    borderWidth: color === c ? 3 : 0, borderColor: '#fff',
                  }}
                />
              </React.Fragment>
            ))}
          </View>
        </View>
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
          <Button onPress={save}>
            <Button.Label>Simpan kategori</Button.Label>
          </Button>
        </View>
      </View>

      {editing ? (
        <View style={{marginTop: 24}}>
          {confirm ? (
            <View style={{gap: 10}}>
              <Typography type="body-sm" style={{color: C.danger}}>
                Hapus kategori “{cat?.name}”? Transaksi terkait pindah ke Lainnya.
              </Typography>
              <View style={{flexDirection: 'row', gap: 10}}>
                <Button variant="outline" onPress={() => setConfirm(false)}>
                  <Button.Label>Batal</Button.Label>
                </Button>
                <Button variant="danger" onPress={remove}>
                  <Button.Label>Ya, hapus</Button.Label>
                </Button>
              </View>
            </View>
          ) : (
            <Button variant="danger-soft" onPress={() => setConfirm(true)}>
              <Button.Label>Hapus kategori</Button.Label>
            </Button>
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}
