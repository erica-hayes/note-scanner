declare const Deno: {
  serve(handler: (request: Request) => Response | Promise<Response>): void;
  env: {
    get(name: string): string | undefined;
  };
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};

const PADDLE_OCR_JOBS_URL = 'https://paddleocr.aistudio-app.com/api/v2/ocr/jobs';
const MODEL = 'PaddleOCR-VL-1.6';
const POLL_INTERVAL_MS = 5000;
const MAX_POLL_ATTEMPTS = 24; // 2 minutes max

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (request.method !== 'POST') {
    return json({ error: 'Method not allowed.' }, 405);
  }

  const route = resolveRoute(request.url);
  if (route !== 'process') {
    return json({ error: 'Only /process is supported. Use POST /paddle-ocr/process.' }, 404);
  }

  const apiKey = Deno.env.get('paddleOcrApiKey');
  if (!apiKey) {
    return json({ error: 'Missing paddleOcrApiKey secret.' }, 500);
  }

  let body: { imageUrl?: string; noteId?: string; runId?: string };
  try {
    body = await request.json() as { imageUrl?: string; noteId?: string; runId?: string };
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400);
  }

  if (!body.imageUrl || typeof body.imageUrl !== 'string') {
    return json({ error: 'imageUrl is required.' }, 400);
  }

  // Submit job to PaddleOCR v2 API (URL mode or file-upload mode for data URLs)
  const jobResponse = await submitJob(body.imageUrl, apiKey);
  if (!jobResponse.ok) {
    const errorText = await jobResponse.text();
    return json({ error: `PaddleOCR job submission failed: ${errorText}` }, 502);
  }

  const jobData = await jobResponse.json() as { data: { jobId: string } };
  const jobId = jobData.data.jobId;

  // Poll until done
  let jsonlUrl = '';
  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
    await delay(POLL_INTERVAL_MS);

    const pollResponse = await fetch(`${PADDLE_OCR_JOBS_URL}/${jobId}`, {
      headers: { 'Authorization': `bearer ${apiKey}` }
    });

    if (!pollResponse.ok) {
      return json({ error: 'PaddleOCR polling failed.' }, 502);
    }

    const pollData = await pollResponse.json() as PollResponse;
    const { state } = pollData.data;

    if (state === 'done') {
      jsonlUrl = pollData.data.resultUrl?.jsonUrl ?? '';
      break;
    }

    if (state === 'failed') {
      return json({ error: `PaddleOCR job failed: ${pollData.data.errorMsg ?? 'unknown'}` }, 502);
    }
  }

  if (!jsonlUrl) {
    return json({ error: 'PaddleOCR job timed out waiting for completion.' }, 504);
  }

  // Download and parse JSONL result
  const jsonlResponse = await fetch(jsonlUrl);
  if (!jsonlResponse.ok) {
    return json({ error: 'Failed to download PaddleOCR result JSONL.' }, 502);
  }

  const jsonlText = await jsonlResponse.text();
  const markdownPages = extractMarkdownPages(jsonlText);
  const fullMarkdown = markdownPages.join('\n\n');

  const { text, blocks, checkboxes } = parseMarkdown(fullMarkdown);
  const nodes = buildHierarchy(blocks);

  const result: ProcessResult = { jobId, text, confidence: 0.9, blocks, checkboxes, nodes };

  // Best-effort write to ocr_results table when IDs are supplied
  if (body.noteId && body.runId) {
    await persistOcrResult(body.noteId, body.runId, result);
  }

  return json(result as unknown as Record<string, unknown>);
});

// ---- PaddleOCR job submission ----

async function submitJob(imageUrl: string, apiKey: string): Promise<Response> {
  const optionalPayload = { useDocOrientationClassify: false, useDocUnwarping: false, useChartRecognition: false };

  if (imageUrl.startsWith('data:')) {
    // Data URL — decode base64 and send as multipart file upload
    const [header, base64] = imageUrl.split(',');
    const mimeType = header.match(/data:([^;]+)/)?.[1] ?? 'image/png';
    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mimeType });
    const ext = mimeType.split('/')[1] ?? 'png';

    const form = new FormData();
    form.append('model', MODEL);
    form.append('optionalPayload', JSON.stringify(optionalPayload));
    form.append('file', blob, `image.${ext}`);

    return fetch(PADDLE_OCR_JOBS_URL, {
      method: 'POST',
      headers: { 'Authorization': `bearer ${apiKey}` },
      body: form
    });
  }

  // Regular URL — use fileUrl JSON mode
  return fetch(PADDLE_OCR_JOBS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `bearer ${apiKey}` },
    body: JSON.stringify({ fileUrl: imageUrl, model: MODEL, optionalPayload })
  });
}

// ---- JSONL / markdown parsing ----

function extractMarkdownPages(jsonlText: string): string[] {
  const pages: string[] = [];
  for (const line of jsonlText.trim().split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as { result?: { layoutParsingResults?: Array<{ markdown?: { text?: string } }> } };
      for (const res of parsed.result?.layoutParsingResults ?? []) {
        const mdText = res.markdown?.text ?? '';
        if (mdText) pages.push(mdText);
      }
    } catch {
      // skip malformed lines
    }
  }
  return pages;
}

interface ParsedBlock {
  id: string;
  text: string;
  kind: 'heading' | 'paragraph' | 'bullet' | 'task';
  level: number;
  lineNumber: number;
  confidence: number;
  completed?: boolean;
}

interface CheckboxItem {
  id: string;
  text: string;
  completed: boolean;
  confidence: number;
}

interface HierarchyNode {
  id: string;
  kind: string;
  text: string;
  level: number;
  lineNumber: number;
  confidence: number;
  category: string;
  completed?: boolean;
  children: HierarchyNode[];
}

