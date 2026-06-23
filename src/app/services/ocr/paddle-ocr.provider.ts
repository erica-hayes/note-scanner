import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { OCRResult, StructuredNode, TaskItem, TextBlock } from '../../shared/models/note.models';
import { OCRProvider } from './ocr-provider.interface';

interface ProcessResponse {
  jobId: string;
  text: string;
  confidence: number;
  blocks: Array<{
    id: string;
    text: string;
    kind: 'heading' | 'paragraph' | 'bullet' | 'task';
    level: number;
    lineNumber: number;
    confidence: number;
    completed?: boolean;
  }>;
  checkboxes: Array<{
    id: string;
    text: string;
    completed: boolean;
    confidence: number;
  }>;
  nodes: unknown[];
}

@Injectable()
export class PaddleOCRProvider implements OCRProvider {
  public readonly providerName = 'PaddleOCR';
  private readonly requestTimeoutMs = 120000; // 2 min — allows full job polling cycle

  /** Cache so each image triggers only one PaddleOCR job per pipeline run. */
  private readonly resultCache = new Map<string, Promise<ProcessResponse>>();

  public async extractText(imageUrl: string): Promise<OCRResult> {
    const result = await this.fetchProcessResult(imageUrl);
    return {
      text: result.text,
      confidence: result.confidence,
      textBlocks: this.mapTextBlocks(result.blocks),
      provider: this.providerName,
      sourceImageUrl: imageUrl,
      extractedAt: new Date().toISOString(),
      rawLayout: result
    };
  }

  public async extractLayout(imageUrl: string): Promise<TextBlock[]> {
    const result = await this.fetchProcessResult(imageUrl);
    return this.mapTextBlocks(result.blocks);
  }

  public async detectCheckboxes(imageUrl: string): Promise<TaskItem[]> {
    const result = await this.fetchProcessResult(imageUrl);
    return result.checkboxes
      .map((entry) => ({
        id: entry.id,
        text: entry.text,
        completed: entry.completed,
        confidence: entry.confidence
      }))
      .filter((item) => item.text.length > 0);
  }

  public async detectHierarchy(imageUrl: string): Promise<StructuredNode[]> {
    const result = await this.fetchProcessResult(imageUrl);
    return this.mapStructuredNodes(result.nodes as unknown[], 0);
  }

  private fetchProcessResult(imageUrl: string): Promise<ProcessResponse> {
    const cached = this.resultCache.get(imageUrl);
    if (cached) return cached;

    const pending = this.callProcess(imageUrl);
    this.resultCache.set(imageUrl, pending);

    // Remove from cache once settled so retries are possible after a failure
    pending.catch(() => this.resultCache.delete(imageUrl));

    return pending;
  }

  private async callProcess(imageUrl: string): Promise<ProcessResponse> {
    const baseUrl = this.resolveBaseUrl();

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.requestTimeoutMs);

    let response: Response;
    try {
      response = await fetch(`${baseUrl}/process`, {
        method: 'POST',
        headers: this.createHeaders(),
        body: JSON.stringify({ imageUrl }),
        signal: controller.signal
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new Error(`PaddleOCR request timed out after ${this.requestTimeoutMs / 1000}s.`);
      }
      throw new Error(`PaddleOCR request failed: ${this.readErrorMessage(error)}`);
    } finally {
      clearTimeout(timeoutId);
    }

    if (!response.ok) {
      const message = await response.text();
      throw new Error(`PaddleOCR request failed (${response.status}): ${message || response.statusText}`);
    }

    return response.json() as Promise<ProcessResponse>;
  }

  private createHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'apikey': environment.supabaseAnonKey,
      'Authorization': `Bearer ${environment.supabaseAnonKey}`
    };
  }

  private resolveBaseUrl(): string {
    const configured = environment.paddleOcrBaseUrl?.trim();
    if (configured) {
      return configured.replace(/\/$/, '');
    }
    return `${environment.supabaseUrl.replace(/\/$/, '')}/functions/v1/paddle-ocr`;
  }

  private mapTextBlocks(blocks: ProcessResponse['blocks']): TextBlock[] {
    return blocks
      .map((block, index) => ({
        id: block.id ?? `block-${index}`,
        text: block.text,
        confidence: block.confidence,
        coordinates: { x: 0, y: 0, width: 0, height: 0 },
        lineNumber: block.lineNumber ?? index + 1
      }))
      .filter((block) => block.text.length > 0);
  }

  private mapStructuredNodes(input: unknown[] | undefined, fallbackLevel: number): StructuredNode[] {
    return (input ?? []).map((entry, index) => {
      const node = (entry ?? {}) as Record<string, unknown>;
      const level = Number(node['level'] ?? fallbackLevel);

      return {
        id: String(node['id'] ?? `provider-node-${fallbackLevel}-${index}`),
        kind: this.readNodeKind(node['kind']),
        text: String(node['text'] ?? ''),
        level,
        lineNumber: Number(node['lineNumber'] ?? index + 1),
        confidence: Number(node['confidence'] ?? 0.8),
        category: this.readCategory(node['category']),
        completed: typeof node['completed'] === 'boolean' ? node['completed'] : undefined,
        coordinates: { x: 0, y: 0, width: 0, height: 0 },
        children: this.mapStructuredNodes(node['children'] as unknown[] | undefined, level + 1)
      };
    }).filter((node) => node.text.length > 0);
  }

  private readNodeKind(value: unknown): StructuredNode['kind'] {
    switch (value) {
      case 'heading':
      case 'paragraph':
      case 'bullet':
      case 'task':
      case 'section':
        return value;
      default:
        return 'paragraph';
    }
  }

  private readCategory(value: unknown): StructuredNode['category'] {
    switch (value) {
      case 'task':
      case 'idea':
      case 'project':
      case 'general':
        return value;
      default:
        return 'general';
    }
  }

  private readErrorMessage(error: unknown): string {
    if (error instanceof Error && error.message) {
      return error.message;
    }
    return 'Unknown network error.';
  }
}
