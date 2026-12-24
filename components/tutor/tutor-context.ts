import { createContext } from 'react';

interface TutorControls {
  open: boolean;
  /** Something happened while the panel was closed */
  unread: boolean;
  /** The panel's id, for the buttons that open it */
  panelId: string;
  /** Opens or closes the panel. Focus goes back to the button that was pressed. */
  toggle: (button: HTMLElement) => void;
  /** Opens the panel and asks something straight away */
  ask: (question: string) => void;
}

/** Null where there's no tutor, as in the demo lesson */
export const TutorContext = createContext<TutorControls | null>(null);
