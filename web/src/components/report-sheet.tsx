// 📄 Money report (step 8, owner 2026-11-20): the Money screen's filters and period to start with — both can be
// changed here before making the file (owner) — in the language chosen here (the invoice language to start with;
// the AI translates the user's own words, owner 2026-11-21) — as a PDF,
// a CSV or an Excel file. The file opens in the iPhone's share window (Save to Files, Mail, Messages…).
import { Modal } from '@/components/web-modal';
import DateTimePicker from '@/components/date-field';
import * as SecureStore from '@/lib/storage';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton, Chip } from '@/components/form';
import { LanguagePicker } from '@/components/language-picker';
import { showToast } from '@/components/toast';
import { t } from '@/i18n';
import { fetchSettings } from '@/lib/clients';
import { isoDate, parseIso, todayIso } from '@/lib/dates';
import type { LanguageInfo } from '@/lib/language-list';
import { filterParam, MONEY_FILTERS, toggleFilter, type MoneyFilter } from '@/lib/money-filter';
import { downloadMoneyReport, fetchLanguages, type ReportFormat } from '@/lib/money-report';
import { PERIODS, periodRange, type PeriodKey } from '@/lib/periods';
import { radius, useColors } from '@/theme';
import { Alert } from '@/lib/alert-queue';

const RECENT_KEY = 'report-languages-v1'; // the last languages used for reports (a convenience; fine to lose)

const FORMATS: { key: ReportFormat; label: string; hint: string }[] = [
  { key: 'pdf', label: '📄 PDF', hint: 'to read or print' },
  { key: 'xlsx', label: '📊 Excel', hint: 'for a spreadsheet' },
  { key: 'csv', label: '🧾 CSV', hint: 'for an accountant’s program' },
];

type Props = { visible: boolean; filters: MoneyFilter[]; period: PeriodKey; onClose: () => void };

export function ReportSheet(props: Props) {
  const { visible, onClose } = props;
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible && <Body {...props} />}
    </Modal>
  );
}

