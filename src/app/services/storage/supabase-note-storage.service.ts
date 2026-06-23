import { Injectable } from '@angular/core';
import {
  DocumentStructureRecord,
  NewDocumentStructureInput,
  NewNoteInput,
  NewOcrResultInput,
  NewProcessingRunInput,
  NoteImageRecord,
  NoteRecord,
  OcrResultRecord,
  ProcessingRunRecord,
  ProcessingStage
} from '../../shared/models/note.models';
import { SupabaseClientService } from '../../core/services/supabase-client.service';
import { NoteStorage } from './note-storage.interface';

@Injectable()
export class SupabaseNoteStorageService implements NoteStorage {
  private readonly localImageStoragePrefix = 'note-scanner:image:';
  private readonly imageDbName = 'note-scanner-local';
  private readonly imageStoreName = 'note-images';
  private imageDbPromise: Promise<IDBDatabase | null> | null = null;

  constructor(private readonly supabaseClientService: SupabaseClientService) {}

  public async getRecentNotes(limit = 20): Promise<NoteRecord[]> {
    const { data, error } = await this.supabaseClientService
      .getClient()
      .from('notes')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(limit);

    if (error) {
      throw error;
    }

    return (data ?? []).map(this.mapNote);
  }

  public async searchNotes(query: string): Promise<NoteRecord[]> {
    const { data, error } = await this.supabaseClientService
      .getClient()
      .from('notes')
      .select('*')
      .ilike('title', `%${query}%`)
      .order('updated_at', { ascending: false })
      .limit(20);

    if (error) {
      throw error;
    }

    return (data ?? []).map(this.mapNote);
  }

  public async getNoteById(noteId: string): Promise<NoteRecord | null> {
    const { data, error } = await this.supabaseClientService
      .getClient()
      .from('notes')
      .select('*')
      .eq('id', noteId)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return data ? this.mapNote(data) : null;
  }

  public async createNote(input: NewNoteInput): Promise<NoteRecord> {
    const client = this.supabaseClientService.getClient();
    const user = await this.ensureSignedInUser();

    const { data, error } = await client
      .from('notes')
      .insert({
        user_id: user.id,
        title: input.title,
        content_json: input.contentJson ?? [],
        metadata: input.metadata ?? {}
      })
      .select('*')
      .single();

    if (error) {
      throw error;
    }

    return this.mapNote(data);
  }

  public async updateNoteContent(noteId: string, title: string, contentJson: unknown[]): Promise<void> {
    const { error } = await this.supabaseClientService
      .getClient()
      .from('notes')
      .update({ title, content_json: contentJson, updated_at: new Date().toISOString() })
      .eq('id', noteId);

    if (error) {
      throw error;
    }
  }

  public async uploadNoteImage(noteId: string, file: File): Promise<NoteImageRecord> {
    const mimeType = file.type || 'image/jpeg';
    const createdAt = new Date().toISOString();

    try {
      const db = await this.openImageDb();

      if (db) {
        await this.putLocalImage(db, {
          noteId,
          blob: file,
          mimeType,
          createdAt
        });

        localStorage.removeItem(this.localImageKey(noteId));

        return {
          id: `local-${noteId}`,
          noteId,
          storagePath: `local://indexeddb/${noteId}`,
          publicUrl: URL.createObjectURL(file),
          mimeType,
          createdAt
        };
      }
    } catch (error) {
      if (this.isQuotaExceededError(error)) {
        throw new Error('Image is too large for local device storage. Try a smaller image or lower resolution.');
      }

      throw error;
    }

    try {
      const dataUrl = await this.readFileAsDataUrl(file);
      const legacyRecord: NoteImageRecord = {
        id: `local-${noteId}`,
        noteId,
        storagePath: `local://${noteId}`,
        publicUrl: dataUrl,
        mimeType,
        createdAt
      };

      localStorage.setItem(this.localImageKey(noteId), JSON.stringify(legacyRecord));
      return legacyRecord;
    } catch (error) {
      if (this.isQuotaExceededError(error)) {
        throw new Error('Image is too large for local device storage. Try a smaller image or lower resolution.');
      }

      throw error;
    }
  }

