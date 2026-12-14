// The round buttons over a saved task, estimate or invoice (owner, 2026-12-14): what can be done with it, apart from
// the document itself, like the buttons under a contact on the iPhone. An icon in a circle, its word under it.
// Which ones show: lib/task-actions.ts.
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useColors } from '@/theme';

export type RoundAction = { key: string; icon: string; label: string; onPress: () => void; busy?: boolean };

export function ActionRow({ actions }: { actions: RoundAction[] }) {
  const colors = useColors();
  if (!actions.length) return null;
  return (
    <View style={styles.row}>
      {actions.map((a) => (
        <Pressable key={a.key} onPress={a.onPress} disabled={a.busy} accessibilityRole="button" accessibilityLabel={a.label} style={styles.item}>
          {({ pressed }) => (
            <>
              <View style={[styles.circle, { borderColor: colors.line, backgroundColor: pressed ? colors.line : colors.card }]}>
                {a.busy ? <ActivityIndicator /> : <Text style={styles.icon}>{a.icon}</Text>}
              </View>
              <Text numberOfLines={2} style={[styles.label, { color: colors.accent }]}>
                {a.label}
              </Text>
            </>
          )}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // a phone's width at most: on a computer two buttons stay together, not at the two edges
  row: { flexDirection: 'row', justifyContent: 'space-evenly', width: '100%', maxWidth: 440, alignSelf: 'center' },
  // four fit a narrow phone (320): each takes its share, at most 84
  item: { flex: 1, maxWidth: 84, alignItems: 'center', gap: 6 },
  circle: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  icon: { fontSize: 22 },
  label: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
});
