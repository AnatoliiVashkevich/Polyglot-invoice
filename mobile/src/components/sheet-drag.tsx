// Every bottom window with a handle closes by pulling it down (owner, 2026-11-22; the app standard §2b).
// const drag = useSheetDrag(onClose, visible) → put drag.style on the window and <SheetHandle drag={drag} /> on top.
import { useEffect, useMemo, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View, type GestureResponderHandlers } from 'react-native';

import { isPullDown, shouldClose } from '@/lib/swipe-close';
import { useColors } from '@/theme';

export type SheetDrag = { style: { transform: { translateY: Animated.Value }[] }; handlers: GestureResponderHandlers };

export function useSheetDrag(onClose: () => void, visible = true): SheetDrag {
  const [y] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (visible) y.setValue(0); // opened again: back in place
  }, [visible, y]);
  const handlers = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, g) => isPullDown(g.dx, g.dy),
        onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          if (shouldClose(g.dy, g.vy)) Animated.timing(y, { toValue: 900, duration: 160, useNativeDriver: true }).start(() => onClose());
          else Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
        },
        onPanResponderTerminate: () => Animated.spring(y, { toValue: 0, useNativeDriver: true }).start(),
      }).panHandlers,
    [onClose, y],
  );
  return { style: { transform: [{ translateY: y }] }, handlers };
}

/** The grab handle with a wide area to pull. */
export function SheetHandle({ drag }: { drag: SheetDrag }) {
  const colors = useColors();
  return (
    <View {...drag.handlers} style={styles.area} accessibilityLabel="Pull down to close">
      <View style={[styles.bar, { backgroundColor: colors.line }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  area: { alignSelf: 'stretch', alignItems: 'center', paddingTop: 2, paddingBottom: 10, marginTop: -4 },
  bar: { width: 40, height: 5, borderRadius: 3 },
});
