import { Injectable } from '@angular/core';
import { PartialBlock } from '@blocknote/core';
import { OCRResult, StructuredNode, StructuredNote } from '../../shared/models/note.models';
import { parseCheckboxLine } from '../ocr/checkbox-text.util';
import { BlockNoteMapper } from './blocknote-mapper.interface';

@Injectable()
export class DefaultBlockNoteMapper implements BlockNoteMapper {
  public fromOCRResult(input: OCRResult, titleHint?: string): StructuredNote {
    const nodes = this.normalizeCheckboxNodes(input.hierarchy ?? this.mapBlocksToNodes(input));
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
    const nodes = this.normalizeCheckboxNodes(input.nodes);

    if (nodes.length) {
      blocks.push(...this.nodesToBlocks(nodes));
    } else {
      input.sections.forEach((section) => {
        if (section.heading) {
          blocks.push({ type: 'heading', props: { level: 3 }, content: section.heading });
        }

        section.items.forEach((item) => {
          const parsed = parseCheckboxLine(item.text);
          if (parsed || item.checked !== undefined) {
            blocks.push({
              type: 'checkListItem',
              props: { checked: parsed?.completed ?? Boolean(item.checked) },
              content: parsed?.text ?? item.text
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

    return this.normalizeBlockNoteBlocks(blocks.length ? blocks : [{ type: 'paragraph', content: '' }]);
  }

  public normalizeBlockNoteBlocks(blocks: PartialBlock[]): PartialBlock[] {
    return blocks.map((block) => {
      const children = block.children?.length
        ? this.normalizeBlockNoteBlocks(block.children)
        : block.children;

      if (block.type !== 'paragraph') {
        return children === block.children ? block : { ...block, children };
      }

      const plainText = this.blockContentToPlainText(block.content);
      const parsed = parseCheckboxLine(plainText);
      if (!parsed) {
        return children === block.children ? block : { ...block, children };
      }

      return {
        type: 'checkListItem',
        props: { checked: parsed.completed },
        content: parsed.text,
        children
      };
    });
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
    const taskLookup = new Map(
      (input.checkboxes ?? []).map((task) => [task.text.trim().toLowerCase(), task])
    );

    return (input.textBlocks ?? []).map((block, index) => {
      const parsed = parseCheckboxLine(block.text);
      const lookupText = (parsed?.text ?? block.text).trim().toLowerCase();
      const task = taskLookup.get(lookupText);

      return {
        id: `fallback-${block.id}`,
        kind: task || parsed ? 'task' : 'paragraph',
        text: task?.text ?? parsed?.text ?? block.text,
        level: 0,
        lineNumber: block.lineNumber || index + 1,
        confidence: block.confidence,
        category: input.classification ?? 'general',
        completed: task?.completed ?? parsed?.completed,
        coordinates: block.coordinates,
        children: []
      };
    });
  }

  private normalizeCheckboxNodes(nodes: StructuredNode[]): StructuredNode[] {
    return nodes.map((node) => {
      const parsed = node.kind === 'paragraph' ? parseCheckboxLine(node.text) : null;
      const children = this.normalizeCheckboxNodes(node.children);

      if (!parsed) {
        return children === node.children ? node : { ...node, children };
      }

      return {
        ...node,
        kind: 'task',
        text: parsed.text,
        completed: parsed.completed,
        category: 'task',
        children
      };
    });
  }

  private blockContentToPlainText(content: PartialBlock['content']): string {
    if (typeof content === 'string') {
      return content;
    }

    if (!Array.isArray(content)) {
      return '';
    }

    return content
      .map((item) => {
        if (typeof item === 'string') {
          return item;
        }

        if (item && typeof item === 'object' && 'text' in item) {
          return String(item.text);
        }

        return '';
      })
      .join('');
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
      default: {
        const parsed = parseCheckboxLine(node.text);
        if (parsed) {
          return {
            type: 'checkListItem',
            props: { checked: parsed.completed },
            content: parsed.text
          };
        }

        return {
          type: 'paragraph',
          content: node.text
        };
      }
    }
  }
}
