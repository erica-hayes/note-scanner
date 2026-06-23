import {
  DocumentStructureRecord,
  NewDocumentStructureInput,
  NewNoteInput,
  NewOcrResultInput,
  NewProcessingRunInput,
  NoteImageRecord,
  NoteRecord,
  OcrResultRecord,
  ProcessingRunRecord,
  ProcessingStage
} from '../../shared/models/note.models';

export interface NoteStorage {
  getRecentNotes(limit?: number): Promise<NoteRecord[]>;
  searchNotes(query: string): Promise<NoteRecord[]>;
  getNoteById(noteId: string): Promise<NoteRecord | null>;
  createNote(input: NewNoteInput): Promise<NoteRecord>;
  updateNoteContent(noteId: string, title: string, contentJson: unknown[]): Promise<void>;
  uploadNoteImage(noteId: string, file: File): Promise<NoteImageRecord>;
  getPrimaryImage(noteId: string): Promise<NoteImageRecord | null>;
  createProcessingRun(input: NewProcessingRunInput): Promise<ProcessingRunRecord>;
  updateProcessingRunStatus(runId: string, status: ProcessingStage, errorMessage?: string): Promise<void>;
  getLatestProcessingRun(noteId: string): Promise<ProcessingRunRecord | null>;
  saveOcrResult(input: NewOcrResultInput): Promise<OcrResultRecord>;
  saveDocumentStructure(input: NewDocumentStructureInput): Promise<DocumentStructureRecord>;
}
