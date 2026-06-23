import { Injectable } from '@angular/core';
import { CorrectedTextEntry, OCRResult } from '../../shared/models/note.models';

interface TextCorrectionStrategy {
  readonly name: string;
  correct(text: string): { text: string; confidence: number };
}

@Injectable({ providedIn: 'root' })
export class TextCorrectionService {
  private readonly strategies: TextCorrectionStrategy[] = [
    {
      name: 'dictionary-correction',
      correct: (text) => this.applyDictionary(text)
    },
    {
      name: 'shorthand-expansion',
      correct: (text) => this.expandShorthand(text)
    }
  ];

  public registerStrategy(strategy: TextCorrectionStrategy): void {
    this.strategies.push(strategy);
  }

  public correct(result: OCRResult, enabled = true): OCRResult {
    if (!enabled || !result.textBlocks?.length) {
      return {
        ...result,
        correctedEntries: []
      };
    }

    const correctedEntries: CorrectedTextEntry[] = [];
    const correctedBlocks = result.textBlocks.map((block) => {
      let text = block.text;
      let confidence = block.confidence;

      for (const strategy of this.strategies) {
        const next = strategy.correct(text);
        text = next.text;
        confidence = Math.min(1, confidence * next.confidence);
      }

      correctedEntries.push({
        originalText: block.text,
        correctedText: text,
        confidence
      });

      return {
        ...block,
        text,
        confidence
      };
    });

    return {
      ...result,
      textBlocks: correctedBlocks,
      text: correctedBlocks.map((block) => block.text).join('\n'),
      correctedEntries
    };
  }

  private applyDictionary(text: string): { text: string; confidence: number } {
    const replacements: Record<string, string> = {
      finsh: 'finish',
      mockupz: 'mockups',
      msg: 'message',
      abt: 'about',
      calender: 'calendar',
      metting: 'meeting'
    };

    let updated = text;
    let changes = 0;

    for (const [source, target] of Object.entries(replacements)) {
      const next = updated.replace(new RegExp(`\\b${source}\\b`, 'gi'), target);
      if (next !== updated) {
        changes += 1;
      }
      updated = next;
    }

    return {
      text: updated,
      confidence: changes ? 0.98 : 1
    };
  }

  private expandShorthand(text: string): { text: string; confidence: number } {
    const expansions: Array<[RegExp, string]> = [
      [/\bjosh\b/gi, 'Josh'],
      [/\bapi\b/gi, 'API'],
      [/\bui\b/gi, 'UI'],
      [/\bux\b/gi, 'UX'],
      [/\bappt\b/gi, 'appointment']
    ];

    let updated = text;

    for (const [pattern, replacement] of expansions) {
      updated = updated.replace(pattern, replacement);
    }

    return {
      text: updated,
      confidence: 0.99
    };
  }
}
