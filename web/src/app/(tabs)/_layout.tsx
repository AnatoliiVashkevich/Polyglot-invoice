// The four screens (docs/SPEC.md §3): Calendar · Clients · Money · Expenses. Settings: the ⚙️ at the top of the
// Calendar. Phone width → a bar at the bottom; computer width → a menu on the left (lib/layout.ts).
// While the phone's keyboard is open (the search in Clients), the bar at the bottom hides: the app is then drawn
// above the keyboard (use-keyboard-room.ts), and the bar would sit on it, taking the room for the list.
// A tab opened from another one starts from its first look: the top, the default filters (lib/tab-opening.ts).
import { TabList, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDesktop } from '@/components/use-desktop';
import { useKeyboardOpen } from '@/components/use-keyboard-room';
import { t } from '@/i18n';
import { PAGE_MAX, SIDEBAR_WIDTH } from '@/lib/layout';
import { openTab } from '@/lib/tab-opening';
import { radius, useColors } from '@/theme';

const TABS = [
  { name: 'index', href: '/', icon: '📅', label: 'Calendar' },
  { name: 'clients', href: '/clients', icon: '👥', label: 'Clients' },
  { name: 'money', href: '/money', icon: '💲', label: 'Money' },
  { name: 'expenses', href: '/expenses', icon: '🧾', label: 'Expenses' },
] as const;

type ButtonProps = TabTriggerSlotProps & { icon: string; label: string; desktop: boolean; onOpen: () => void };

function TabButton({ icon, label, desktop, isFocused, onOpen, onPress, ...props }: ButtonProps) {
  const colors = useColors();
  return (
    <Pressable
      {...(props as PressableProps)} // the library types its ref as the View class, not an instance
      onPress={(e) => {
        if (!isFocused) onOpen(); // from another tab: it starts from its first look
        onPress?.(e);
      }}
      accessibilityRole="tab"
      style={({ hovered }: { hovered?: boolean }) => [
        desktop ? styles.side : styles.bottom,
        desktop && { backgroundColor: isFocused ? colors.card : hovered ? colors.line : 'transparent' },
      ]}>
      <Text style={desktop ? styles.sideIcon : styles.bottomIcon}>{icon}</Text>
      <Text
        numberOfLines={1}
        style={[desktop ? styles.sideLabel : styles.bottomLabel, { color: isFocused ? colors.accent : desktop ? colors.text : colors.muted }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function TabsLayout() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  const keyboard = useKeyboardOpen(); // a phone with its keyboard open (not a date's picker, not a computer)
  const list = (
    <TabList
      style={
        desktop
          ? [styles.sideBar, { width: SIDEBAR_WIDTH, borderRightColor: colors.line }]
          : [styles.bottomBar, { paddingBottom: insets.bottom, borderTopColor: colors.line, backgroundColor: colors.card }]
      }>
      {desktop && <Text style={[styles.brandText, { color: colors.accent }]}>{t('Handyman’s Notebook')}</Text>}
      {TABS.map((tab) => (
        <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
          <TabButton icon={tab.icon} label={t(tab.label)} desktop={desktop} onOpen={() => openTab(tab.name)} />
        </TabTrigger>
      ))}
    </TabList>
  );
  return (
    <Tabs style={{ flex: 1, flexDirection: desktop ? 'row' : 'column', backgroundColor: colors.bg }}>
      {desktop && list}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <TabSlot style={{ flex: 1, width: '100%', maxWidth: desktop ? PAGE_MAX : undefined }} />
      </View>
      {!desktop && !keyboard && list}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  // computer: the menu on the left
  sideBar: { flexDirection: 'column', justifyContent: 'flex-start', alignItems: 'stretch', gap: 4, padding: 12, borderRightWidth: StyleSheet.hairlineWidth },
  brandText: { fontSize: 18, fontWeight: '800', paddingHorizontal: 12, paddingTop: 8, paddingBottom: 16 },
  side: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 44, paddingHorizontal: 12, borderRadius: radius.md },
  sideIcon: { fontSize: 18 },
  sideLabel: { fontSize: 16, fontWeight: '700' },
  // phone: the bar at the bottom
  bottomBar: { flexDirection: 'row', justifyContent: 'space-around', borderTopWidth: StyleSheet.hairlineWidth },
  bottom: { flex: 1, height: 52, alignItems: 'center', justifyContent: 'center', gap: 2 },
  bottomIcon: { fontSize: 20 },
  bottomLabel: { fontSize: 11, fontWeight: '600' },
});
