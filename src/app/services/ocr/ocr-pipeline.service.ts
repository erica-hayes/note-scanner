import { Inject, Injectable } from '@angular/core';
import { BLOCKNOTE_MAPPER, NOTE_STORAGE, OCR_PROVIDER } from '../../core/config/injection-tokens';
import { BlockNoteMapper } from '../notes/blocknote-mapper.interface';
import { TextCorrectionService } from '../ai/text-correction.service';
import {
  OCRResult,
  ProcessingStage,
  StructuredNode,
  StructuredNote,
  TaskItem,
  TextBlock
} from '../../shared/models/note.models';
import { NoteStorage } from '../storage/note-storage.interface';
import { CheckboxDetectorService } from './checkbox-detector.service';
import { DocumentStructureDetectorService } from './document-structure-detector.service';
import { ImagePreprocessingService } from './image-preprocessing.service';
import { LayoutAnalysisService } from './layout-analysis.service';
import { OCRProvider } from './ocr-provider.interface';

export interface PipelineProgress {
  stage: ProcessingStage;
  message: string;
}

export interface ProcessImageOptions {
  titleHint?: string;
  enableCorrection?: boolean;
  onProgress?: (progress: PipelineProgress) => void;
}

export interface ProcessImageOutput {
  runId: string;
  ocrResult: OCRResult;
  structuredNote: StructuredNote;
  structuredNodes: StructuredNode[];
  blockNoteJson: unknown[];
}

@Injectable({ providedIn: 'root' })
export class OcrPipelineService {
  constructor(
    @Inject(OCR_PROVIDER) private readonly ocrProvider: OCRProvider,
    @Inject(BLOCKNOTE_MAPPER) private readonly blockNoteMapper: BlockNoteMapper,
    @Inject(NOTE_STORAGE) private readonly noteStorage: NoteStorage,
    private readonly preprocessingService: ImagePreprocessingService,
    private readonly layoutAnalysisService: LayoutAnalysisService,
    private readonly checkboxDetector: CheckboxDetectorService,
    private readonly documentStructureDetector: DocumentStructureDetectorService,
    private readonly textCorrectionService: TextCorrectionService
  ) {}

  public async processImageToBlockNote(noteId: string, imageUrl: string, options: ProcessImageOptions = {}): Promise<ProcessImageOutput> {
    const emit = (stage: ProcessingStage, message: string): void => {
      options.onProgress?.({ stage, message });
    };

    const run = await this.noteStorage.createProcessingRun({
      noteId,
      provider: this.ocrProvider.providerName,
      inputImageUrl: 'local-only',
      status: 'processing-image'
    });

    try {
      emit('processing-image', 'Processing image');

      const preprocessedImage = await this.preprocessingService.preprocess(imageUrl);

      emit('extracting-text', 'Extracting text');
      await this.noteStorage.updateProcessingRunStatus(run.id, 'extracting-text');

      const rawTextResult = await this.ocrProvider.extractText(preprocessedImage);
      const rawLayoutBlocks = await this.ocrProvider.extractLayout(preprocessedImage);
      const providerTasks = await this.ocrProvider.detectCheckboxes(preprocessedImage);

      const normalizedBlocks = this.layoutAnalysisService.normalize(rawLayoutBlocks);
      const detectedTasks = this.checkboxDetector.detect(normalizedBlocks, providerTasks);

      const baseResult: OCRResult = {
        ...rawTextResult,
        textBlocks: normalizedBlocks,
        checkboxes: detectedTasks,
        provider: this.ocrProvider.providerName,
        sourceImageUrl: imageUrl,
        extractedAt: new Date().toISOString(),
        rawLayout: {
          extractedText: rawTextResult,
          blocks: rawLayoutBlocks,
          providerTasks
        }
      };

      const correctedResult = this.textCorrectionService.correct(baseResult, options.enableCorrection !== false);

      emit('understanding-structure', 'Understanding structure');
      await this.noteStorage.updateProcessingRunStatus(run.id, 'understanding-structure');

      const providerHierarchy = await this.ocrProvider.detectHierarchy(preprocessedImage);
      const detectedStructure = this.documentStructureDetector.detect(
        correctedResult.textBlocks ?? [],
        correctedResult.checkboxes ?? []
      );

      const structuredNodes = providerHierarchy.length ? providerHierarchy : detectedStructure.nodes;
      const ocrResult: OCRResult = {
        ...correctedResult,
        hierarchy: structuredNodes,
        classification: detectedStructure.classification
      };

      emit('building-note', 'Building note');
      await this.noteStorage.updateProcessingRunStatus(run.id, 'building-note');

      const structuredNote = this.blockNoteMapper.fromOCRResult(ocrResult, options.titleHint);
      const blockNoteJson = this.blockNoteMapper.toBlockNoteBlocks(structuredNote) as unknown[];

      await this.noteStorage.saveOcrResult({
        runId: run.id,
        noteId,
        provider: this.ocrProvider.providerName,
        rawOutput: this.sanitizeForPersistence(baseResult),
        correctedOutput: this.sanitizeForPersistence(ocrResult),
        extractedText: ocrResult.text,
        confidence: ocrResult.confidence ?? 0,
        version: 1
      });

      await this.noteStorage.saveDocumentStructure({
        runId: run.id,
        noteId,
        structuredOutput: {
          classification: structuredNote.classification,
          nodes: structuredNote.nodes,
          sections: structuredNote.sections,
          audit: structuredNote.audit
        },
        blocknoteJson: blockNoteJson,
        version: 1
      });

      await this.noteStorage.updateProcessingRunStatus(run.id, 'ready');
      emit('ready', 'Ready');

      return {
        runId: run.id,
        ocrResult,
        structuredNote,
        structuredNodes,
        blockNoteJson
      };
    } catch (error) {
      await this.noteStorage.updateProcessingRunStatus(
        run.id,
        'failed',
        error instanceof Error ? error.message : 'Processing failed'
      );

      emit('failed', 'Processing failed');
      throw error;
    }
  }

  private sanitizeForPersistence<T>(value: T): T {
    const imageKeys = new Set(['sourceImageUrl', 'inputImageUrl', 'imageUrl', 'publicUrl', 'storagePath']);

    if (Array.isArray(value)) {
      return value.map((entry) => this.sanitizeForPersistence(entry)) as T;
    }

    if (value && typeof value === 'object') {
      const output: Record<string, unknown> = {};

      for (const [key, nestedValue] of Object.entries(value as Record<string, unknown>)) {
        if (imageKeys.has(key)) {
          continue;
        }

        output[key] = this.sanitizeForPersistence(nestedValue);
      }

      return output as T;
    }

    return value;
  }
}
