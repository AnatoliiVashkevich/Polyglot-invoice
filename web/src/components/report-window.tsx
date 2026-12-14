// 📄 «Создать отчёт», the Money screen's main button (owner, 2026-12-14): "в отчетах… можно доходы, расходы выбрать,
// период. Но не надо вот эти плашки всякие, просто даты, минималистичный интерфейс… форматы… PDF, CSV… Excel", and
// "помимо доходов, расходов… клиентские карточки… всю информацию… График вот этот работы. Со статусами".
// A sheet from the bottom in the app's look: what goes in (ticks), the period (two days you tap: no period buttons),
// and the file: one tap on PDF / Excel / CSV makes it. A computer saves it at once. A phone then shows «Отправить или
// сохранить»: the phone's share window (Mail, Files, Messages…) opens only right from a tap, and the file takes a
// moment to make. The window starts with the Money screen's period.
import { useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DayField } from '@/components/date-field';
import { BigButton } from '@/components/form';
import { SheetHandle, useSheetDrag } from '@/components/sheet-drag';
import { showToast } from '@/components/toast';
import { Modal } from '@/components/web-modal';
import { t } from '@/i18n';
import { makeReport, type ReportFile } from '@/lib/report';
import { FIRST_PARTS, REPORT_FORMATS, REPORT_PARTS, reportProblem, toggled, type ReportFormat, type ReportPart } from '@/lib/report-rules';
import { saveFile } from '@/lib/web-download';
import { shareFile } from '@/lib/web-share';
import { radius, RED, useColors } from '@/theme';

type Props = { visible: boolean; start: string; end: string; desktop: boolean; onClose: () => void };

export function ReportWindow(props: Props) {
  return (
    <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onClose}>
      {props.visible && <Sheet {...props} />}
    </Modal>
  );
}

function Sheet({ start, end, desktop, onClose }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const drag = useSheetDrag(onClose);
  const [on, setOn] = useState<ReportPart[]>(FIRST_PARTS);
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(end);
  const [making, setMaking] = useState<ReportFormat | null>(null);
  const [error, setError] = useState('');
  const [file, setFile] = useState<ReportFile | null>(null); // made, waiting for «Отправить или сохранить» (a phone)
  const problem = reportProblem(on, from, to);

  const make = async (format: ReportFormat) => {
    if (making || problem) return;
    setMaking(format);
    setError('');
    try {
      const made = await makeReport(on, from, to, format);
      setMaking(null);
      if (!desktop) return setFile(made);
      saveFile(made.blob, made.name);
      onClose();
      showToast({ text: t('The report is in your Downloads.') });
    } catch {
      setMaking(null);
      setError(t('Could not make the report. Please try again.'));
    }
  };

  const send = async () => {
    if (!file) return;
    const how = await shareFile(file.blob, file.name, file.type);
    if (how === 'cancelled') return; // closed the share window: the file is still here
    onClose();
    if (how === 'saved') showToast({ text: t('The report is in your Downloads.') });
  };

  return (
    <View style={styles.wrap}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]} onPress={onClose} />
      <Animated.View style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + 16 }, drag.style]}>
        <SheetHandle drag={drag} />
        {file ? (
          <>
            <Text style={[styles.title, { color: colors.text }]}>✓ {t('The report is ready')}</Text>
            <Text style={[styles.note, { color: colors.muted }]}>{file.name}</Text>
            <BigButton title={`📤 ${t('Send or save')}`} onPress={() => void send()} />
            <BigButton kind="quiet" title={t('Close')} onPress={onClose} />
          </>
        ) : (
          <>
            <Text style={[styles.title, { color: colors.text }]}>{t('Report')}</Text>
            <ScrollView style={{ maxHeight: screen.height * 0.68 }} contentContainerStyle={{ gap: 8 }}>
              <Text style={[styles.section, { color: colors.muted }]}>{t('WHAT GOES IN')}</Text>
              {REPORT_PARTS.map((p) => {
                const ticked = on.includes(p.key);
                return (
                  <Pressable
                    key={p.key}
                    onPress={() => setOn((now) => toggled(now, p.key))}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: ticked }}
                    style={({ pressed }) => [styles.row, { borderColor: ticked ? colors.accent : colors.line, backgroundColor: pressed ? colors.line : colors.bg }]}>
                    <View style={[styles.box, ticked ? { backgroundColor: colors.accent, borderColor: colors.accent } : { borderColor: colors.muted }]}>
                      {ticked && <Text style={styles.tick}>✓</Text>}
                    </View>
                    <Text style={[styles.rowTitle, { color: colors.text }]}>{t(p.label)}</Text>
                  </Pressable>
                );
              })}

              <Text style={[styles.section, { color: colors.muted }]}>{t('FOR A PERIOD')}</Text>
              <View style={styles.day}>
                <Text style={[styles.dayLabel, { color: colors.muted }]}>{t('From')}</Text>
                <View style={{ flex: 1 }}>
                  <DayField value={from} onChange={setFrom} withYear label={t('From')} />
                </View>
              </View>
              <View style={styles.day}>
                <Text style={[styles.dayLabel, { color: colors.muted }]}>{t('To')}</Text>
                <View style={{ flex: 1 }}>
                  <DayField value={to} onChange={setTo} withYear label={t('To')} />
                </View>
              </View>

              <Text style={[styles.section, { color: colors.muted }]}>{t('MAKE A FILE')}</Text>
              {!!problem && <Text style={styles.error}>{t(problem)}</Text>}
              <View style={[styles.formats, !!problem && { opacity: 0.4 }]}>
                {REPORT_FORMATS.map((f) => (
                  <View key={f.key} style={{ flex: 1 }}>
                    <BigButton
                      kind="second"
                      title={f.label}
                      onPress={() => void make(f.key)}
                      busy={making === f.key}
                      disabled={!!problem || (!!making && making !== f.key)}
                    />
                  </View>
                ))}
              </View>
              {!!error && <Text style={styles.error}>{error}</Text>}
            </ScrollView>
            <BigButton kind="quiet" title={t('Cancel')} onPress={onClose} />
          </>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: radius.lg + 6, borderTopRightRadius: radius.lg + 6, paddingHorizontal: 16, paddingTop: 10, gap: 10 },
  title: { fontSize: 21, fontWeight: '800' },
  note: { fontSize: 14 },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, minHeight: 50 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { color: '#fff', fontSize: 15, fontWeight: '900', lineHeight: 18 },
  rowTitle: { fontSize: 16, fontWeight: '700' },
  day: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dayLabel: { width: 30, fontSize: 15, fontWeight: '700' },
  formats: { flexDirection: 'row', gap: 8 },
  error: { color: RED, fontSize: 14, fontWeight: '600' },
});
