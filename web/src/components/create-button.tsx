// The orange ＋ floating above the tab bar, and its menu: "New invoice" big and first, then Estimate · Task · Expense.
// On the Clients tab (main="client") the big first option is "New client", and Invoice joins the smaller ones.
// Last, one wide line: 📦 Product or service → My products and services (owner, 2026-11-22).
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Modal } from '@/components/web-modal';
import { SheetHandle, useSheetDrag } from '@/components/sheet-drag';

import { t } from '@/i18n';
import { radius, useColors } from '@/theme';

export type CreateKind = 'invoice' | 'estimate' | 'task' | 'note' | 'expense' | 'client';

const SMALL: Record<CreateKind, [string, string]> = {
  invoice: ['💵', 'Invoice'],
  estimate: ['📋', 'Estimate'],
  task: ['☑️', 'Task'],
  expense: ['🧾', 'Expense'],
  client: ['👤', 'Client'],
  note: ['📝', 'Note'],
};

// web: the tab bar is below the page (not over it, like the iPhone's), so the ＋ only keeps a small gap

export function CreateButton({
  onCreate,
  clientId,
  main = 'invoice',
}: {
  onCreate?: (kind: CreateKind) => void;
  clientId?: string;
  main?: 'invoice' | 'client';
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const drag = useSheetDrag(() => setOpen(false), open);

  const choose = (kind: CreateKind) => {
    setOpen(false);
    if (onCreate) onCreate(kind);
    else if (kind === 'client') router.push('/edit-client');
    else if (kind === 'note') router.push('/new-note');
    else if (kind === 'invoice') router.push({ pathname: '/new-invoice', params: clientId ? { client: clientId } : {} });
    else if (kind === 'estimate') router.push({ pathname: '/new-invoice', params: { kind: 'estimate', ...(clientId ? { client: clientId } : {}) } });
    else if (kind === 'task') router.push({ pathname: '/new-task', params: clientId ? { client: clientId } : {} });
    else if (kind === 'expense') router.push({ pathname: '/expense', params: clientId ? { client: clientId } : {} });
  };

  return (
    <>
      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          setOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={t('Create')}
        style={({ pressed }) => [
          styles.fab,
          { backgroundColor: colors.accent, bottom: insets.bottom + 20, transform: [{ scale: pressed ? 0.94 : 1 }] },
        ]}>
        <Text style={[styles.plus, { color: colors.onAccent }]}>＋</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={[styles.backdrop, { backgroundColor: colors.backdrop }]} onPress={() => setOpen(false)} />
        <Animated.View style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + 16 }, drag.style]}>
          <SheetHandle drag={drag} />
          <Pressable
            onPress={() => choose(main)}
            style={({ pressed }) => [styles.main, { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1 }]}>
            <Text style={styles.mainIcon}>{main === 'client' ? '👤' : '💵'}</Text>
            <Text style={[styles.mainText, { color: colors.onAccent }]}>{main === 'client' ? t('New client') : t('New invoice')}</Text>
          </Pressable>
          <View style={styles.others}>
            {(main === 'client'
              ? (['invoice', 'estimate', 'task', 'expense'] as const)
              : (['estimate', 'task', 'note', 'expense'] as const)
            ).map((kind) => [kind, ...SMALL[kind]] as const).map(([kind, icon, label]) => (
              <Pressable
                key={kind}
                onPress={() => choose(kind)}
                style={({ pressed }) => [
                  styles.other,
                  { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.bg },
                ]}>
                <Text style={styles.otherIcon}>{icon}</Text>
                <Text style={[styles.otherText, { color: colors.text }]}>{t(label)}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            onPress={() => {
              setOpen(false);
              router.push('/catalog');
            }}
            style={({ pressed }) => [styles.wide, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.bg }]}>
            <Text style={styles.otherIcon}>📦</Text>
            <Text style={[styles.otherText, { color: colors.text }]}>{t('Product or service')}</Text>
          </Pressable>
        </Animated.View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    alignSelf: 'center',
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#F26B1D',
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  plus: { fontSize: 32, fontWeight: '600', marginTop: -2 },
  backdrop: { ...StyleSheet.absoluteFill },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: radius.lg + 6,
    borderTopRightRadius: radius.lg + 6,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 12,
  },
  main: {
    height: 64,
    borderRadius: radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  mainIcon: { fontSize: 24 },
  mainText: { fontSize: 19, fontWeight: '800' },
  others: { flexDirection: 'row', gap: 10 },
  other: { flex: 1, height: 74, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  wide: { height: 52, borderRadius: radius.md, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  otherIcon: { fontSize: 22 },
  otherText: { fontSize: 14, fontWeight: '600' },
});