function Body({ filters, period, onClose }: Omit<Props, 'visible'>) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [on, setOn] = useState<MoneyFilter[]>(filters);
  // any language (owner, 2026-11-21): "your languages" (invoice, your own, recently used) as chips, the rest in a list
  const [lang, setLang] = useState('en');
  const [mine, setMine] = useState<string[]>(['en']);
  const [all, setAll] = useState<LanguageInfo[]>([]);
  const [picking, setPicking] = useState(false);
  useEffect(() => {
    Promise.all([
      fetchSettings().catch(() => null),
      SecureStore.getItemAsync(RECENT_KEY).catch(() => null),
      fetchLanguages().catch(() => [] as LanguageInfo[]),
    ]).then(([s, recent, langs]) => {
      const used: string[] = (() => {
        try {
          return recent ? (JSON.parse(recent) as string[]) : [];
        } catch {
          return [];
        }
      })();
      const start = s?.doc_language ?? 'en';
      setLang(start);
      setMine([...new Set([start, s?.app_language ?? 'en', ...used, 'en'])].slice(0, 5));
      setAll(langs);
    });
  }, []);
  const info = (code: string) => all.find((l) => l.code === code);
  const pdfOk = info(lang)?.pdf ?? true;
  const remember = (code: string) => {
    const used = [code, ...mine.filter((c) => c !== code)].slice(0, 5);
    SecureStore.setItemAsync(RECENT_KEY, JSON.stringify(used)).catch(() => {});
  };
  const title = on.length ? MONEY_FILTERS.filter((f) => on.includes(f.key)).map((f) => t(f.title)).join(' + ') : t('Payments and expenses');
  const [choice, setChoice] = useState<PeriodKey | 'custom'>(period);
  const start0 = periodRange(period, todayIso());
  const [from, setFrom] = useState(start0.start);
  const [to, setTo] = useState(start0.end);

  const [making, setMaking] = useState<ReportFormat | null>(null); // the loader card sits behind this window: the button spins
  const range = choice === 'custom' ? { start: from, end: to } : periodRange(choice, todayIso());

  const make = async (format: ReportFormat) => {
    if (making) return;
    if (range.start > range.end) return Alert.alert(t('The start date is after the end date.'));
    setMaking(format);
    try {
      await downloadMoneyReport(range.start, range.end, filterParam(on), format, lang); // web: the browser saves the file
      setMaking(null);
      remember(lang);
      showToast({ text: t('The report is in your Downloads.') });
    } catch (e) {
      setMaking(null);
      Alert.alert(t('Could not make the report'), t(e instanceof Error ? e.message : 'Something went wrong.'));
    }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={[styles.wrap, { paddingBottom: insets.bottom + 24 }]}>
      {/* the title and one Cancel pill in the app's style (owner, 2026-11-22: no grey "Report" word) */}
      <View style={styles.top}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Pressable
          onPress={onClose}
          hitSlop={8}
          accessibilityRole="button"
          style={({ pressed }) => [styles.cancel, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.card }]}>
          <Text numberOfLines={1} style={[styles.cancelText, { color: colors.text }]}>{t('Cancel')}</Text>
        </Pressable>
      </View>
      <Text style={[styles.note, { color: colors.muted }]}>
        {t('It starts with what the Money page shows. Change what goes in and the period, then choose the file type.')}
      </Text>

      <Text style={[styles.section, { color: colors.muted }]}>{t('WHAT GOES IN')}</Text>
      <View style={styles.chips}>
        <Chip label={t('All')} active={!on.length} onPress={() => setOn([])} />
        {MONEY_FILTERS.map((f) => (
          <Chip key={f.key} label={t(f.label)} active={on.includes(f.key)} onPress={() => setOn((now) => toggleFilter(now, f.key))} />
        ))}
      </View>

      <Text style={[styles.section, { color: colors.muted }]}>{t('PERIOD')}</Text>
      <View style={styles.chips}>
        {PERIODS.map((p) => (
          <Chip key={p.key} label={t(p.label)} active={choice === p.key} onPress={() => setChoice(p.key)} />
        ))}
        <Chip label={t('Choose dates')} active={choice === 'custom'} onPress={() => setChoice('custom')} />
      </View>
      {choice === 'custom' && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
          <View style={styles.row}>
            <Text style={[styles.label, { color: colors.text }]}>{t('From')}</Text>
            <DateTimePicker value={parseIso(from)} mode="date" display="compact" accentColor={colors.accent} onValueChange={(_, d) => setFrom(isoDate(d))} />
          </View>
          <View style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }]}>
            <Text style={[styles.label, { color: colors.text }]}>{t('To')}</Text>
            <DateTimePicker value={parseIso(to)} mode="date" display="compact" accentColor={colors.accent} onValueChange={(_, d) => setTo(isoDate(d))} />
          </View>
        </View>
      )}
      <Text style={[styles.note, { color: colors.muted }]}>
        {range.start} — {range.end}
      </Text>

      <Text style={[styles.section, { color: colors.muted }]}>{t('LANGUAGE')}</Text>
      <View style={styles.chips}>
        {[...new Set([...mine, lang])].map((code) => (
          <Chip key={code} label={info(code)?.native ?? code} active={lang === code} onPress={() => setLang(code)} />
        ))}
        <Chip label={`🔍 ${t('Other language…')}`} active={false} onPress={() => setPicking(true)} />
      </View>
      {lang !== 'en' && !['es', 'pt', 'ru', 'uk'].includes(lang) && (
        <Text style={[styles.note, { color: colors.muted }]}>
          {t('The first report in a new language takes a little longer: the AI translates its words once.')}
        </Text>
      )}
      <LanguagePicker
        visible={picking}
        all={all}
        mine={mine}
        value={lang}
        onPick={(code) => {
          setLang(code);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
      />

      <Text style={[styles.section, { color: colors.muted }]}>{t('FILE')}</Text>
      {FORMATS.map((f) => (
        <View key={f.key} style={{ gap: 2 }}>
          <BigButton
            kind={f.key === 'pdf' ? 'main' : 'second'}
            title={f.label}
            onPress={() => make(f.key)}
            busy={making === f.key}
            disabled={(!!making && making !== f.key) || (f.key === 'pdf' && !pdfOk)}
          />
          <Text style={[styles.hint, { color: colors.muted }]}>
            {f.key === 'pdf' && !pdfOk ? t('PDF in this language is not ready yet: use Excel or CSV.') : t(f.hint)}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: 8 },
  title: { flex: 1, fontSize: 24, fontWeight: '800' },
  cancel: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 16, height: 36, justifyContent: 'center', marginTop: 2 },
  cancelText: { fontSize: 15, fontWeight: '700' },
  note: { fontSize: 14 },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginTop: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  label: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 12, textAlign: 'center' },
});
