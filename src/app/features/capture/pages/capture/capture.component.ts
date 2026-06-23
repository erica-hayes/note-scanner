import { Component, Inject } from '@angular/core';
import { Router } from '@angular/router';
import { NOTE_STORAGE } from '../../../../core/config/injection-tokens';
import { NoteStorage } from '../../../../services/storage/note-storage.interface';

@Component({
  selector: 'app-capture',
  templateUrl: './capture.component.html',
  styleUrl: './capture.component.scss'
})
export class CaptureComponent {
  protected file: File | null = null;
  protected previewUrl: string | null = null;
  protected saveError = '';

  constructor(
    @Inject(NOTE_STORAGE) private readonly noteStorage: NoteStorage,
    private readonly router: Router
  ) {}

  protected onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.file = input.files?.[0] ?? null;

    if (!this.file) {
      this.previewUrl = null;
      return;
    }

    this.previewUrl = URL.createObjectURL(this.file);
  }

  protected async saveImage(): Promise<void> {
    this.saveError = '';

    if (!this.file) {
      this.saveError = 'Please select or capture an image first.';
      return;
    }

    try {
      const note = await this.noteStorage.createNote({
        title: `Scan ${new Date().toLocaleString()}`,
        contentJson: []
      });

      await this.noteStorage.uploadNoteImage(note.id, this.file);
      await this.router.navigate(['/notes', note.id], { queryParams: { process: '1' } });
    } catch (error) {
      this.saveError = error instanceof Error ? error.message : 'Upload failed.';
    }
  }
}
