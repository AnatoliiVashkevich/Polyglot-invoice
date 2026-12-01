// WEB VERSION (web/, owner 2026-11-29). Calendar · Clients · Money · Settings:
//   phone width → a bar at the bottom, like the iPhone app;  computer width → a menu on the left (lib/layout.ts).
// (The iPhone app uses the iPhone's own tab bar, NativeTabs; the browser gets this one.)
import { usePathname } from 'expo-router';
import { TabList, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDesktop } from '@/components/use-desktop';
import { t } from '@/i18n';
import { PAGE_MAX, SIDEBAR_WIDTH } from '@/lib/layout';
import { radius, useColors } from '@/theme';

const TABS = [
  { name: 'index', href: '/', icon: '📅', label: 'Calendar' },
  { name: 'clients', href: '/clients', icon: '👥', label: 'Clients' },
  { name: 'money', href: '/money', icon: '💲', label: 'Money' },
  { name: 'settings', href: '/settings', icon: '⚙️', label: 'Settings' },
] as const;

type ButtonProps = TabTriggerSlotProps & { icon: string; label: string; desktop: boolean };

function TabButton({ icon, label, desktop, isFocused, ...props }: ButtonProps) {
  const colors = useColors();
  return (
    <Pressable
      {...(props as PressableProps)} // the library types its ref as the View class, not an instance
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
  const path = usePathname();
  const wide = path === '/' || path === '/money'; // Calendar and Money use the whole width (two columns); Clients, Settings: a centered column
  const list = (
    <TabList
      style={
        desktop
          ? [styles.sideBar, { width: SIDEBAR_WIDTH, borderRightColor: colors.line }]
          : [styles.bottomBar, { paddingBottom: insets.bottom, borderTopColor: colors.line, backgroundColor: colors.card }]
      }>
      {desktop && <Text style={[styles.brandText, { color: colors.accent }]}>Polyglot Invoice</Text>}
      {TABS.map((tab) => (
        <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
          <TabButton icon={tab.icon} label={t(tab.label)} desktop={desktop} />
        </TabTrigger>
      ))}
    </TabList>
  );
  return (
    <Tabs style={{ flex: 1, flexDirection: desktop ? 'row' : 'column', backgroundColor: colors.bg }}>
      {desktop && list}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <TabSlot style={{ flex: 1, width: '100%', maxWidth: desktop && !wide ? PAGE_MAX : undefined }} />
      </View>
      {!desktop && list}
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
