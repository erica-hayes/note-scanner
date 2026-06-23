# Note Scanner MVP Implementation Plan

## 1. Foundation Setup

1. Configure Supabase project and run migration in `supabase/migrations/20260622000100_init.sql`.
2. Create Storage bucket named `note-images` in Supabase.
3. Set environment values in:
   - `src/environments/environment.ts`
   - `src/environments/environment.development.ts`
4. Validate login flow through `/auth/login`.

## 2. Authentication Hardening

1. Add password reset and email verification UX.
2. Extend profile editing in `/auth/profile`.
3. Add session timeout handling and refresh feedback.
4. Add e2e auth tests.

## 3. Notes MVP Stabilization

1. Add loading and empty states for dashboard/detail/capture flows.
2. Add title/content autosave for note detail.
3. Add optimistic updates and recoverable save errors.
4. Add pagination support to dashboard list/search.

## 4. Capture Experience Upgrade

1. Integrate Cordova camera plugin for richer mobile capture controls.
2. Add image preprocessing placeholders (crop, rotate, contrast).
3. Store image metadata (resolution, source device, capture orientation).
4. Add upload retry queue for unstable mobile networks.

## 5. OCR Pipeline Activation

1. Replace `PaddleOCRProvider` stub with a real backend/API call.
2. Implement `extractLayout`, `detectCheckboxes`, `detectHierarchy` outputs.
3. Persist OCR raw payloads to `processing_jobs.output_payload`.
4. Trigger OCR jobs asynchronously after image upload.

## 6. AI Processing Layer

1. Replace `NoopNoteProcessorService` with real processing:
   - spell correction
   - shorthand expansion
   - structural cleanup
   - categorization
2. Track confidence/quality metrics per stage.
3. Add user-level AI preferences in profile preferences JSON.

## 7. BlockNote Conversion Quality

1. Improve `DefaultBlockNoteMapper` mapping for headings, bullets, tasks, nesting.
2. Build round-trip tests for structured note conversion.
3. Add merge strategy to preserve user edits against regenerated blocks.

## 8. Search and Knowledge Graph Foundations

1. Add full text and semantic-friendly metadata columns/indexes.
2. Add tag/category extraction persistence.
3. Add filters by tag, status, project, and date.
4. Add export adapters for markdown/json/pdf pipelines.

## 9. Testing and Quality Gates

1. Add unit tests for services and mappers.
2. Add integration tests for note creation and capture flow.
3. Add security tests for RLS policy behavior.
4. Add CI for lint/build/test and migration validation.

## 10. Mobile Release Preparation

1. Add Cordova Android/iOS platform-specific config.
2. Configure app icons/splash screens and permissions.
3. Add offline-friendly caching strategy for notes and images.
4. Run device QA on low-end Android and modern iOS devices.
