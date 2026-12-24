import { useEffect, useState } from 'react';

/**
 * Keeps something fixed to the bottom of the window above an on-screen keyboard.
 * Phones slide the keyboard over the page without telling the page's own layout,
 * so this returns the styles that fit it into what's left. Undefined with no keyboard.
 */
export function useVisibleArea(active: boolean): React.CSSProperties | undefined {
  const [style, setStyle] = useState<React.CSSProperties>();

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;

    const update = () => {
      const covered = window.innerHeight - viewport.height * viewport.scale;
      // Browser toolbars take a little off too. Only a keyboard takes this much.
      const hasKeyboard = covered > 120;
      setStyle(
        hasKeyboard
          ? {
              top: 'auto',
              bottom: Math.max(0, window.innerHeight - viewport.offsetTop - viewport.height),
              height: viewport.height - 8,
            }
          : undefined,
      );
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      setStyle(undefined);
    };
  }, [active]);

  return style;
}
