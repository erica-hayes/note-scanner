import { InjectionToken } from '@angular/core';
import { NoteProcessor } from '../../services/ai/note-processor.interface';
import { BlockNoteMapper } from '../../services/notes/blocknote-mapper.interface';
import { OCRProvider } from '../../services/ocr/ocr-provider.interface';
import { NoteStorage } from '../../services/storage/note-storage.interface';

export const OCR_PROVIDER = new InjectionToken<OCRProvider>('OCR_PROVIDER');
export const NOTE_PROCESSOR = new InjectionToken<NoteProcessor>('NOTE_PROCESSOR');
export const NOTE_STORAGE = new InjectionToken<NoteStorage>('NOTE_STORAGE');
export const BLOCKNOTE_MAPPER = new InjectionToken<BlockNoteMapper>('BLOCKNOTE_MAPPER');
