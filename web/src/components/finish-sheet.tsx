// WEB VERSION (owner, 2026-12-03): finishing a task in short steps, one simple question each, one tap per answer.
//   1. the work as a checklist (only with 2+ lines): untick what wasn't done → "Next"
//   2. no invoice:  "Did the client pay?"  Yes · They'll pay later · No payment
//      prepaid:     "Is it all paid?"      Yes, all paid · They owe more → "Did they pay it now?" Yes · Later
//   2b. the client's recent invoices not linked to a job: "Is this payment already in one of these?" — tap one to link
//       it to the task (no second income; tap ▾ to see its work), or "No, it's new" (owner, 2026-12-03)
//   3. "How much?" (the done work's sum filled in) · how they paid (only when paid) · Done
// Behind it the app makes a quiet invoice linked to the task (paid or waiting): the income is counted once.
// mode 'invoice' (Job done → invoice): only step 1, then the invoice form opens.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DayButtons } from '@/components/day-buttons';
import { BigButton, Chip, INVALID } from '@/components/form';
import { Modal } from '@/components/web-modal';
import { locale, t } from '@/i18n';
import { formatDay, todayIso } from '@/lib/dates';
import { needsChecklist } from '@/lib/finish-work';
import { PAYMENT_METHODS } from '@/lib/items';
import { money } from '@/lib/money';
import { amountOf, pricedTotal } from '@/lib/task-income';
import { radius, useColors } from '@/theme';

type Line = { text: string; qty: number; price: number };
export type FinishMode = 'invoice' | 'no-invoice' | 'prepaid';
export type FinishResult = { doneIdx: number[]; money: null | { paid: boolean; amount: number; method: string; date: string; linkTo?: string } };
export type Candidate = { id: string; number: string; title: string; total: number | string; date: string; status: string; lines: Line[] };

export function FinishSheet(props: { mode: FinishMode | null; lines: Line[]; candidates: Candidate[]; onClose: () => void; onFinish: (r: FinishResult) => void }) {
  return (
    <Modal visible={!!props.mode} transparent animationType="slide" onRequestClose={props.onClose}>
      {props.mode && <Body {...props} mode={props.mode} />}
    </Modal>
  );
}

