import { DefaultBlockNoteMapper } from './default-blocknote.mapper';

describe('DefaultBlockNoteMapper', () => {
  let mapper: DefaultBlockNoteMapper;

  beforeEach(() => {
    mapper = new DefaultBlockNoteMapper();
  });

  it('maps structured hierarchy into nested BlockNote blocks', () => {
    const structured = mapper.fromOCRResult({
      text: 'Idea: Collaboration\n☐ Finish mockups',
      provider: 'PaddleOCR',
      sourceImageUrl: 'https://example.com/image.png',
      extractedAt: new Date().toISOString(),
      classification: 'task',
      hierarchy: [
        {
          id: '1',
          kind: 'heading',
          text: 'Idea: Collaboration',
          level: 0,
          lineNumber: 1,
          confidence: 0.96,
          category: 'idea',
          children: [
            {
              id: '2',
              kind: 'task',
              text: 'Finish mockups',
              level: 1,
              lineNumber: 2,
              confidence: 0.91,
              category: 'task',
              completed: false,
              children: []
            }
          ]
        }
      ]
    }, 'Imported');

    const blocks = mapper.toBlockNoteBlocks(structured);

    expect(blocks.length).toBeGreaterThan(0);
    expect((blocks[0] as { type?: string }).type).toBe('heading');
    expect((blocks[1] as { type?: string }).type).toBe('heading');
    expect((blocks[1] as { children?: unknown[] }).children?.length).toBe(1);
  });
});
