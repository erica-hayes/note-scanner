import { HierarchyDetectorService } from './hierarchy-detector.service';
import { TaskItem, TextBlock } from '../../shared/models/note.models';

describe('HierarchyDetectorService', () => {
  let service: HierarchyDetectorService;

  beforeEach(() => {
    service = new HierarchyDetectorService();
  });

  it('builds nested tree using indentation and task markers', () => {
    const blocks: TextBlock[] = [
      {
        id: 'h1',
        text: 'Project: Mobile MVP',
        confidence: 0.95,
        coordinates: { x: 8, y: 10, width: 220, height: 18 },
        lineNumber: 1
      },
      {
        id: 'b1',
        text: '• Build OCR pipeline',
        confidence: 0.9,
        coordinates: { x: 32, y: 36, width: 240, height: 18 },
        lineNumber: 2
      },
      {
        id: 'b2',
        text: '• Detect nested bullets',
        confidence: 0.88,
        coordinates: { x: 56, y: 58, width: 240, height: 18 },
        lineNumber: 3
      }
    ];

    const tasks: TaskItem[] = [
      {
        id: 't1',
        text: 'Build OCR pipeline',
        completed: false,
        confidence: 0.9,
        coordinates: { x: 32, y: 36, width: 240, height: 18 }
      }
    ];

    const nodes = service.detectHierarchy(blocks, tasks);

    expect(nodes.length).toBe(1);
    expect(nodes[0]?.kind).toBe('heading');
    expect(nodes[0]?.children.length).toBeGreaterThan(0);
    expect(nodes[0]?.children[0]?.kind).toBe('task');
    expect(nodes[0]?.children[0]?.children[0]?.kind).toBe('bullet');
  });

  it('detects handwritten square checkbox symbols as tasks', () => {
    const blocks: TextBlock[] = [
      {
        id: 't1',
        text: '□ Overview tab design',
        confidence: 0.9,
        coordinates: { x: 14, y: 36, width: 240, height: 18 },
        lineNumber: 1
      }
    ];

    const nodes = service.detectHierarchy(blocks, []);

    expect(nodes.length).toBe(1);
    expect(nodes[0]?.kind).toBe('task');
    expect(nodes[0]?.text).toBe('Overview tab design');
    expect(nodes[0]?.completed).toBeFalse();
  });
});
