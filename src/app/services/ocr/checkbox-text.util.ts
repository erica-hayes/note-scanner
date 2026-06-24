/** Matches common handwritten / OCR checkbox symbols at the start of a line. */
export const CHECKBOX_PREFIX_PATTERN =
  /^(?:\s*)(?:\[\s\]|\[x\]|\(\s\)|\(x\)|□|☐|☑|✓|✔|▢|▫|◻)\s*/i;

const CHECKED_PREFIX_PATTERN = /^(?:\s*)(?:\[x\]|\(x\)|☑|✓|✔)\s*/i;

export interface ParsedCheckboxLine {
  text: string;
  completed: boolean;
  symbol: string;
}

export function parseCheckboxLine(text: string): ParsedCheckboxLine | null {
  const match = text.match(CHECKBOX_PREFIX_PATTERN);
  if (!match) {
    return null;
  }

  const stripped = text.replace(CHECKBOX_PREFIX_PATTERN, '').trim();
  if (!stripped) {
    return null;
  }

  return {
    text: stripped,
    completed: CHECKED_PREFIX_PATTERN.test(text),
    symbol: match[0].trim() || '□'
  };
}

export function isCheckboxLine(text: string): boolean {
  return parseCheckboxLine(text) !== null;
}
