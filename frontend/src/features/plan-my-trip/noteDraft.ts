/**
 * Text typed in a note box and not yet added. It is added when the traveller
 * leaves the box, the day or the tab, or presses Save.
 */

/**
 * The note to hold now, or null when nothing changed. An emptied box gives ''
 * (remove the note); an empty box with no note gives null.
 */
export function typedNote(draft: string | null, saved: string): string | null {
  const text = draft?.trim();
  return text !== undefined && text !== saved.trim() ? text : null;
}

/**
 * One box's typed text. `add` writes to the day or plan the box was made for,
 * so text never lands on the day shown next.
 */
export function createNoteDraft() {
  let draft: string | null = null;
  // The note the box showed when typing started.
  let shown = '';
  return {
    type(text: string, saved: string) {
      if (draft === null) shown = saved;
      draft = text;
    },
    clear() {
      draft = null;
    },
    /**
     * True when there was a change to hand over. The typed text is dropped
     * either way, so it can never act on a note that arrives later.
     */
    flush(saved: string, add: (text: string) => void): boolean {
      const typed = draft;
      draft = null;
      const text = typedNote(typed, saved);
      // Emptying removes only the note that was shown in this box.
      if (text === null || (text === '' && shown !== saved)) return false;
      add(text);
      return true;
    },
  };
}