  public async getPrimaryImage(noteId: string): Promise<NoteImageRecord | null> {
    const db = await this.openImageDb();

    if (db) {
      const localImage = await this.getLocalImage(db, noteId);

      if (localImage) {
        return {
          id: `local-${noteId}`,
          noteId,
          storagePath: `local://indexeddb/${noteId}`,
          publicUrl: URL.createObjectURL(localImage.blob),
          mimeType: localImage.mimeType,
          createdAt: localImage.createdAt
        };
      }
    }

    const raw = localStorage.getItem(this.localImageKey(noteId));

    if (!raw) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<NoteImageRecord>;

      if (!parsed.publicUrl || typeof parsed.publicUrl !== 'string') {
        return null;
      }

      return {
        id: String(parsed.id ?? `local-${noteId}`),
        noteId,
        storagePath: String(parsed.storagePath ?? `local://${noteId}`),
        publicUrl: parsed.publicUrl,
        mimeType: String(parsed.mimeType ?? 'image/jpeg'),
        createdAt: String(parsed.createdAt ?? new Date().toISOString())
      };
    } catch {
      return null;
    }
  }

  public async createProcessingRun(input: NewProcessingRunInput): Promise<ProcessingRunRecord> {
    const client = this.supabaseClientService.getClient();
    const user = await this.ensureSignedInUser();

    const { data, error } = await client
      .from('processing_runs')
      .insert({
        note_id: input.noteId,
        user_id: user.id,
        provider: input.provider,
        status: input.status ?? 'uploading',
        input_image_url: 'local-only',
        started_at: new Date().toISOString()
      })
      .select('*')
      .single();

    if (error) {
      throw error;
    }

    return this.mapProcessingRun(data);
  }

  public async updateProcessingRunStatus(runId: string, status: ProcessingStage, errorMessage?: string): Promise<void> {
    const payload: Record<string, unknown> = {
      status,
      error_message: errorMessage ?? null
    };

    if (status === 'ready' || status === 'failed') {
      payload['completed_at'] = new Date().toISOString();
    }

    const { error } = await this.supabaseClientService
      .getClient()
      .from('processing_runs')
      .update(payload)
      .eq('id', runId);

    if (error) {
      throw error;
    }
  }

  public async getLatestProcessingRun(noteId: string): Promise<ProcessingRunRecord | null> {
    const { data, error } = await this.supabaseClientService
      .getClient()
      .from('processing_runs')
      .select('*')
      .eq('note_id', noteId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return data ? this.mapProcessingRun(data) : null;
  }

  public async saveOcrResult(input: NewOcrResultInput): Promise<OcrResultRecord> {
    const { data, error } = await this.supabaseClientService
      .getClient()
      .from('ocr_results')
      .insert({
        run_id: input.runId,
        note_id: input.noteId,
        provider: input.provider,
        raw_output: input.rawOutput,
        corrected_output: input.correctedOutput,
        extracted_text: input.extractedText,
        confidence: input.confidence,
        version: input.version
      })
      .select('*')
      .single();

    if (error) {
      throw error;
    }

    return this.mapOcrResult(data);
  }

  public async saveDocumentStructure(input: NewDocumentStructureInput): Promise<DocumentStructureRecord> {
    const { data, error } = await this.supabaseClientService
      .getClient()
      .from('document_structures')
      .insert({
        run_id: input.runId,
        note_id: input.noteId,
        structured_output: input.structuredOutput,
        blocknote_json: input.blocknoteJson,
        version: input.version
      })
      .select('*')
      .single();

    if (error) {
      throw error;
    }

    return this.mapDocumentStructure(data);
  }

  private mapNote(row: Record<string, unknown>): NoteRecord {
    return {
      id: String(row['id']),
      userId: String(row['user_id']),
      title: String(row['title'] ?? 'Untitled'),
      contentJson: Array.isArray(row['content_json']) ? row['content_json'] : [],
      metadata: (row['metadata'] as Record<string, unknown>) ?? {},
      createdAt: String(row['created_at']),
      updatedAt: String(row['updated_at'])
    };
  }

  private localImageKey(noteId: string): string {
    return `${this.localImageStoragePrefix}${noteId}`;
  }

  private async openImageDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') {
      return null;
    }

    if (this.imageDbPromise) {
      return this.imageDbPromise;
    }

    this.imageDbPromise = new Promise<IDBDatabase | null>((resolve, reject) => {
      const request = indexedDB.open(this.imageDbName, 1);

      request.onupgradeneeded = () => {
        const database = request.result;

        if (!database.objectStoreNames.contains(this.imageStoreName)) {
          database.createObjectStore(this.imageStoreName, { keyPath: 'noteId' });
        }
      };

      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => database.close();
        resolve(database);
      };

      request.onerror = () => reject(request.error ?? new Error('Failed to open local image database.'));
    });

    return this.imageDbPromise;
  }

  private async putLocalImage(
    db: IDBDatabase,
    entry: { noteId: string; blob: Blob; mimeType: string; createdAt: string }
  ): Promise<void> {
    const transaction = db.transaction(this.imageStoreName, 'readwrite');
    const store = transaction.objectStore(this.imageStoreName);
    store.put(entry);

    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Failed to save image locally.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('Saving local image was aborted.'));
    });
  }

  private async getLocalImage(
    db: IDBDatabase,
    noteId: string
  ): Promise<{ noteId: string; blob: Blob; mimeType: string; createdAt: string } | null> {
    const transaction = db.transaction(this.imageStoreName, 'readonly');
    const store = transaction.objectStore(this.imageStoreName);
    const request = store.get(noteId);

    const value = await new Promise<unknown>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Failed to read local image.'));
    });

    if (!value || typeof value !== 'object') {
      return null;
    }

    const row = value as Record<string, unknown>;
    const blob = row['blob'];

    if (!(blob instanceof Blob)) {
      return null;
    }

    return {
      noteId,
      blob,
      mimeType: typeof row['mimeType'] === 'string' ? row['mimeType'] : 'image/jpeg',
      createdAt: typeof row['createdAt'] === 'string' ? row['createdAt'] : new Date().toISOString()
    };
  }

  private isQuotaExceededError(error: unknown): boolean {
    if (error instanceof DOMException) {
      return error.name === 'QuotaExceededError' || error.code === 22;
    }

    if (error instanceof Error) {
      return /quota/i.test(error.message);
    }

    return false;
  }

  private async readFileAsDataUrl(file: File): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
          return;
        }

        reject(new Error('Failed to convert image file to data URL.'));
      };

      reader.onerror = () => reject(reader.error ?? new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });
  }

  private mapProcessingRun(row: Record<string, unknown>): ProcessingRunRecord {
    return {
      id: String(row['id']),
      noteId: String(row['note_id']),
      userId: String(row['user_id']),
      provider: String(row['provider']),
      status: this.readProcessingStage(row['status']),
      inputImageUrl: String(row['input_image_url'] ?? ''),
      errorMessage: typeof row['error_message'] === 'string' ? row['error_message'] : undefined,
      startedAt: typeof row['started_at'] === 'string' ? row['started_at'] : undefined,
      completedAt: typeof row['completed_at'] === 'string' ? row['completed_at'] : undefined,
      createdAt: String(row['created_at']),
      updatedAt: String(row['updated_at'])
    };
  }

  private mapOcrResult(row: Record<string, unknown>): OcrResultRecord {
    return {
      id: String(row['id']),
      runId: String(row['run_id']),
      noteId: String(row['note_id']),
      provider: String(row['provider']),
      rawOutput: row['raw_output'],
      correctedOutput: row['corrected_output'],
      extractedText: String(row['extracted_text'] ?? ''),
      confidence: Number(row['confidence'] ?? 0),
      version: Number(row['version'] ?? 1),
      createdAt: String(row['created_at'])
    };
  }

  private mapDocumentStructure(row: Record<string, unknown>): DocumentStructureRecord {
    return {
      id: String(row['id']),
      runId: String(row['run_id']),
      noteId: String(row['note_id']),
      structuredOutput: row['structured_output'],
      blocknoteJson: Array.isArray(row['blocknote_json']) ? row['blocknote_json'] : [],
      version: Number(row['version'] ?? 1),
      createdAt: String(row['created_at'])
    };
  }

  private async ensureSignedInUser(): Promise<{ id: string }> {
    const { data: userData, error: userError } = await this.supabaseClientService.getClient().auth.getUser();

    if (userError) {
      throw userError;
    }

    if (!userData.user) {
      throw new Error('You must be signed in to perform this action.');
    }

    return { id: userData.user.id };
  }

  private readProcessingStage(status: unknown): ProcessingStage {
    switch (status) {
      case 'uploading':
      case 'processing-image':
      case 'extracting-text':
      case 'understanding-structure':
      case 'building-note':
      case 'ready':
      case 'failed':
        return status;
      default:
        return 'uploading';
    }
  }
}
