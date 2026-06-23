import { PartialBlock } from '@blocknote/core';

export type NoteCategory = 'task' | 'idea' | 'project' | 'general';

export interface Rectangle {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextBlock {
  id: string;
  text: string;
  confidence: number;
  coordinates: Rectangle;
  lineNumber: number;
}

export interface TaskItem {
  id: string;
  text: string;
  completed: boolean;
  confidence: number;
  coordinates?: Rectangle;
  sourceSymbol?: string;
}

export interface CorrectedTextEntry {
  originalText: string;
  correctedText: string;
  confidence: number;
}

export interface StructuredNode {
  id: string;
  kind: 'heading' | 'paragraph' | 'bullet' | 'task' | 'section';
  text: string;
  level: number;
  lineNumber: number;
  confidence: number;
  category: NoteCategory;
  completed?: boolean;
  coordinates?: Rectangle;
  children: StructuredNode[];
}

export interface OCRResult {
  text: string;
  confidence?: number;
  rawLayout?: unknown;
  checkboxes?: TaskItem[];
  hierarchy?: StructuredNode[];
  textBlocks?: TextBlock[];
  correctedEntries?: CorrectedTextEntry[];
  classification?: NoteCategory;
  provider?: string;
  sourceImageUrl?: string;
  extractedAt?: string;
}

export interface StructuredNote {
  title?: string;
  classification?: NoteCategory;
  source: {
    provider: string;
    imageUrl: string;
    extractedAt: string;
  };
  nodes: StructuredNode[];
  sections: Array<{
    heading?: string;
    items: Array<{ text: string; checked?: boolean; children?: Array<{ text: string }>; category?: NoteCategory }>;
  }>;
  tags?: string[];
  audit?: {
    corrections: CorrectedTextEntry[];
    rawText: string;
    correctedText: string;
  };
}

export interface NoteRecord {
  id: string;
  userId: string;
  title: string;
  contentJson: unknown[];
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface NoteImageRecord {
  id: string;
  noteId: string;
  storagePath: string;
  publicUrl: string;
  mimeType: string;
  createdAt: string;
}

export interface NewNoteInput {
  title: string;
  contentJson?: unknown[];
  metadata?: Record<string, unknown>;
}

export type ProcessingStage =
  | 'uploading'
  | 'processing-image'
  | 'extracting-text'
  | 'understanding-structure'
  | 'building-note'
  | 'ready'
  | 'failed';

export interface ProcessingRunRecord {
  id: string;
  noteId: string;
  userId: string;
  provider: string;
  status: ProcessingStage;
  inputImageUrl: string;
  errorMessage?: string;
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NewProcessingRunInput {
  noteId: string;
  provider: string;
  inputImageUrl: string;
  status?: ProcessingStage;
}

export interface OcrResultRecord {
  id: string;
  runId: string;
  noteId: string;
  provider: string;
  rawOutput: unknown;
  correctedOutput: unknown;
  extractedText: string;
  confidence: number;
  version: number;
  createdAt: string;
}

export interface NewOcrResultInput {
  runId: string;
  noteId: string;
  provider: string;
  rawOutput: unknown;
  correctedOutput: unknown;
  extractedText: string;
  confidence: number;
  version: number;
}

export interface DocumentStructureRecord {
  id: string;
  runId: string;
  noteId: string;
  structuredOutput: unknown;
  blocknoteJson: unknown[];
  version: number;
  createdAt: string;
}

export interface NewDocumentStructureInput {
  runId: string;
  noteId: string;
  structuredOutput: unknown;
  blocknoteJson: unknown[];
  version: number;
}

export type BlockNoteDocument = PartialBlock[];
