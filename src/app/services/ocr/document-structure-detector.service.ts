import { Injectable } from '@angular/core';
import { NoteCategory, StructuredNode, TaskItem, TextBlock } from '../../shared/models/note.models';
import { NoteClassifierService } from '../ai/note-classifier.service';
import { HierarchyDetectorService } from './hierarchy-detector.service';

@Injectable({ providedIn: 'root' })
export class DocumentStructureDetectorService {
  constructor(
    private readonly hierarchyDetector: HierarchyDetectorService,
    private readonly noteClassifier: NoteClassifierService
  ) {}

  public detect(textBlocks: TextBlock[], taskItems: TaskItem[]): { nodes: StructuredNode[]; classification: NoteCategory } {
    const hierarchy = this.hierarchyDetector.detectHierarchy(textBlocks, taskItems);
    const nodes = this.applyClassification(hierarchy);
    const classification = this.noteClassifier.classifyDocument(nodes);

    return { nodes, classification };
  }

  private applyClassification(nodes: StructuredNode[]): StructuredNode[] {
    return nodes.map((node) => ({
      ...node,
      category: node.category === 'general' ? this.noteClassifier.classifyNodeText(node.text) : node.category,
      children: this.applyClassification(node.children)
    }));
  }
}
