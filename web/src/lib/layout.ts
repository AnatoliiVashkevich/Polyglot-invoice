// The web version (web/, owner 2026-11-29): one site, two looks, chosen by the window's width.
//   narrow (a phone, or a small window) → like the iPhone app: tabs at the bottom, full-screen pages
//   wide (a computer)                   → a menu on the left, the calendar beside the day's list, pages in a centered column
// No "@/" imports: tested with plain Node.

export const DESKTOP_MIN = 900; // px: from this width on, the computer look
export const SIDEBAR_WIDTH = 232;
export const CALENDAR_PANE = 440; // the month grid's column on a computer
export const PAGE_MAX = 760; // forms and job pages: a centered column, not stretched across the screen

export const isDesktop = (width: number) => width >= DESKTOP_MIN;
