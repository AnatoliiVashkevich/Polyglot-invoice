// WEB VERSION (owner, 2026-12-01): the task's "What needs to be done?" as lines, like the invoice: the kind, the
// work, qty × price — the price is optional. 🎤 "Describe it in words" opens a window (text, voice, Make lines) with
// a clear way back. My products and services are suggested while typing. lib/task-lines.ts holds the rules.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton, Chip, INVALID } from '@/components/form';
import { VoiceButton } from '@/components/voice-button';
import { GrowingInput } from '@/components/growing-input';
import { PriceButton } from '@/components/price-sheet';
import { Modal } from '@/components/web-modal';
import { t } from '@/i18n';
import { describeToLines } from '@/lib/ai';
import { cardLine, suggestCards, type Card } from '@/lib/cards';
import { money } from '@/lib/money';
import { replaceRows } from '@/lib/price-pick';
import { emptyRow, newRowKey, TASK_KINDS, type TaskRow } from '@/lib/task-lines';
import { radius, useColors } from '@/theme';

export function TaskLines({ rows, onChange, cards, tried, address = '' }: { rows: TaskRow[]; onChange: (rows: TaskRow[]) => void; cards: Card[]; tried: boolean; address?: string }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [typing, setTyping] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [words, setWords] = useState('');
  const [making, setMaking] = useState(false);
  const [note, setNote] = useState('');
  const set = (key: string, patch: Partial<TaskRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const filled = rows.some((r) => r.text.trim());

  const make = async () => {
    if (!words.trim() || making) return;
    setMaking(true);
    setNote('');
    try {
      const { lines } = await describeToLines(words.trim());
      if (!lines.length) return setNote(t('No lines found. Please write the work, like: mount the TV 120.'));
      const made: TaskRow[] = lines.map((l) => ({
        key: newRowKey(),
        text: l.text,
        qty: String(l.qty ?? 1),
        price: Number(l.price) > 0 ? String(l.price) : '',
        kind: l.kind ?? 'work',
      }));
      onChange([...rows.filter((r) => r.text.trim() || r.price.trim()), ...made]);
      setWords('');
      setWriting(false);
    } finally {
      setMaking(false);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <Pressable
        onPress={() => setWriting(true)}
        accessibilityRole="button"
        style={({ pressed }) => [styles.describeBtn, { borderColor: colors.accent, backgroundColor: pressed ? colors.line : colors.card }]}>
        <Text style={styles.describeIcon}>🎤</Text>
        <View style={{ flex: 1 }}>
          <Text style={[styles.describeTitle, { color: colors.accent }]}>{t('Describe it in words')}</Text>
          <Text style={[styles.small, { color: colors.muted }]}>{t('Say it or type it; the AI makes the lines.')}</Text>
        </View>
      </Pressable>

      {/* 💲 market prices for the work, picked as chips (owner, 2026-12-02, §20) */}
      <PriceButton
        items={rows.filter((r) => r.kind === 'work')}
        address={address}
        onApply={(lines, sentKeys) => {
          const made: TaskRow[] = lines.map((l) => ({ key: newRowKey(), text: l.text, qty: '1', price: l.price ? String(l.price) : '', kind: 'work' }));
          onChange(replaceRows(rows, sentKeys, made));
        }}
      />

      {rows.map((r) => {
        const hint = TASK_KINDS.find((k) => k.kind === r.kind) ?? TASK_KINDS[0]; // worded for a job to do
        const matches = typing === r.key ? suggestCards(cards, r.text) : [];
        return (
          <View key={r.key} style={[styles.card, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <View style={styles.chips}>
              {TASK_KINDS.map((k) => (
                <Chip key={k.kind} label={`${k.icon} ${t(k.label)}`} active={r.kind === k.kind} onPress={() => set(r.key, { kind: k.kind })} />
              ))}
            </View>
            <Text style={[styles.small, { color: colors.muted }]}>{t(hint.hint)}</Text>
            <TextInput
              value={r.text}
              onChangeText={(v) => {
                set(r.key, { text: v });
                setTyping(r.key);
              }}
              onBlur={() => setTimeout(() => setTyping((k) => (k === r.key ? null : k)), 200)}
              placeholder={t(hint.example)} // the example follows the kind
              placeholderTextColor={colors.faint}
              multiline
              style={[styles.text, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }, tried && !filled && INVALID]}
            />
            <View style={styles.row}>
              <Text style={[styles.small, { color: colors.muted }]}>{t('Qty / hours')}</Text>
              <TextInput
                value={r.qty}
                onChangeText={(v) => set(r.key, { qty: v })}
                keyboardType="decimal-pad"
                selectTextOnFocus
                style={[styles.qty, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
              />
              <Text style={[styles.small, { color: colors.muted }]}>× $</Text>
              <TextInput
                value={r.price}
                onChangeText={(v) => set(r.key, { price: v })}
                placeholder={t('Price (optional)')}
                placeholderTextColor={colors.faint}
                keyboardType="decimal-pad"
                style={[styles.price, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
              />
              <View style={{ flex: 1 }} />
              {rows.length > 1 && (
                <Pressable onPress={() => onChange(rows.filter((x) => x.key !== r.key))} hitSlop={10} accessibilityLabel={t('Remove')}>
                  <Text style={[styles.remove, { color: colors.faint }]}>✕</Text>
                </Pressable>
              )}
            </View>
            {/* my saved products and services that match: tap one to fill the line */}
            {matches.length > 0 && (
              <View style={styles.chips}>
                {matches.map((c) => (
                  <Chip
                    key={c.id}
                    label={`${c.kind === 'product' ? '📦' : '🔧'} ${cardLine(c)} · ${money(Number(c.price))}`}
                    active={false}
                    onPress={() => {
                      set(r.key, {
                        text: cardLine(c),
                        price: Number(c.price) ? String(Number(c.price)) : r.price,
                        kind: c.kind,
                        cost: c.kind === 'product' && Number(c.cost) > 0 ? Number(c.cost) : undefined,
                      });
                      setTyping(null);
                    }}
                  />
                ))}
              </View>
            )}
          </View>
        );
      })}
      <BigButton kind="second" title={t('＋ Add line')} onPress={() => onChange([...rows, emptyRow()])} />
      <Text style={[styles.small, { color: colors.muted }]}>{t('A price is optional. A line with a price is saved to My products and services.')}</Text>

      <Modal visible={writing} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setWriting(false)}>
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <View style={styles.top}>
            <Pressable onPress={() => setWriting(false)} hitSlop={12} accessibilityRole="button">
              <Text style={[styles.back, { color: colors.accent }]}>‹ {t('Back to lines')}</Text>
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12 }}>
            {/* grows with the text; the page scrolls (owner, 2026-12-02) */}
            <GrowingInput
              value={words}
              onChangeText={setWords}
              maxLength={4000}
              placeholder={t('e.g. mount the TV 120, hide the cables, TV wall mount 49.99')}
              placeholderTextColor={colors.faint}
              autoFocus
              minHeight={120}
              style={[styles.text, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }]}
            />
            <VoiceButton onText={(said) => setWords((w) => (w.trim() ? `${w.trim()}, ${said}` : said))} />
            {!!note && <Text style={[styles.small, { color: colors.muted }]}>{note}</Text>}
          </ScrollView>
          <View style={[styles.bottom, { borderTopColor: colors.line, paddingBottom: Math.max(insets.bottom, 16) }]}>
            <BigButton title={t('Make lines')} onPress={make} busy={making} disabled={!words.trim()} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  describeBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderRadius: radius.md, padding: 14 },
  describeIcon: { fontSize: 26 },
  describeTitle: { fontSize: 17, fontWeight: '800' },
  card: { borderRadius: radius.md, borderWidth: 1, padding: 12, gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  small: { fontSize: 13 },
  text: { fontSize: 17, minHeight: 48, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 12, textAlignVertical: 'top' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  qty: { width: 54, height: 40, borderWidth: 1, borderRadius: radius.sm, textAlign: 'center', fontSize: 17 },
  price: { width: 130, height: 40, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 10, fontSize: 17 },
  remove: { fontSize: 18, paddingHorizontal: 4 },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 },
  back: { fontSize: 17, fontWeight: '700' },
  bottom: { paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
});
