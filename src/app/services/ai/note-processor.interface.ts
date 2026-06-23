import { OCRResult, StructuredNote } from '../../shared/models/note.models';

export interface NoteProcessor {
  readonly processorName: string;
  spellCorrect(input: OCRResult): Promise<OCRResult>;
  expandShorthand(input: OCRResult): Promise<OCRResult>;
  cleanupAndCategorize(input: OCRResult): Promise<StructuredNote>;
}
