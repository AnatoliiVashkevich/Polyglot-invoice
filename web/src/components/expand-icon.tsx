// WEB VERSION: the usual "full screen" sign — four corner arrows pointing out — drawn as a picture (not a font
// symbol, which looks different on each computer).
import { createElement } from 'react';

export function ExpandIcon({ size = 20, color = '#FFFFFF' }: { size?: number; color?: string }) {
  const line = { fill: 'none', stroke: color, strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' };
  return createElement(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true },
    createElement('path', { d: 'M4 9V4h5M4 4l6 6', ...line }),
    createElement('path', { d: 'M20 9V4h-5M20 4l-6 6', ...line }),
    createElement('path', { d: 'M4 15v5h5M4 20l6-6', ...line }),
    createElement('path', { d: 'M20 15v5h-5M20 20l-6-6', ...line }),
  );
}