function Body({ mode, lines, candidates, onClose, onFinish }: { mode: FinishMode; lines: Line[]; candidates: Candidate[]; onClose: () => void; onFinish: (r: FinishResult) => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const shown = lines.map((l, i) => ({ l, i })).filter(({ l }) => l.text.trim());
  const [step, setStep] = useState<'work' | 'paid' | 'more' | 'which' | 'amount'>(needsChecklist(lines) ? 'work' : 'paid');
  const [linkTo, setLinkTo] = useState<string | undefined>(undefined);
  const [open, setOpen] = useState<string | null>(null); // the invoice whose work is shown (▾)
  const [off, setOff] = useState<Set<number>>(new Set());
  const [paid, setPaid] = useState(true);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('');
  const [date, setDate] = useState(todayIso());
  const [otherDay, setOtherDay] = useState(false);
  const [tried, setTried] = useState(false);
  const doneIdx = shown.filter(({ i }) => !off.has(i)).map(({ i }) => i);
  const all = doneIdx.length === shown.length;

  const finish = (m: FinishResult['money']) => onFinish({ doneIdx, money: m });
  const askAmount = (isPaid: boolean, start: boolean) => {
    setPaid(isPaid);
    // the done work's sum, when it has prices (for "they owe more" the person types the extra)
    const sum = start ? pricedTotal(doneIdx.map((i) => lines[i])) : 0;
    setAmount(sum > 0 ? String(sum) : '');
    setLinkTo(undefined);
    setStep(candidates.length ? 'which' : 'amount');
  };
  // an invoice from the list: the money is already there → link it; paid now but it was waiting → how they paid
  const pickInvoice = (c: Candidate) => {
    if (paid && c.status !== 'paid') {
      setLinkTo(c.id);
      setAmount(String(Number(c.total)));
      return setStep('amount');
    }
    finish({ paid, amount: Number(c.total), method: '', date: todayIso(), linkTo: c.id });
  };
  const afterWork = () => (mode === 'invoice' ? finish(null) : setStep('paid'));
  const done = () => {
    const a = amountOf(amount);
    if (!a || (paid && !method)) return setTried(true);
    finish({ paid, amount: a, method: paid ? method : '', date: paid ? date : todayIso(), linkTo });
  };

  const choice = (label: string, onPress: () => void, main = false) => (
    <BigButton key={label} title={label} onPress={onPress} kind={main ? 'main' : 'second'} />
  );

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: colors.bg, paddingBottom: insets.bottom + 12 }]}>
        {step === 'work' && (
          <>
            <Text style={[styles.title, { color: colors.text }]}>{t('Is the job finished?')}</Text>
            <Text style={[styles.sub, { color: colors.muted }]}>{t('Untick the work that wasn’t done: it can be the next visit.')}</Text>
            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8, paddingVertical: 10 }}>
              {shown.map(({ l, i }) => {
                const on = !off.has(i);
                return (
                  <Pressable
                    key={i}
                    onPress={() =>
                      setOff((now) => {
                        const next = new Set(now);
                        if (next.has(i)) next.delete(i);
                        else next.add(i);
                        return next;
                      })
                    }
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    style={[styles.row, { backgroundColor: colors.card, borderColor: on ? colors.accent : colors.line }]}>
                    <View style={[styles.box, { borderColor: on ? colors.accent : colors.fieldLine, backgroundColor: on ? colors.accent : 'transparent' }]}>
                      {on && <Text style={[styles.tick, { color: colors.onAccent }]}>✓</Text>}
                    </View>
                    <Text style={[styles.text, { color: on ? colors.text : colors.muted, textDecorationLine: on ? 'none' : 'line-through' }]}>{l.text}</Text>
                    {Number(l.price) > 0 && <Text style={[styles.price, { color: colors.muted }]}>{money(Number(l.qty || 1) * Number(l.price))}</Text>}
                  </Pressable>
                );
              })}
            </ScrollView>
            <BigButton
              title={all ? t('All done ✓') : t('Finish: {done} of {all} done', { done: doneIdx.length, all: shown.length })}
              onPress={afterWork}
              disabled={doneIdx.length === 0}
            />
          </>
        )}

        {step === 'paid' && mode === 'prepaid' && (
          <>
            <Text style={[styles.title, { color: colors.text }]}>{t('Is it all paid?')}</Text>
            {choice(t('Yes, all paid'), () => finish(null), true)}
            {choice(t('They owe more'), () => setStep('more'))}
          </>
        )}
        {step === 'paid' && mode !== 'prepaid' && (
          <>
            <Text style={[styles.title, { color: colors.text }]}>{t('Did the client pay?')}</Text>
            {choice(t('Yes, paid'), () => askAmount(true, true), true)}
            {choice(t('They’ll pay later'), () => askAmount(false, true))}
            {choice(t('No payment'), () => finish(null))}
          </>
        )}
        {step === 'more' && (
          <>
            <Text style={[styles.title, { color: colors.text }]}>{t('Did they pay it now?')}</Text>
            {choice(t('Yes, paid'), () => askAmount(true, false), true)}
            {choice(t('They’ll pay later'), () => askAmount(false, false))}
          </>
        )}

        {step === 'which' && (
          <>
            <Text style={[styles.title, { color: colors.text }]}>{t('Is this payment already in one of these?')}</Text>
            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
              {candidates.map((c) => (
                <View key={c.id} style={[styles.cand, { backgroundColor: colors.card, borderColor: colors.line }]}>
                  <View style={styles.candRow}>
                    <Pressable onPress={() => pickInvoice(c)} accessibilityRole="button" style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.text, { color: colors.text }]} numberOfLines={1}>
                        {c.title || c.lines.map((l) => l.text).filter(Boolean).join(', ') || c.number}
                      </Text>
                      <Text style={[styles.sub, { color: colors.muted }]}>
                        {money(Number(c.total))} · {formatDay(c.date, locale())} · {t(c.status === 'paid' ? 'Paid' : c.status === 'requested' ? 'Waiting' : 'Not sent')}
                      </Text>
                    </Pressable>
                    <Pressable onPress={() => setOpen(open === c.id ? null : c.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Show the work')}>
                      <Text style={[styles.price, { color: colors.accent }]}>{open === c.id ? '▴' : '▾'}</Text>
                    </Pressable>
                  </View>
                  {open === c.id &&
                    c.lines
                      .filter((l) => l.text.trim())
                      .map((l, i) => (
                        <Text key={i} style={[styles.sub, { color: colors.muted }]}>
                          • {l.text}
                          {Number(l.price) > 0 ? ` — ${money(Number(l.qty || 1) * Number(l.price))}` : ''}
                        </Text>
                      ))}
                </View>
              ))}
            </ScrollView>
            {choice(t('No, it’s new'), () => setStep('amount'), true)}
          </>
        )}

        {step === 'amount' && (
          <>
            <Text style={[styles.title, { color: colors.text }]}>{paid ? t('How much did they pay?') : t('How much will they pay?')}</Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="$0"
              placeholderTextColor={colors.faint}
              keyboardType="decimal-pad"
              autoFocus
              style={[styles.amount, { color: colors.text, borderColor: colors.fieldLine, backgroundColor: colors.field }, tried && !amountOf(amount) && INVALID]}
            />
            {paid && (
              <>
                <View style={[styles.chips, tried && !method && { ...INVALID, borderRadius: radius.md, padding: 6 }]}>
                  {PAYMENT_METHODS.map((m) => (
                    <Chip key={m} label={t(m)} active={method === m} onPress={() => setMethod(m)} />
                  ))}
                </View>
                {otherDay ? (
                  <DayButtons value={date} onChange={setDate} noFuture />
                ) : (
                  <Pressable onPress={() => setOtherDay(true)} accessibilityRole="button" style={{ alignSelf: 'flex-start' }}>
                    <Text style={[styles.sub, { color: colors.accent }]}>{t('Paid today · another day?')}</Text>
                  </Pressable>
                )}
              </>
            )}
            <BigButton title={t('Done')} onPress={done} />
          </>
        )}
        <BigButton kind="quiet" title={t('Not yet')} onPress={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { borderTopLeftRadius: radius.lg + 6, borderTopRightRadius: radius.lg + 6, paddingHorizontal: 16, paddingTop: 18, gap: 10 },
  title: { fontSize: 22, fontWeight: '800' },
  sub: { fontSize: 15, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, minHeight: 54, paddingVertical: 8 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { fontSize: 15, fontWeight: '800' },
  text: { flex: 1, fontSize: 16, fontWeight: '600' },
  price: { fontSize: 15, fontWeight: '600' },
  amount: { height: 56, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, fontSize: 24, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cand: { borderRadius: radius.md, borderWidth: 1, padding: 12, gap: 4 },
  candRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
