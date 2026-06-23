import { ApplicationConfig, APP_INITIALIZER, provideBrowserGlobalErrorListeners, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { BLOCKNOTE_MAPPER, NOTE_PROCESSOR, NOTE_STORAGE, OCR_PROVIDER } from './core/config/injection-tokens';
import { NoopNoteProcessorService } from './services/ai/noop-note-processor.service';
import { routes } from './app.routes';
import { DefaultBlockNoteMapper } from './services/notes/default-blocknote.mapper';
import { PaddleOCRProvider } from './services/ocr/paddle-ocr.provider';
import { SupabaseNoteStorageService } from './services/storage/supabase-note-storage.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    { provide: OCR_PROVIDER, useClass: PaddleOCRProvider },
    { provide: NOTE_PROCESSOR, useClass: NoopNoteProcessorService },
    { provide: NOTE_STORAGE, useClass: SupabaseNoteStorageService },
    { provide: BLOCKNOTE_MAPPER, useClass: DefaultBlockNoteMapper },
    {
      provide: APP_INITIALIZER,
      multi: true,
      deps: [AuthService],
      useFactory: (authService: AuthService) => () => authService.ensureInitialized()
    }
  ]
};
