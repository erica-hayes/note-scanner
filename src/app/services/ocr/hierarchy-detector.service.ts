import { Injectable } from '@angular/core';
import { NoteCategory, StructuredNode, TaskItem, TextBlock } from '../../shared/models/note.models';
import { parseCheckboxLine } from './checkbox-text.util';

@Injectable({ providedIn: 'root' })
export class HierarchyDetectorService {
  private readonly bulletPattern = /^(?:\s*)(?:[-*•]|\d+[.)])\s+/;
  private readonly headingPattern = /^(?:idea|project|meeting|notes?|todo)\s*:/i;

  public detectHierarchy(textBlocks: TextBlock[], taskItems: TaskItem[]): StructuredNode[] {
    const taskByLine = this.createTaskLineLookup(textBlocks, taskItems);
    const normalized = [...textBlocks].sort((a, b) => {
      if (a.lineNumber !== b.lineNumber) {
        return a.lineNumber - b.lineNumber;
      }
      return a.coordinates.x - b.coordinates.x;
    });

    const indentLevels = this.computeIndentLevels(normalized);
    const roots: StructuredNode[] = [];
    const stack: StructuredNode[] = [];

    for (const block of normalized) {
      const task = taskByLine.get(block.lineNumber);
      const parsedCheckbox = task ? null : parseCheckboxLine(block.text);
      const level = indentLevels.get(block.id) ?? 0;
      const kind = task || parsedCheckbox ? 'task' : this.resolveKind(block.text);
      const text = task?.text ?? parsedCheckbox?.text ?? this.stripListMarker(block.text);
      const node: StructuredNode = {
        id: `node-${block.id}`,
        kind,
        text,
        level,
        lineNumber: block.lineNumber,
        confidence: task ? Math.min(block.confidence, task.confidence) : block.confidence,
        category: this.classify(text, kind),
        completed: task?.completed ?? parsedCheckbox?.completed,
        coordinates: block.coordinates,
        children: []
      };

      while (stack.length && (stack[stack.length - 1]?.level ?? 0) >= node.level) {
        stack.pop();
      }

      const parent = stack[stack.length - 1];

      if (parent) {
        parent.children.push(node);
      } else {
        roots.push(node);
      }

      stack.push(node);
    }

    return roots;
  }

  private computeIndentLevels(blocks: TextBlock[]): Map<string, number> {
    const positions = blocks.map((block) => block.coordinates.x).sort((a, b) => a - b);

    if (!positions.length) {
      return new Map();
    }

    const base = positions[0] ?? 0;
    const gap = this.estimateIndentGap(positions);
    const output = new Map<string, number>();

    for (const block of blocks) {
      const level = Math.max(0, Math.round((block.coordinates.x - base) / gap));
      output.set(block.id, level);
    }

    return output;
  }

  private estimateIndentGap(sortedXPositions: number[]): number {
    const gaps: number[] = [];

    for (let i = 1; i < sortedXPositions.length; i += 1) {
      const prev = sortedXPositions[i - 1] ?? 0;
      const next = sortedXPositions[i] ?? prev;
      const gap = next - prev;

      if (gap > 8) {
        gaps.push(gap);
      }
    }

    if (!gaps.length) {
      return 20;
    }

    const average = gaps.reduce((sum, value) => sum + value, 0) / gaps.length;
    return Math.max(16, Math.min(44, average));
  }

  private createTaskLineLookup(textBlocks: TextBlock[], tasks: TaskItem[]): Map<number, TaskItem> {
    const byText = new Map(tasks.map((task) => [task.text.trim().toLowerCase(), task]));
    const map = new Map<number, TaskItem>();

    for (const block of textBlocks) {
      const parsed = parseCheckboxLine(block.text);
      const lookupText = (parsed?.text ?? this.stripListMarker(block.text)).trim().toLowerCase();
      const matchedTask = byText.get(lookupText);

      if (matchedTask) {
        map.set(block.lineNumber, matchedTask);
        continue;
      }

      if (parsed) {
        map.set(block.lineNumber, {
          id: `task-${block.id}`,
          text: parsed.text,
          completed: parsed.completed,
          confidence: block.confidence,
          coordinates: block.coordinates,
          sourceSymbol: parsed.symbol
        });
      }
    }

    return map;
  }

  private resolveKind(text: string): StructuredNode['kind'] {
    const trimmed = text.trim();

    if (!trimmed) {
      return 'paragraph';
    }

    if (this.headingPattern.test(trimmed) || (trimmed.length < 60 && trimmed.endsWith(':'))) {
      return 'heading';
    }

    if (this.bulletPattern.test(trimmed)) {
      return 'bullet';
    }

    return 'paragraph';
  }

  private stripListMarker(text: string): string {
    return text
      .replace(this.bulletPattern, '')
      .replace(this.headingPattern, (match) => match.trim())
      .trim();
  }

  private classify(text: string, kind: StructuredNode['kind']): NoteCategory {
    const normalized = text.toLowerCase();

    if (kind === 'task' || /\b(todo|follow up|finish|send|call|email|fix)\b/.test(normalized)) {
      return 'task';
    }

    if (/^idea\b|\bbrainstorm\b/.test(normalized)) {
      return 'idea';
    }

    if (/^project\b|\bmilestone\b|\bsprint\b/.test(normalized)) {
      return 'project';
    }

    return 'general';
  }
}
