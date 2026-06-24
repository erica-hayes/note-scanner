import { Injectable } from '@angular/core';
import { TaskItem, TextBlock } from '../../shared/models/note.models';
import { parseCheckboxLine } from './checkbox-text.util';

@Injectable({ providedIn: 'root' })
export class CheckboxDetectorService {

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
    const tasks: TaskItem[] = [];

    for (const block of textBlocks) {
      const parsed = parseCheckboxLine(block.text);
      if (!parsed) {
        continue;
      }

      tasks.push({
        id: `task-${block.id}`,
        text: parsed.text,
        completed: parsed.completed,
        confidence: Math.min(1, block.confidence * 0.95),
        coordinates: block.coordinates,
        sourceSymbol: parsed.symbol
      });
    }

    return tasks;
  }

  private mergeKey(text: string, y?: number): string {
    return `${text.trim().toLowerCase()}::${Math.round(y ?? 0)}`;
  }

}
