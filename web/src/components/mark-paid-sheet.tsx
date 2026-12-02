// "Mark Paid": how the customer paid (Zelle, Cash…) and when.
// WEB VERSION (owner, 2026-12-02): "when" must be chosen — Today · Yesterday · Another day — never silently today
// (payments are often marked later; invoices paid yesterday were saved as paid today). A paid invoice opens it again
// to fix the method or the date ("Payment" · Save).
// Used on the invoice screen and
// from the swipe action in the day list.
import { Modal } from '@/components/web-modal';
import { DayButtons } from '@/components/day-buttons';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SheetHandle, useSheetDrag } from '@/components/sheet-drag';

import { BigButton, Chip, INVALID } from '@/components/form';
import { t } from '@/i18n';

import { markPaid, PAYMENT_METHODS, type ServerItem } from '@/lib/items';
import { money } from '@/lib/money';
import { radius, useColors } from '@/theme';

type Props = {
  item: { id: string; total: number | string; number?: string; client_name?: string; status?: string; paid_date?: string | null; payment_method?: string | null } | null;
  onClose: () => void;
  onPaid: (item: ServerItem) => void;
};

export function MarkPaidSheet({ item, onClose, onPaid }: Props) {
  return (
    <Modal visible={!!item} transparent animationType="slide" onRequestClose={onClose}>
      {/* a fresh form each time it opens */}
      {item && <SheetBody key={item.id} item={item} onClose={onClose} onPaid={onPaid} />}
    </Modal>
  );
}

function SheetBody({ item, onClose, onPaid }: Props & { item: NonNullable<Props['item']> }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const drag = useSheetDrag(onClose);
  const fixing = item.status === 'paid'; // already paid: fix the method or the date
  const [method, setMethod] = useState<string>(fixing ? item.payment_method || '' : '');
  const [date, setDate] = useState(fixing ? item.paid_date || '' : ''); // '' = still to choose
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tried, setTried] = useState(false); // Mark Paid without a method (§6q)

  const save = async () => {
    if (!method || !date) {
      setTried(true);
      return setError(!method ? t('How did the client pay?') : t('When did they pay?'));
    }
    setBusy(true);
    setError('');
    try {
      const updated = await markPaid(item.id, method, date);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onPaid(updated);
    } catch (e) {
      setError(t(e instanceof Error ? e.message : 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]} onPress={onClose} />
      <Animated.View style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + 16 }, drag.style]}>
        <SheetHandle drag={drag} />
        <Text style={[styles.title, { color: colors.text }]}>
          {fixing ? t('Payment') : t('Mark Paid')} · {money(Number(item.total))}
        </Text>
        {!!(item.client_name || item.number) && (
          <Text style={[styles.sub, { color: colors.muted }]}>{[item.client_name, item.number].filter(Boolean).join(' · ')}</Text>
        )}

        <Text style={[styles.label, { color: tried && !method ? '#E5484D' : colors.muted }]}>{t('How did they pay?')}</Text>
        <View style={[styles.chips, tried && !method && { ...INVALID, borderRadius: radius.md, padding: 6 }]}>
          {PAYMENT_METHODS.map((m) => (
            <Chip key={m} label={t(m)} active={method === m} onPress={() => setMethod(m)} />
          ))}
        </View>

        <Text style={[styles.label, { color: tried && !date ? '#E5484D' : colors.muted }]}>{t('When did they pay?')}</Text>
        <DayButtons value={date} onChange={setDate} noFuture invalid={tried && !date} />

        {!!error && <Text style={styles.error}>{error}</Text>}
        <BigButton title={fixing ? t('Save') : t('Mark Paid')} onPress={save} busy={busy} />
        <BigButton kind="quiet" title={t('Cancel')} onPress={onClose} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: radius.lg + 6,
    borderTopRightRadius: radius.lg + 6,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 10,
  },
  title: { fontSize: 22, fontWeight: '800' },
  sub: { fontSize: 15, marginTop: -6 },
  label: { fontSize: 13, fontWeight: '600', marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  error: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
});
