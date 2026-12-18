# Project Amber MVP

## AI disclosure

I used AI for a substantial part of the app while I was learning Expo for the first time. That included the visuals and the export screen. I tried implementing the Cloudflare Workers backend myself.

AI is also a feature of the product. When a backend URL and token are configured, the app sends session entries (notes, transcripts and selected video frames) to the Worker in `amber-backend/`, which calls Anthropic models for frame ranking, moment scoring and summaries, and Deepgram for transcription. With no backend configured, those features are off and the rest of the app works locally.

Project Amber is an automated documentation app for people doing complex, iterative technical work who need to turn that work into formal documentation over time. It allows users to quickly capture photos, mock voice notes, and text observations without disrupting their workflow, organizing everything into continuous "Sessions" underneath "Projects."

<br/>

## 🚀 Setup Instructions

This app is built using **Expo**, **React Native**, and **Expo Router**.

### Prerequisites
- Node.js (v18+)
- Expo Go app on your iOS or Android device

### Running the App
1. Open a terminal to this project directory.
2. Ensure dependencies are installed by running:
   ```bash
   npm install
   ```
3. Start the Expo development server:
   ```bash
   npx expo start
   ```
4. Scan the QR code shown in your terminal using the **Expo Go** app on your phone.

<br/>

## Backend (`amber-backend/`)

A Cloudflare Worker (Hono, TypeScript) with a D1 database and three KV namespaces. It is optional: the app runs without it.

1. `cd amber-backend && npm install`
2. `wrangler.toml` has placeholder IDs, which are enough for local runs. To deploy, replace the `database_id` and the three KV `id` values with your own (`npx wrangler d1 create amber`, `npx wrangler kv namespace create TOKENS`, and the same for `CONFIG` and `DRAFTS`).
3. Create the tables on a new database: `npm run db:local` (local) or `npm run db:remote` (deployed). `schema.sql` is current; the files in `migrations/` are only for databases created before 2026-05-05.
4. Provide your own keys. Locally, put `ANTHROPIC_API_KEY` and `DEEPGRAM_API_KEY` in `amber-backend/.dev.vars` (git-ignored). Deployed, use `npx wrangler secret put` for each.
5. Add a bearer token to the `TOKENS` namespace, for example `npx wrangler kv key put --binding TOKENS --local "my-token" '{"owner":"me","dailyTokenBudget":0}'` (use `--remote` for the deployed namespace).
6. Run `npm run dev` and, in another terminal, `AMBER_BACKEND_URL=http://127.0.0.1:8787 AMBER_BACKEND_TOKEN=my-token npm run smoke`. `npm run typecheck` checks the types.
7. In the app, set the backend URL (the `EXPO_PUBLIC_AMBER_BACKEND_URL` variable, `extra.AMBER_BACKEND_URL` in `app.json`, or the field in Settings) and enter the token in Settings. `extra.AMBER_BACKEND_URL` in `app.json` is empty until you set it.

Summaries, frame ranking and transcription need live Anthropic and Deepgram accounts; the smoke test only exercises them when `AMBER_SMOKE_SUMMARIZE=1`.

## 🏗️ Architecture & Data Model

- **Framework**: Expo + React Native with Expo Router (`app/` directory).
- **Styling**: Vanilla React Native `StyleSheet` emphasizing a Bento-grid UI aesthetic using tokens defined in `src/styles/theme.ts`.
- **Storage**: Local persistence using `@react-native-async-storage/async-storage`.
- **State Management**: Simple helper methods in `src/store/storage.ts` act as our data layer. 

### Key Screens
- **`/` (Home Dashboard)**: A minimal bento-style dashboard showing recent sessions and quick actions.
- **`/projects`**: A list of active projects and a flow to create new ones.
- **`/projects/[id]`**: Detail view for a specific project, including its references/materials and session history.
- **`/session/capture`**: The core active capture view. Allows taking photos, recording temporary mock audio, and adding text notes.
- **`/session/[id]`**: Chronological timeline of a completed session.
- **`/session/export`**: A plaintext structured exporter that categorizes notes and mock transcripts into useful documentation headers.

<br/>

## 🔮 Future Improvements

Because this is an MVP designed for a quick proof of concept, certain complex backend features have been mocked. Here is how they can be upgraded for production:

1. **Real Speech-to-Text**: 
   - Currently, voice notes save the audio file locally and generate a mock `[Mock Transcript]` string to demonstrate the UX flow.
   - *Upgrade*: Integrate an API (e.g., OpenAI Whisper or Google Speech-to-Text). During `handleToggleRecording` in `capture.tsx`, base64 encode the `uri` and send it to the transcription API, saving the resulting string to the `AudioEntry.transcript` database field.
2. **Cloud Synchronization**:
   - Currently, all data lives in `AsyncStorage` on the device.
   - *Upgrade*: Swap `src/store/storage.ts` with a robust backend service like Supabase or Firebase. Entries would sync offline-first using tools like WatermelonDB or React Query.
3. **Custom Templates**:
   - Currently, templates are hardcoded constants in `storage.ts`.
   - *Upgrade*: Build a Template Builder UI that saves custom JSON schemas to the database. The `export.tsx` algorithm would then map captured entry tags to specific fields in the user's custom schema.
4. **Media Storage**:
   - Currently, camera URI paths are saved directly. This breaks if the device clears its cache.
   - *Upgrade*: Copy the `uri` from Expo ImagePicker into `FileSystem.documentDirectory` to guarantee permanence, or upload to an S3 bucket and save the public string.
