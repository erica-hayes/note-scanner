import { Injectable } from '@angular/core';
import { OCRResult, StructuredNote } from '../../shared/models/note.models';
import { NoteProcessor } from './note-processor.interface';

@Injectable()
export class NoopNoteProcessorService implements NoteProcessor {
  public readonly processorName = 'noop-ai-processor';

  public async spellCorrect(input: OCRResult): Promise<OCRResult> {
    return input;
  }

  public async expandShorthand(input: OCRResult): Promise<OCRResult> {
    return input;
  }

  public async cleanupAndCategorize(input: OCRResult): Promise<StructuredNote> {
    return {
      title: 'Unprocessed Note',
      source: {
        provider: input.provider ?? this.processorName,
        imageUrl: input.sourceImageUrl ?? '',
        extractedAt: input.extractedAt ?? new Date().toISOString()
      },
      nodes: [],
      sections: [{
        heading: 'Raw Text',
        items: input.text.split('\n').filter(Boolean).map((line) => ({ text: line, category: 'general' as const }))
      }],
      classification: 'general'
    };
  }
}
