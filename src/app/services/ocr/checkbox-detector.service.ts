import { Injectable } from '@angular/core';
import { TaskItem, TextBlock } from '../../shared/models/note.models';

@Injectable({ providedIn: 'root' })
export class CheckboxDetectorService {
  private readonly checkboxPattern = /^(?:\s*)(?:\[\s\]|\[x\]|\(\s\)|\(x\)|□|☐|☑|✓|✔|▢|▫|◻)\s*/i;
  private readonly checkedPattern = /^(?:\s*)(?:\[x\]|\(x\)|☑|✓|✔)\s*/i;

  public detect(textBlocks: TextBlock[], providerTasks: TaskItem[]): TaskItem[] {
    const byText = this.detectFromTextBlocks(textBlocks);
    const merged = new Map<string, TaskItem>();

    for (const task of providerTasks) {
      merged.set(this.mergeKey(task.text, task.coordinates?.y), task);
    }

    for (const task of byText) {
      const key = this.mergeKey(task.text, task.coordinates?.y);
      const existing = merged.get(key);

      if (!existing || task.confidence > existing.confidence) {
        merged.set(key, task);
      }
    }

    return Array.from(merged.values()).sort((a, b) => {
      const ay = a.coordinates?.y ?? 0;
      const by = b.coordinates?.y ?? 0;
      if (ay !== by) {
        return ay - by;
      }

      return a.text.localeCompare(b.text);
    });
  }

  private detectFromTextBlocks(textBlocks: TextBlock[]): TaskItem[] {
    return textBlocks
      .filter((block) => this.checkboxPattern.test(block.text))
      .map((block) => {
        const completed = this.checkedPattern.test(block.text);

        return {
          id: `task-${block.id}`,
          text: block.text.replace(this.checkboxPattern, '').trim(),
          completed,
          confidence: Math.min(1, block.confidence * 0.95),
          coordinates: block.coordinates,
          sourceSymbol: this.extractSymbol(block.text)
        };
      })
      .filter((task) => task.text.length > 0);
  }

  private mergeKey(text: string, y?: number): string {
    return `${text.trim().toLowerCase()}::${Math.round(y ?? 0)}`;
  }

  private extractSymbol(text: string): string {
    const match = text.match(this.checkboxPattern);
    return match?.[0]?.trim() ?? '□';
  }
}
