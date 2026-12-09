// THE APP'S STANDARD "CHOOSE ONE" WINDOW (owner, 2026-11-22): a sheet from the bottom in the app's own look — title,
// big rows to tap, Cancel. Use it for every new "which one?" question instead of the iPhone's grey action sheet.
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Modal } from '@/components/web-modal';
import { SheetHandle, useSheetDrag } from '@/components/sheet-drag';

import { BigButton } from '@/components/form';
import { t } from '@/i18n';
import { radius, useColors } from '@/theme';

/** on: the current choice (a ✓ instead of the arrow), e.g. the entry's status menu. */
export type Choice = { key: string; icon?: string; title: string; sub?: string; on?: boolean };

export function ChoiceSheet(props: { visible: boolean; title: string; choices: Choice[]; onPick: (key: string) => void; onClose: () => void }) {
  const { visible, title, choices, onPick, onClose } = props;
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const drag = useSheetDrag(onClose, visible);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.wrap}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]} onPress={onClose} />
        <Animated.View style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + 16 }, drag.style]}>
          <SheetHandle drag={drag} />
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 8 }}>
            {choices.map((c) => (
              <Pressable
                key={c.key}
                onPress={() => onPick(c.key)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.row, { borderColor: c.on ? colors.accent : colors.line, backgroundColor: pressed ? colors.line : colors.bg }]}>
                {!!c.icon && <Text style={styles.icon}>{c.icon}</Text>}
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>{c.title}</Text>
                  {!!c.sub && <Text style={[styles.sub, { color: colors.muted }]}>{c.sub}</Text>}
                </View>
                <Text style={[styles.chevron, { color: c.on ? colors.accent : colors.muted }]}>{c.on ? '✓' : '›'}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <BigButton kind="quiet" title={t('Cancel')} onPress={onClose} />
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: radius.lg + 6, borderTopRightRadius: radius.lg + 6, paddingHorizontal: 16, paddingTop: 10, gap: 10 },
  title: { fontSize: 21, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56 },
  icon: { fontSize: 20 },
  rowTitle: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 14, marginTop: 2 },
  chevron: { fontSize: 24, fontWeight: '600' },
});
