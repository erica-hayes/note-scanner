import { Injectable } from '@angular/core';
import { TextBlock } from '../../shared/models/note.models';

@Injectable({ providedIn: 'root' })
export class LayoutAnalysisService {
  public normalize(blocks: TextBlock[]): TextBlock[] {
    if (!blocks.length) {
      return [];
    }

    const sorted = [...blocks].sort((a, b) => {
      const dy = a.coordinates.y - b.coordinates.y;
      if (Math.abs(dy) > 6) {
        return dy;
      }

      return a.coordinates.x - b.coordinates.x;
    });

    let currentLine = 1;
    let lineAnchorY = sorted[0]?.coordinates.y ?? 0;
    const lineThreshold = this.estimateLineThreshold(sorted);

    return sorted.map((block) => {
      if (Math.abs(block.coordinates.y - lineAnchorY) > lineThreshold) {
        currentLine += 1;
        lineAnchorY = block.coordinates.y;
      }

      return {
        ...block,
        lineNumber: currentLine
      };
    });
  }

  private estimateLineThreshold(blocks: TextBlock[]): number {
    const heights = blocks.map((block) => block.coordinates.height).filter((value) => value > 0);

    if (!heights.length) {
      return 16;
    }

    const avgHeight = heights.reduce((sum, height) => sum + height, 0) / heights.length;

    return Math.max(10, avgHeight * 0.6);
  }
}