function parseMarkdown(markdown: string): { text: string; blocks: ParsedBlock[]; checkboxes: CheckboxItem[] } {
  const lines = markdown.split('\n');
  const blocks: ParsedBlock[] = [];
  const checkboxes: CheckboxItem[] = [];
  const plainLines: string[] = [];
  let lineNumber = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    lineNumber++;

    // Measure leading whitespace (tabs count as 2 spaces) to derive indent level
    const rawLeading = line.match(/^(\s*)/)?.[1] ?? '';
    const leadingSpaces = rawLeading.replace(/\t/g, '  ').length;
    const indentLevel = Math.floor(leadingSpaces / 2);

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const text = headingMatch[2].trim();
      plainLines.push(text);
      blocks.push({ id: `block-${lineNumber}`, text, kind: 'heading', level: headingMatch[1].length, lineNumber, confidence: 0.9 });
      continue;
    }

    const checkboxMatch = trimmed.match(/^-\s+\[([ xX])\]\s+(.+)$/);
    if (checkboxMatch) {
      const completed = checkboxMatch[1].toLowerCase() === 'x';
      const text = checkboxMatch[2].trim();
      plainLines.push(text);
      blocks.push({ id: `block-${lineNumber}`, text, kind: 'task', level: indentLevel, lineNumber, confidence: 0.9, completed });
      checkboxes.push({ id: `checkbox-${lineNumber}`, text, completed, confidence: 0.9 });
      continue;
    }

    const symbolCheckboxMatch = trimmed.match(/^(?:□|☐|☑|✓|✔|▢|▫|◻)\s+(.+)$/);
    if (symbolCheckboxMatch) {
      const symbol = trimmed.match(/^(?:□|☐|☑|✓|✔|▢|▫|◻)/)?.[0] ?? '□';
      const completed = /^(?:☑|✓|✔)/.test(symbol);
      const text = symbolCheckboxMatch[1].trim();
      plainLines.push(text);
      blocks.push({ id: `block-${lineNumber}`, text, kind: 'task', level: indentLevel, lineNumber, confidence: 0.9, completed });
      checkboxes.push({ id: `checkbox-${lineNumber}`, text, completed, confidence: 0.9 });
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      const text = bulletMatch[1].trim();
      plainLines.push(text);
      blocks.push({ id: `block-${lineNumber}`, text, kind: 'bullet', level: indentLevel, lineNumber, confidence: 0.9 });
      continue;
    }

    // Plain paragraph — use indent level so it can nest inside a list if indented
    plainLines.push(trimmed);
    blocks.push({ id: `block-${lineNumber}`, text: trimmed, kind: 'paragraph', level: indentLevel, lineNumber, confidence: 0.9 });
  }

  return { text: plainLines.join('\n'), blocks, checkboxes };
}

function buildHierarchy(blocks: ParsedBlock[]): HierarchyNode[] {
  const roots: HierarchyNode[] = [];
  // Separate stacks: headingStack tracks section nesting (by # count),
  // listStack tracks bullet/task indent nesting within the current section.
  const headingStack: HierarchyNode[] = [];
  const listStack: HierarchyNode[] = [];

  for (const block of blocks) {
    const node: HierarchyNode = {
      id: block.id,
      kind: block.kind,
      text: block.text,
      level: block.level,
      lineNumber: block.lineNumber,
      confidence: block.confidence,
      category: block.kind === 'task' ? 'task' : 'general',
      completed: block.completed,
      children: []
    };

    if (block.kind === 'heading') {
      // A new heading resets the list context for this section
      listStack.length = 0;
      // Pop headings of equal or deeper level
      while (headingStack.length > 0 && headingStack[headingStack.length - 1].level >= block.level) {
        headingStack.pop();
      }
      const headingParent = headingStack[headingStack.length - 1];
      if (headingParent) {
        headingParent.children.push(node);
      } else {
        roots.push(node);
      }
      headingStack.push(node);
    } else {
      // Bullet, task, paragraph — nest using indent level within the current section
      while (listStack.length > 0 && listStack[listStack.length - 1].level >= block.level) {
        listStack.pop();
      }
      const listParent = listStack[listStack.length - 1];
      const parent: HierarchyNode | undefined = listParent ?? headingStack[headingStack.length - 1];
      if (parent) {
        parent.children.push(node);
      } else {
        roots.push(node);
      }
      listStack.push(node);
    }
  }

  return roots;
}

// ---- Supabase persistence ----

interface ProcessResult {
  jobId: string;
  text: string;
  confidence: number;
  blocks: ParsedBlock[];
  checkboxes: CheckboxItem[];
  nodes: HierarchyNode[];
}

interface PollResponse {
  data: {
    state: string;
    errorMsg?: string;
    resultUrl: { jsonUrl: string };
  };
}

async function persistOcrResult(noteId: string, runId: string, result: ProcessResult): Promise<void> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) return;

  await fetch(`${supabaseUrl}/rest/v1/ocr_results`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': serviceRoleKey,
      'Authorization': `Bearer ${serviceRoleKey}`,
      'Prefer': 'return=minimal'
    },
    body: JSON.stringify({
      run_id: runId,
      note_id: noteId,
      provider: 'PaddleOCR',
      raw_output: result,
      corrected_output: result,
      extracted_text: result.text,
      confidence: result.confidence,
      version: 1
    })
  }).catch(() => {
    // Best-effort — don't fail the OCR response if the DB write fails
  });
}

// ---- Utilities ----

function resolveRoute(requestUrl: string): string | null {
  const { pathname } = new URL(requestUrl);
  const segments = pathname.split('/').filter(Boolean);
  const idx = segments.indexOf('paddle-ocr');
  return idx === -1 ? null : (segments[idx + 1] ?? null);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}
