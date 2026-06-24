import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild, inject } from '@angular/core';
import { PartialBlock } from '@blocknote/core';
import * as React from 'react';
import { Root, createRoot } from 'react-dom/client';
import { BLOCKNOTE_MAPPER } from '../../../core/config/injection-tokens';
import { BlockNoteMapper } from '../../../services/notes/blocknote-mapper.interface';
import { BlockNoteReactEditor } from './blocknote-editor.react';

@Component({
  selector: 'app-blocknote-editor',
  templateUrl: './blocknote-editor.component.html',
  styleUrl: './blocknote-editor.component.scss'
})
export class BlocknoteEditorComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() public initialContent: unknown[] = [];
  @Input() public linedPaper = false;
  @Output() public contentChanged = new EventEmitter<unknown[]>();
  @ViewChild('editorHost', { static: true }) private editorHost?: ElementRef<HTMLDivElement>;

  private readonly blockNoteMapper = inject<BlockNoteMapper>(BLOCKNOTE_MAPPER);
  private reactRoot?: Root;
  private currentBlocks: PartialBlock[] = [];
  private editorKey = 0;

  public ngOnChanges(changes: SimpleChanges): void {
    if (!this.reactRoot) {
      return;
    }
    if (changes['initialContent']) {
      const prev: unknown[] = changes['initialContent'].previousValue ?? [];
      const next: unknown[] = changes['initialContent'].currentValue ?? [];
      // When OCR completes and content arrives for the first time, remount the
      // React editor with the populated blocks (useCreateBlockNote is one-shot).
      if (prev.length === 0 && next.length > 0) {
        this.currentBlocks = this.blockNoteMapper.normalizeBlockNoteBlocks(next as PartialBlock[]);
        this.editorKey++;
        this.renderReact();
        return;
      }
    }
    if (changes['linedPaper']) {
      this.renderReact();
    }
  }

  public ngAfterViewInit(): void {
    if (!this.editorHost) {
      return;
    }
    this.currentBlocks = Array.isArray(this.initialContent) && this.initialContent.length
      ? this.blockNoteMapper.normalizeBlockNoteBlocks(this.initialContent as PartialBlock[])
      : [];
    this.reactRoot = createRoot(this.editorHost.nativeElement);
    this.renderReact();
  }

  public ngOnDestroy(): void {
    this.reactRoot?.unmount();
  }

  private renderReact(): void {
    if (!this.reactRoot) {
      return;
    }
    this.reactRoot.render(
      React.createElement(BlockNoteReactEditor, {
        key: this.editorKey,
        initialContent: this.currentBlocks,
        linedPaper: this.linedPaper,
        onChange: (blocks: unknown[]) => this.contentChanged.emit(blocks)
      })
    );
  }
}
