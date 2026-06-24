import { CheckboxDetectorService } from './checkbox-detector.service';
import { TextBlock } from '../../shared/models/note.models';

describe('CheckboxDetectorService', () => {
  let service: CheckboxDetectorService;

  beforeEach(() => {
    service = new CheckboxDetectorService();
  });

  it('detects checklist symbols and completion state from OCR text blocks', () => {
    const blocks: TextBlock[] = [
      {
        id: '1',
        text: '☐ Finish mockups',
        confidence: 0.93,
        coordinates: { x: 24, y: 20, width: 220, height: 18 },
        lineNumber: 1
      },
      {
        id: '2',
        text: '✔ Message Josh about API',
        confidence: 0.91,
        coordinates: { x: 24, y: 44, width: 260, height: 18 },
        lineNumber: 2
      },
      {
        id: '3',
        text: '□ Overview tab design',
        confidence: 0.9,
        coordinates: { x: 24, y: 68, width: 260, height: 18 },
        lineNumber: 3
      }
    ];

    const tasks = service.detect(blocks, []);

    expect(tasks.length).toBe(3);
    expect(tasks[0]?.completed).toBeFalse();
    expect(tasks[0]?.text).toBe('Finish mockups');
    expect(tasks[1]?.completed).toBeTrue();
    expect(tasks[1]?.text).toBe('Message Josh about API');
    expect(tasks[2]?.completed).toBeFalse();
    expect(tasks[2]?.text).toBe('Overview tab design');
  });
});
