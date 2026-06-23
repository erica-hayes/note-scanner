import { Injectable } from '@angular/core';
import { NoteCategory, StructuredNode } from '../../shared/models/note.models';

@Injectable({ providedIn: 'root' })
export class NoteClassifierService {
  public classifyNodeText(text: string): NoteCategory {
    const normalized = text.trim().toLowerCase();

    if (/^idea\s*:|\bbrainstorm\b/.test(normalized)) {
      return 'idea';
    }

    if (/^project\s*:|\bmilestone\b|\bsprint\b/.test(normalized)) {
      return 'project';
    }

    if (/\b(todo|task|follow up|finish|message|send|call|email|fix)\b/.test(normalized)) {
      return 'task';
    }

    return 'general';
  }

  public classifyDocument(nodes: StructuredNode[]): NoteCategory {
    const counters: Record<NoteCategory, number> = {
      task: 0,
      idea: 0,
      project: 0,
      general: 0
    };

    const visit = (items: StructuredNode[]): void => {
      for (const node of items) {
        counters[node.category] += 1;
        if (node.children.length) {
          visit(node.children);
        }
      }
    };

    visit(nodes);

    const winner = (Object.entries(counters).sort((a, b) => b[1] - a[1])[0]?.[0] as NoteCategory | undefined) ?? 'general';
    return winner;
  }
}
