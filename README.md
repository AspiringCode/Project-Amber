# Project Amber MVP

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
