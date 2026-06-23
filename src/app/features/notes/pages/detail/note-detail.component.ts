import { Component, HostListener, Inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NOTE_STORAGE } from '../../../../core/config/injection-tokens';
import { OcrPipelineService, PipelineProgress } from '../../../../services/ocr/ocr-pipeline.service';
import { NoteStorage } from '../../../../services/storage/note-storage.interface';
import { BlocknoteEditorComponent } from '../../../../shared/components/blocknote-editor/blocknote-editor.component';
import { NoteImageRecord, NoteRecord, ProcessingStage } from '../../../../shared/models/note.models';

@Component({
  selector: 'app-note-detail',
  imports: [FormsModule, BlocknoteEditorComponent],
  templateUrl: './note-detail.component.html',
  styleUrl: './note-detail.component.scss'
})
export class NoteDetailComponent implements OnInit {
  private readonly stageOrder: ProcessingStage[] = [
    'uploading',
    'processing-image',
    'extracting-text',
    'understanding-structure',
    'building-note',
    'ready'
  ];

  protected note: NoteRecord | null = null;
  protected noteImage: NoteImageRecord | null = null;
  protected draftBlocks: unknown[] = [];
  protected saveStatus = '';
  protected processingError = '';
  protected processingStage: ProcessingStage = 'uploading';
  protected isProcessing = false;
  protected showScanModal = false;
  private lastValidStage: ProcessingStage = 'uploading';
  private readonly inProgressStages: ProcessingStage[] = [
    'uploading',
    'processing-image',
    'extracting-text',
    'understanding-structure',
    'building-note'
  ];

  constructor(
    @Inject(NOTE_STORAGE) private readonly noteStorage: NoteStorage,
    private readonly route: ActivatedRoute,
    private readonly ocrPipeline: OcrPipelineService
  ) {}

  public async ngOnInit(): Promise<void> {
    const noteId = this.route.snapshot.paramMap.get('id');

    if (!noteId) {
      return;
    }

    this.note = await this.noteStorage.getNoteById(noteId);
    this.noteImage = await this.noteStorage.getPrimaryImage(noteId);
    this.draftBlocks = this.note?.contentJson ?? [];

    const latestRun = await this.noteStorage.getLatestProcessingRun(noteId);
    if (latestRun) {
      if (this.inProgressStages.includes(latestRun.status)) {
        const interruptionMessage = 'Previous OCR run was interrupted before completion.';

        try {
          await this.noteStorage.updateProcessingRunStatus(latestRun.id, 'failed', interruptionMessage);
        } catch {
          // Ignore stale-run cleanup failures to keep the page usable.
        }

        this.processingStage = 'failed';
        this.processingError = interruptionMessage;
        this.isProcessing = false;
      } else {
        this.processingStage = latestRun.status;
        this.processingError = latestRun.errorMessage ?? '';
        this.isProcessing = false;
      }
    }

    const shouldStartProcessing = this.route.snapshot.queryParamMap.get('process') === '1'
      || (!this.draftBlocks.length && !!this.noteImage?.publicUrl);

    if (this.note && this.noteImage?.publicUrl && shouldStartProcessing) {
      this.triggerProcessing(this.note.id, this.note.title, this.noteImage.publicUrl);
    }
  }

  protected onContentChanged(nextContent: unknown[]): void {
    this.draftBlocks = nextContent;
  }

  protected openScanModal(): void {
    this.showScanModal = true;
  }

  protected closeScanModal(): void {
    this.showScanModal = false;
  }

  @HostListener('document:keydown.escape')
  protected onEscapeKey(): void {
    this.showScanModal = false;
  }

  protected async save(): Promise<void> {
    if (!this.note) {
      return;
    }

    await this.noteStorage.updateNoteContent(this.note.id, this.note.title, this.draftBlocks);
    this.saveStatus = 'Saved';
  }

  protected isStepCompleted(stage: ProcessingStage): boolean {
    const referenceStage = this.processingStage === 'failed' ? this.lastValidStage : this.processingStage;
    return this.stageOrder.indexOf(stage) <= this.stageOrder.indexOf(referenceStage);
  }

  protected isStepActive(stage: ProcessingStage): boolean {
    return this.processingStage === stage && this.isProcessing;
  }

  protected async retryProcessing(): Promise<void> {
    if (!this.note || !this.noteImage?.publicUrl) {
      return;
    }
    this.triggerProcessing(this.note.id, this.note.title, this.noteImage.publicUrl);
  }

  private async triggerProcessing(noteId: string, noteTitle: string, imageUrl: string): Promise<void> {
    this.processingError = '';
    this.isProcessing = true;
    this.processingStage = 'processing-image';

    try {
      const output = await this.ocrPipeline.processImageToBlockNote(noteId, imageUrl, {
        titleHint: noteTitle,
        enableCorrection: true,
        onProgress: (progress: PipelineProgress) => {
          this.processingStage = progress.stage;
          if (progress.stage !== 'failed') {
            this.lastValidStage = progress.stage;
          }
          if (progress.stage === 'failed') {
            this.processingError = progress.message;
          }
        }
      });

      this.draftBlocks = output.blockNoteJson;
      await this.noteStorage.updateNoteContent(noteId, noteTitle, output.blockNoteJson);
      this.saveStatus = 'Structured note generated from OCR.';
      this.processingStage = 'ready';
    } catch (error) {
      this.processingStage = 'failed';
      this.processingError = error instanceof Error ? error.message : 'Processing failed.';
    } finally {
      this.isProcessing = false;
    }
  }
}
