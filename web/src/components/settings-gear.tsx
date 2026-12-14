// ⚙️ Settings at the top right of every tab (owner, 2026-12-14: "Кнопка Settings, вот эта вот шестеренка. Пусть она
// отображается на всех экранах у нас в том углу"; before, only the Calendar had it).
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { t } from '@/i18n';

export function SettingsGear() {
  return (
    <Pressable onPress={() => router.push('/settings')} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Settings')} style={styles.gear}>
      <Text style={styles.text}>⚙️</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  gear: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 22 },
});
