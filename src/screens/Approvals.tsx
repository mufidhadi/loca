import React, {useState} from 'react';
import {View, ScrollView} from 'react-native';
import Animated, {FadeInDown, FadeOut, LinearTransition} from 'react-native-reanimated';
import {Button, Typography} from 'heroui-native';
import {Check, ClipboardCheck, PenLine, ShieldAlert, X} from 'lucide-react-native';
import {C} from '../theme';
import {CategoryIcon} from '../icons';
import {useStore} from '../store';
import {Tx} from '../types';
import {formatIDR, formatDate, sourceLabel} from '../format';
import {EmptyState, Pill} from '../ui';

/**
 * Dedicated approval queue for automatically captured transactions whose confidence score is
 * below the user's threshold. Items here are NOT counted on the dashboard until approved.
 */
export default function Approvals({
  onEdit,
  onNotice,
}: {
  onEdit: (tx: Tx) => void;
  onNotice: (msg: string) => void;
}) {
  const {pending, approveTx, denyTx, threshold, allowBelow} = useStore();
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const approve = async (tx: Tx) => {
    setBusyId(tx.id);
    try {
      await approveTx(tx.id);
      onNotice('Transaksi disetujui & masuk ke catatan');
    } catch (e: any) {
      onNotice('Gagal menyetujui: ' + (e?.message ?? e));
    } finally {
      setBusyId(null);
    }
  };

  const deny = async (tx: Tx) => {
    setBusyId(tx.id);
    try {
      await denyTx(tx.id);
      setConfirmId(null);
      onNotice('Transaksi ditolak & dihapus');
    } catch (e: any) {
      onNotice('Gagal menolak: ' + (e?.message ?? e));
    } finally {
      setBusyId(null);
    }
  };

  const thresholdPct = Math.round(threshold * 100);

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{paddingHorizontal: 20, paddingTop: 12, paddingBottom: 150}} showsVerticalScrollIndicator={false}>
      <Animated.View entering={FadeInDown.duration(300)} style={{gap: 4}}>
        <Typography type="h2" style={{color: C.text}}>Approval</Typography>
        <Typography type="body-sm" style={{color: C.muted}}>
          Transaksi otomatis yang skor keyakinannya di bawah ambang ({thresholdPct}%)
        </Typography>
      </Animated.View>

      <View style={{flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center', flexWrap: 'wrap'}}>
        <Pill
          label={`${pending.length} menunggu`}
          color={pending.length > 0 ? C.warning : C.muted}
          bg={pending.length > 0 ? C.warningSoft : 'rgba(255,255,255,0.08)'}
        />
        <Pill label={allowBelow ? 'Di bawah ambang dicatat' : 'Di bawah ambang ditolak'} color={C.muted} />
      </View>

      {pending.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck size={42} color={C.muted} strokeWidth={1.8} />}
          title="Tidak ada yang menunggu approval"
          subtitle="Notifikasi keuangan dengan skor keyakinan di bawah ambang akan muncul di sini untuk disetujui, diedit, atau ditolak. Atur ambang di tab Atur."
        />
      ) : (
        <View style={{gap: 12, marginTop: 16}}>
          {pending.map((tx, i) => {
            const score = Math.round((tx.confidence ?? 0) * 100);
            const pct = Math.min(100, Math.max(0, score));
            const confirming = confirmId === tx.id;
            const busy = busyId === tx.id;
            const barColor = pct < 40 ? C.danger : pct < thresholdPct ? C.warning : C.success;
            return (
              <Animated.View
                key={tx.id}
                entering={FadeInDown.delay(Math.min(i, 6) * 50).duration(280)}
                exiting={FadeOut.duration(160)}
                layout={LinearTransition.duration(220)}>
                <View style={{backgroundColor: C.surface, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: C.border, gap: 12}}>
                  <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
                    <View style={{width: 46, height: 46, borderRadius: 15, backgroundColor: tx.categoryColor + '26', alignItems: 'center', justifyContent: 'center'}}>
                      <CategoryIcon name={tx.categoryIcon} size={24} color={tx.categoryColor} />
                    </View>
                    <View style={{flex: 1, gap: 2}}>
                      <Typography type="body" style={{color: C.text, fontWeight: '700'}} numberOfLines={1}>
                        {tx.merchant || tx.categoryName}
                      </Typography>
                      <Typography type="body-xs" style={{color: C.muted}}>
                        {tx.categoryName} · {formatDate(tx.date)} · {sourceLabel(tx.source)}
                      </Typography>
                    </View>
                    <Typography type="body" style={{color: tx.kind === 'income' ? C.success : C.text, fontWeight: '700'}}>
                      {tx.kind === 'income' ? '+' : '-'}
                      {formatIDR(tx.amount)}
                    </Typography>
                  </View>

                  {tx.note ? (
                    <Typography type="body-xs" style={{color: C.muted}} numberOfLines={2}>
                      Catatan: {tx.note}
                    </Typography>
                  ) : null}

                  <View style={{flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap'}}>
                    <Pill label="Need approval" color={C.warning} bg={C.warningSoft} />
                    <Pill label={`Skor keyakinan ${pct}%`} color={pct < 40 ? C.danger : C.muted} />
                  </View>

                  <View style={{height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden'}}>
                    <View style={{width: `${pct}%`, height: 5, borderRadius: 3, backgroundColor: barColor}} />
                  </View>

                  {confirming ? (
                    <View style={{backgroundColor: C.dangerSoft, borderRadius: 14, padding: 12, gap: 10}}>
                      <Typography type="body-sm" style={{color: C.danger}}>Tolak dan hapus transaksi ini?</Typography>
                      <View style={{flexDirection: 'row', gap: 10}}>
                        <View style={{flex: 1}}>
                          <Button size="sm" variant="outline" onPress={() => setConfirmId(null)} isDisabled={busy}>
                            <Button.Label>Batal</Button.Label>
                          </Button>
                        </View>
                        <View style={{flex: 1}}>
                          <Button size="sm" variant="danger" onPress={() => deny(tx)} isDisabled={busy}>
                            <X size={14} color="#fff" />
                            <Button.Label>Ya, tolak</Button.Label>
                          </Button>
                        </View>
                      </View>
                    </View>
                  ) : (
                    <View style={{flexDirection: 'row', gap: 8}}>
                      <View style={{flex: 1.15}}>
                        <Button size="sm" onPress={() => approve(tx)} isDisabled={busy}>
                          <Check size={15} color="#fff" />
                          <Button.Label>Setujui</Button.Label>
                        </Button>
                      </View>
                      <View style={{flex: 1}}>
                        <Button size="sm" variant="outline" onPress={() => onEdit(tx)} isDisabled={busy}>
                          <PenLine size={14} color={C.text} />
                          <Button.Label>Edit</Button.Label>
                        </Button>
                      </View>
                      <View style={{flex: 1}}>
                        <Button size="sm" variant="danger-soft" onPress={() => setConfirmId(tx.id)} isDisabled={busy}>
                          <X size={15} color={C.danger} />
                          <Button.Label>Tolak</Button.Label>
                        </Button>
                      </View>
                    </View>
                  )}
                </View>
              </Animated.View>
            );
          })}
        </View>
      )}

      <View style={{flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: C.surface2, borderRadius: 16, padding: 12, marginTop: 18}}>
        <ShieldAlert size={18} color={C.muted} style={{marginTop: 1}} />
        <Typography type="body-xs" style={{color: C.muted, flex: 1, lineHeight: 18}}>
          Transaksi yang perlu approval tidak dihitung di dashboard sampai kamu menyetujuinya. Menyimpan lewat Edit sekaligus menyetujui transaksi. Atur ambang keyakinan dan opsi pencatatan di tab Atur.
        </Typography>
      </View>
    </ScrollView>
  );
}
