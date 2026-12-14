// The app's colors. The money marks' colors are shared by the calendar bars, the rows and the buttons.
import { useColorScheme } from 'react-native';

import type { MoneyLook } from '@/lib/entry-rules';

const light = {
  bg: '#F5F5F8',
  card: '#FFFFFF',
  text: '#14161F',
  muted: '#6B7085',
  faint: '#B4B7C6',
  line: '#E4E5EC',
  // WEB VERSION (owner, 2026-12-01: "the fields don't stand out"): fields are bright white with a clear border,
  // and a line's card is a light grey panel around them
  field: '#FFFFFF',
  fieldLine: '#A9ADBF',
  panel: '#ECEEF4',
  accent: '#F26B1D', // orange: today, the ＋ button, the main action
  onAccent: '#FFFFFF',
  chosen: '#FFF1E8', // the chosen day in the calendar's list: a light orange
  selected: '#14161F', // the selected day's circle
  onSelected: '#FFFFFF',
  backdrop: 'rgba(12, 14, 24, 0.35)',
};

const dark: typeof light = {
  bg: '#0B0C12',
  card: '#171923',
  text: '#F1F2F7',
  muted: '#9A9FB4',
  faint: '#4A4E63',
  line: '#262938',
  field: '#232636',
  fieldLine: '#565B73',
  panel: '#12141C',
  accent: '#FF7A2E',
  onAccent: '#FFFFFF',
  chosen: '#2E1D12',
  selected: '#F1F2F7',
  onSelected: '#0B0C12',
  backdrop: 'rgba(0, 0, 0, 0.55)',
};

export type Colors = typeof light;

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}

/** The color of each money mark (lib/entry-rules.ts moneyLook). */
export const lookColors: Record<MoneyLook, string> = {
  none: '#3B82F6', // blue: planned, nothing about money yet
  past: '#94A3B8', // grey: the day passed, nothing marked ("Were you there?")
  waiting: '#F59E0B', // amber: waiting for the money
  late: '#EF4444', // red: a debt, the due date passed
  paid: '#10B981', // green: paid
  free: '#64748B', // slate: closed, no charge
};

export const RED = '#EF4444';
export const GREEN = '#10B981';
export const SOFT_YELLOW = '#FEF3C7'; // the "Were you there?" banner
export const SOFT_RED = '#FEE2E2'; // the "Debt" banner

export const radius = { sm: 8, md: 12, lg: 18, pill: 999 } as const;
