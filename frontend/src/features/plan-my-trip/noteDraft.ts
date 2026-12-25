/**
 * Text typed in a note box and not yet added. It is added when the traveller
 * leaves the box, the day or the tab, or presses Save.
 */

/** The note to add, or null when nothing new was typed. Empty text is ignored. */
export function typedNote(draft: string | null, saved: string): string | null {
  const text = draft?.trim();
  return text && text !== saved.trim() ? text : null;
}

/**
 * One box's typed text. `add` writes to the day or plan the box was made for,
 * so text never lands on the day shown next.
 */
export function createNoteDraft() {
  let draft: string | null = null;
  return {
    type(text: string) {
      draft = text;
    },
    clear() {
      draft = null;
    },
    /** True when there was something to add. */
    flush(saved: string, add: (text: string) => void): boolean {
      const text = typedNote(draft, saved);
      if (text === null) return false;
      draft = null;
      add(text);
      return true;
    },
  };
}
