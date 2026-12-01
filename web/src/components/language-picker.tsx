// A long list of languages with a search box (owner, 2026-11-21): "Your languages" on top, then all A–Z, like the
// iPhone's Settings → Language. Each row: the English name and the language's own name.
import { useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Modal } from '@/components/web-modal';
import { t } from '@/i18n';
import { languageSections, type LanguageInfo } from '@/lib/language-list';
import { radius, useColors } from '@/theme';

export function LanguagePicker(props: {
  visible: boolean;
  all: LanguageInfo[];
  mine: string[];
  value: string;
  onPick: (code: string) => void;
  onClose: () => void;
}) {
  const { visible, all, mine, value, onPick, onClose } = props;
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const sections = useMemo(() => {
    const { top, rest } = languageSections(all, mine, q);
    return [
      ...(top.length ? [{ title: t('Your languages'), data: top }] : []),
      ...(rest.length ? [{ title: t('All languages'), data: rest }] : []),
    ];
  }, [all, mine, q]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: 12 }}>
        <View style={styles.top}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.topBtn, { color: colors.accent }]}>{t('Cancel')}</Text>
          </Pressable>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.topTitle, { color: colors.muted }]}>{t('Language')}</Text>
          <View style={{ width: 84 }} />
        </View>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={t('🔍  Search: French, Français, fr…')}
          placeholderTextColor={colors.faint}
          autoCorrect={false}
          clearButtonMode="while-editing"
          style={[styles.search, { backgroundColor: colors.field, borderColor: colors.fieldLine, color: colors.text }]}
        />
        <SectionList
          sections={sections}
          keyExtractor={(l) => l.code}
          keyboardShouldPersistTaps="handled"
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ padding: 16, gap: 6, paddingBottom: insets.bottom + 24 }}
          renderSectionHeader={({ section }) => <Text style={[styles.section, { color: colors.muted }]}>{section.title.toUpperCase()}</Text>}
          renderItem={({ item: l }) => {
            const on = l.code === value;
            return (
              <Pressable
                onPress={() => {
                  onPick(l.code);
                  setQ('');
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[styles.row, { backgroundColor: colors.card, borderColor: on ? colors.accent : colors.line, borderWidth: on ? 2 : 1 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.name, { color: colors.text }]}>{l.native}</Text>
                  {l.native !== l.name && <Text style={[styles.sub, { color: colors.muted }]}>{l.name}</Text>}
                </View>
                {!l.pdf && <Text style={[styles.sub, { color: colors.muted }]}>{t('Excel / CSV')}</Text>}
                {on && <Text style={[styles.check, { color: colors.accent }]}>✓</Text>}
              </Pressable>
            );
          }}
          ListEmptyComponent={<Text style={[styles.sub, { color: colors.muted, textAlign: 'center' }]}>{t('No language found.')}</Text>}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  topBtn: { fontSize: 17, fontWeight: '600', width: 84 },
  topTitle: { fontSize: 15, fontWeight: '600' },
  search: { marginHorizontal: 16, height: 46, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, fontSize: 17 },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginTop: 8, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.md, paddingHorizontal: 14, minHeight: 52 },
  name: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 13 },
  check: { fontSize: 18, fontWeight: '800' },
});
