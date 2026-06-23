import { Injectable } from '@angular/core';
import { PartialBlock } from '@blocknote/core';
import { OCRResult, StructuredNode, StructuredNote } from '../../shared/models/note.models';
import { BlockNoteMapper } from './blocknote-mapper.interface';

@Injectable()
export class DefaultBlockNoteMapper implements BlockNoteMapper {
  public fromOCRResult(input: OCRResult, titleHint?: string): StructuredNote {
    const nodes = input.hierarchy ?? this.mapBlocksToNodes(input);
    const sections = this.groupSections(nodes);

    return {
      title: titleHint ?? this.deriveTitle(input.text),
      classification: input.classification,
      source: {
        provider: input.provider ?? 'unknown',
        imageUrl: input.sourceImageUrl ?? '',
        extractedAt: input.extractedAt ?? new Date().toISOString()
      },
      nodes,
      sections,
      audit: {
        corrections: input.correctedEntries ?? [],
        rawText: input.rawLayout ? JSON.stringify(input.rawLayout) : input.text,
        correctedText: input.text
      }
    };
  }

  public toBlockNoteBlocks(input: StructuredNote): PartialBlock[] {
    const blocks: PartialBlock[] = [];

    if (input.nodes.length) {
      blocks.push(...this.nodesToBlocks(input.nodes));
    } else {
      input.sections.forEach((section) => {
        if (section.heading) {
          blocks.push({ type: 'heading', props: { level: 3 }, content: section.heading });
        }

        section.items.forEach((item) => {
          if (item.checked !== undefined) {
            blocks.push({
              type: 'checkListItem',
              props: { checked: item.checked },
              content: item.text
            });
            return;
          }

          blocks.push({
            type: 'bulletListItem',
            content: item.text
          });
        });
      });
    }

    return blocks.length ? blocks : [{ type: 'paragraph', content: '' }];
  }

  public fromBlockNoteBlocks(blocks: unknown[]): StructuredNote {
    const lines = blocks
      .map((block) => {
        if (typeof block !== 'object' || block === null) {
          return '';
        }

        const record = block as Record<string, unknown>;
        return typeof record['type'] === 'string' ? record['type'] : '';
      })
      .filter(Boolean)
      .map((value) => ({ text: String(value), category: 'general' as const }));

    return {
      source: {
        provider: 'manual-edit',
        imageUrl: '',
        extractedAt: new Date().toISOString()
      },
      nodes: [],
      sections: [{
        heading: 'Block Types',
        items: lines
      }]
    };
  }

  private deriveTitle(text: string): string {
    const firstLine = text.split('\n').map((line) => line.trim()).find(Boolean);
    if (!firstLine) {
      return 'Imported OCR Note';
    }

    return firstLine.length > 80 ? `${firstLine.slice(0, 77)}...` : firstLine;
  }

  private mapBlocksToNodes(input: OCRResult): StructuredNode[] {
    const taskLookup = new Map((input.checkboxes ?? []).map((task) => [task.text.toLowerCase(), task]));

    return (input.textBlocks ?? []).map((block, index) => {
      const task = taskLookup.get(block.text.toLowerCase());

      return {
        id: `fallback-${block.id}`,
        kind: task ? 'task' : 'paragraph',
        text: task?.text ?? block.text,
        level: 0,
        lineNumber: block.lineNumber || index + 1,
        confidence: block.confidence,
        category: input.classification ?? 'general',
        completed: task?.completed,
        coordinates: block.coordinates,
        children: []
      };
    });
  }

  private groupSections(nodes: StructuredNode[]): StructuredNote['sections'] {
    if (!nodes.length) {
      return [{ heading: 'Extraction', items: [] }];
    }

    const sections: StructuredNote['sections'] = [];
    let currentSection: StructuredNote['sections'][number] = {
      heading: 'Extraction',
      items: []
    };

    for (const node of nodes) {
      if (node.kind === 'heading') {
        if (currentSection.items.length) {
          sections.push(currentSection);
        }
        currentSection = {
          heading: node.text,
          items: []
        };
        continue;
      }

      currentSection.items.push({
        text: node.text,
        checked: node.completed,
        category: node.category,
        children: node.children.map((child) => ({ text: child.text }))
      });
    }

    if (currentSection.items.length || !sections.length) {
      sections.push(currentSection);
    }

    return sections;
  }

  private nodesToBlocks(nodes: StructuredNode[]): PartialBlock[] {
    const blocks: PartialBlock[] = [];

    for (const node of nodes) {
      if (node.kind === 'heading' || node.kind === 'section') {
        // Headings become flat BlockNote heading blocks (not nested containers)
        blocks.push({
          type: 'heading',
          props: { level: Math.max(1, Math.min(3, node.level)) as 1 | 2 | 3 },
          content: node.text
        });
        // Children of a heading section are flattened as siblings after the heading
        if (node.children.length) {
          blocks.push(...this.nodesToBlocks(node.children));
        }
      } else {
        // Bullets, tasks, paragraphs — keep list-item children nested
        const block = this.nodeToBlock(node);
        const listChildren = node.children.filter(
          (c) => c.kind !== 'heading' && c.kind !== 'section'
        );
        const sectionChildren = node.children.filter(
          (c) => c.kind === 'heading' || c.kind === 'section'
        );
        if (listChildren.length) {
          block.children = this.nodesToBlocks(listChildren);
        }
        blocks.push(block);
        // Any heading children become flat siblings after this block
        if (sectionChildren.length) {
          blocks.push(...this.nodesToBlocks(sectionChildren));
        }
      }
    }

    return blocks;
  }

  private nodeToBlock(node: StructuredNode): PartialBlock {
    switch (node.kind) {
      case 'heading':
      case 'section':
        return {
          type: 'heading',
          props: { level: Math.max(1, Math.min(3, node.level)) as 1 | 2 | 3 },
          content: node.text
        };
      case 'task':
        return {
          type: 'checkListItem',
          props: { checked: Boolean(node.completed) },
          content: node.text
        };
      case 'bullet':
        return {
          type: 'bulletListItem',
          content: node.text
        };
      default:
        return {
          type: 'paragraph',
          content: node.text
        };
    }
  }
}
