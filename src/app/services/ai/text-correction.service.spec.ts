import { TextCorrectionService } from './text-correction.service';

describe('TextCorrectionService', () => {
  let service: TextCorrectionService;

  beforeEach(() => {
    service = new TextCorrectionService();
  });

  it('keeps original/corrected audit entries while correcting OCR text', () => {
    const result = service.correct({
      text: 'finsh mockups\nmsg josh abt api',
      textBlocks: [
        {
          id: '1',
          text: 'finsh mockups',
          confidence: 0.8,
          coordinates: { x: 10, y: 10, width: 100, height: 10 },
          lineNumber: 1
        },
        {
          id: '2',
          text: 'msg josh abt api',
          confidence: 0.75,
          coordinates: { x: 10, y: 26, width: 140, height: 10 },
          lineNumber: 2
        }
      ]
    });

    expect(result.text).toContain('finish mockups');
    expect(result.text).toContain('message Josh about API');
    expect(result.correctedEntries?.length).toBe(2);
    expect(result.correctedEntries?.[0]?.originalText).toBe('finsh mockups');
    expect(result.correctedEntries?.[0]?.correctedText).toBe('finish mockups');
  });
});
