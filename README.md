# Note Scanner MVP

Mobile-first note scanning and knowledge management MVP built with Angular 20, Bootstrap 5, Supabase, Cordova, TypeScript, SCSS, and BlockNote core.

## Tech Stack

- Angular 20+ (standalone components + Router)
- Bootstrap 5 + SCSS
- Supabase (Auth, Postgres, Storage)
- Cordova host project for mobile packaging
- BlockNote core editor integration
- TypeScript strict mode
- OCR provider abstraction with PaddleOCR integration hooks

## Current MVP Capabilities (Phase 1)

- Supabase Auth with email/password
- Protected application shell + route guards
- Notes dashboard with search + recent notes
- Capture note image via mobile camera/file input
- Local-only image storage on device (not persisted in Supabase)
- Note detail page with original image + editable BlockNote content
- Extracted OCR text + BlockNote JSON persistence in Supabase
- Settings placeholders for OCR provider, AI processing, export format
- Pluggable OCR/AI/storage architecture via interfaces + DI tokens

## OCR + Document Understanding Pipeline (Phase 2)

Implemented staged pipeline:

- Image preprocessing (auto rotation, contrast enhancement, grayscale, noise reduction, perspective hook)
- PaddleOCR extraction (`extractText`, `extractLayout`, `detectCheckboxes`, `detectHierarchy`)
- Layout analysis preserving coordinates and line numbers (`TextBlock`)
- Checkbox/task detection (`TaskItem`) including checkbox symbols and checked states
- Hierarchy and indentation analysis (`StructuredNode` tree)
- Optional text correction pipeline with correction audit trail
- Note classification (Task, Idea, Project, General)
- Structured BlockNote mapping with headings, nested bullets, and checklists
- Persisted run artifacts (`processing_runs`, `ocr_results`, `document_structures`)

## Project Structure

```text
src/app
	core/
		config/
		guards/
		layout/
		services/
	shared/
		components/blocknote-editor/
		models/
	features/
		auth/pages/login
		auth/pages/profile
		notes/pages/dashboard
		notes/pages/detail
		capture/pages/capture
		settings/pages/settings
	services/
		ocr/
		ai/
		storage/
		notes/

supabase/migrations/
cordova/
```

## Routing

- `/auth/login`
- `/notes`
- `/notes/:id`
- `/capture`
- `/settings`
- `/auth/profile`

## Core Interfaces

- `OCRProvider`
	- `extractText(imageUrl)`
	- `extractLayout(imageUrl)`
	- `detectCheckboxes(imageUrl)`
	- `detectHierarchy(imageUrl)`
- `NoteProcessor`
	- `spellCorrect(input)`
	- `expandShorthand(input)`
	- `cleanupAndCategorize(input)`
- `NoteStorage`
	- note CRUD + image upload operations
- `BlockNoteMapper`
	- OCR/structured note conversion to and from BlockNote blocks

## Supabase Schema

Migration: `supabase/migrations/20260622000100_init.sql`

Tables:

- `profiles`
- `notes`
- `note_images`
- `processing_jobs`
- `processing_runs`
- `ocr_results`
- `document_structures`

Includes:

- RLS policies for per-user data access
- triggers for `updated_at`
- auto profile creation on new auth user
- schema fields designed for future OCR + AI pipeline metadata

## Environment Configuration

Set your Supabase credentials in:

- `src/environments/environment.ts`
- `src/environments/environment.development.ts`

Keys:

- `supabaseUrl`
- `supabaseAnonKey`
- `notesImageBucket`
- `paddleOcrBaseUrl`

`paddleOcrBaseUrl` should point to your OCR proxy base URL. If left empty, the app defaults to:

- `${supabaseUrl}/functions/v1/paddle-ocr`

## PaddleOCR Edge Function (Recommended)

The repository includes a Supabase Edge Function proxy at `supabase/functions/paddle-ocr`.

Store provider credentials as Supabase secrets (never in Angular env files):

```bash
supabase secrets set \
	PADDLE_OCR_UPSTREAM_BASE_URL="https://your-paddle-ocr-host" \
	PADDLE_OCR_API_KEY="your-real-key"
```

Deploy the function:

```bash
supabase functions deploy paddle-ocr
```

The proxy exposes:

- `POST /extract-text`
- `POST /extract-layout`
- `POST /detect-checkboxes`
- `POST /detect-hierarchy`

via base URL:

- `https://<project-ref>.supabase.co/functions/v1/paddle-ocr`

Each endpoint accepts `{ "imageUrl": "..." }`.

## Processing UX

After image upload, the note detail page shows pipeline status stages:

- Uploading
- Processing Image
- Extracting Text
- Understanding Structure
- Building Note
- Ready

Processing is asynchronous and the editor remains interactive.

## OCR Test Fixtures

Sample image fixtures for validation are in `public/test-images/`:

- `clean-handwritten-note.svg`
- `messy-handwritten-note.svg`
- `task-list-checkboxes.svg`
- `meeting-notes-sections.svg`
- `nested-bullets.svg`
- `mixed-content-page.svg`

## Local Development

Install dependencies:

```bash
npm install
```

Run app:

```bash
npm start
```

Build:

```bash
npm run build
```

## Cordova Workflow

Cordova project exists in `cordova/`.

Build Angular + sync assets:

```bash
npm run build
npm run cordova:sync
```

Run Android:

```bash
npm run cordova:android
```

Run iOS:

```bash
npm run cordova:ios
```

See `cordova/README.md` for platform setup details.

## OCR / AI Roadmap Hooks

- `PaddleOCRProvider` supports external PaddleOCR endpoint integration
- `OcrPipelineService` orchestrates staged preprocess/OCR/understanding/mapping flow
- swap OCR providers by changing `OCR_PROVIDER` binding in `app.config.ts`
- add additional text-correction strategies via `TextCorrectionService.registerStrategy(...)`

## Implementation Plan

Detailed phase-by-phase execution plan is documented in `docs/IMPLEMENTATION_PLAN.md`.
