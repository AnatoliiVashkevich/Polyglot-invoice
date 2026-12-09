// WEB VERSION (owner, 2026-11-30): askChoice() opens the app's choose-one window (ChoiceSheet) from anywhere, even
// from code that is not a screen (e.g. sending an invoice), and resolves with the picked key, or null when closed.
// The window is made only while it is asked: the browser draws a newer window on top, so it shows above any window a
// screen has open (e.g. the PDF window), not under it.
import { useEffect, useState } from 'react';

import { ChoiceSheet, type Choice } from '@/components/choice-sheet';

type Ask = { title: string; choices: Choice[]; done: (key: string | null) => void };
let show: ((a: Ask | null) => void) | null = null;

export function askChoice(title: string, choices: Choice[]): Promise<string | null> {
  return new Promise((resolve) => {
    if (!show) return resolve(null);
    show({ title, choices, done: resolve });
  });
}

export function ChoiceHost() {
  const [ask, setAsk] = useState<Ask | null>(null);
  useEffect(() => {
    show = setAsk;
    return () => {
      show = null;
    };
  }, []);
  const finish = (key: string | null) => {
    ask?.done(key);
    setAsk(null);
  };
  if (!ask) return null;
  return <ChoiceSheet visible title={ask.title} choices={ask.choices} onPick={finish} onClose={() => finish(null)} />;
}
