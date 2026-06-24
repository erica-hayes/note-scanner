import { PartialBlock } from '@blocknote/core';
import { OCRResult, StructuredNote } from '../../shared/models/note.models';

export interface BlockNoteMapper {
  fromOCRResult(input: OCRResult, titleHint?: string): StructuredNote;
  toBlockNoteBlocks(input: StructuredNote): PartialBlock[];
  fromBlockNoteBlocks(blocks: unknown[]): StructuredNote;
  normalizeBlockNoteBlocks(blocks: PartialBlock[]): PartialBlock[];
}
