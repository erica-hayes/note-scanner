import { Component, Inject, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NOTE_STORAGE } from '../../../../core/config/injection-tokens';
import { NoteStorage } from '../../../../services/storage/note-storage.interface';
import { NoteRecord } from '../../../../shared/models/note.models';

@Component({
  selector: 'app-notes-dashboard',
  imports: [FormsModule, RouterLink, DatePipe],
  templateUrl: './notes-dashboard.component.html',
  styleUrl: './notes-dashboard.component.scss'
})
export class NotesDashboardComponent implements OnInit {
  protected notes: NoteRecord[] = [];
  protected searchQuery = '';

  constructor(@Inject(NOTE_STORAGE) private readonly noteStorage: NoteStorage) {}

  public async ngOnInit(): Promise<void> {
    this.notes = await this.noteStorage.getRecentNotes();
  }

  protected async onSearch(): Promise<void> {
    this.notes = this.searchQuery.trim()
      ? await this.noteStorage.searchNotes(this.searchQuery.trim())
      : await this.noteStorage.getRecentNotes();
  }
}
