# CodeNarrator AI - System Architecture and Feature Documentation

## 1. High-Level Overview

### 1.1 Product Summary

CodeNarrator AI is a zero-config VS Code extension that automatically scans codebases, generates demo scripts using AI, and delivers voice-guided interactive walkthroughs. It supports two modes: **Developer Walkthroughs** (code navigation with explanations) and **End-User Demos** (browser automation for web applications).

### 1.2 Technology Stack

| Layer | Technology |
|-------|------------|
| **Runtime** | VS Code Extension Host (Node.js) |
| **Language** | TypeScript 5.2+ |
| **AI Providers** | OpenAI (GPT-4o), Groq (Llama 3.3 70B) |
| **Speech-to-Text** | Whisper API (OpenAI/Groq), VS Code Speech Extension |
| **Text-to-Speech** | Web Speech API (Browser SpeechSynthesis) |
| **Browser Automation** | Playwright (Chromium) |
| **UI** | VS Code Webview (HTML/CSS/JS) |

### 1.3 Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          VS Code Extension Host                              │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌──────────────────┐   ┌──────────────────┐   ┌──────────────────┐         │
│  │     Scanner      │   │   DemoPlayer     │   │   BrowserDemo    │         │
│  │     Service      │   │    Service       │   │    Service       │         │
│  │                  │   │                  │   │                  │         │
│  │ • Project scan   │   │ • File navigation│   │ • Playwright     │         │
│  │ • AI generation  │   │ • Code highlight │   │ • Click/Type     │         │
│  │ • Q&A handling   │   │ • Speech sync    │   │ • Navigation     │         │
│  └────────┬─────────┘   └────────┬─────────┘   └────────┬─────────┘         │
│           │                      │                      │                    │
│  ┌────────┴──────────────────────┴──────────────────────┴─────────┐         │
│  │                                                                 │         │
│  │                        extension.ts                             │         │
│  │                      (Orchestrator)                             │         │
│  │                                                                 │         │
│  │  • Command registration    • Message routing                    │         │
│  │  • State management        • Service coordination               │         │
│  │                                                                 │         │
│  └────────────────────────────────┬────────────────────────────────┘         │
│                                   │                                          │
│  ┌────────────────────────────────┴────────────────────────────────┐         │
│  │                                                                 │         │
│  │                    SidebarProvider (Webview)                    │         │
│  │                                                                 │         │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │         │
│  │  │    TTS      │  │    STT      │  │     UI      │             │         │
│  │  │  (speak)    │  │  (listen)   │  │  Controls   │             │         │
│  │  └─────────────┘  └─────────────┘  └─────────────┘             │         │
│  │                                                                 │         │
│  └─────────────────────────────────────────────────────────────────┘         │
│                                                                              │
│  ┌──────────────────┐   ┌──────────────────┐   ┌──────────────────┐         │
│  │  WhisperService  │   │ VoiceInputService│   │AudioRecorderSvc  │         │
│  │                  │   │                  │   │                  │         │
│  │ • Groq/OpenAI    │   │ • VS Code Speech │   │ • Browser mic    │         │
│  │ • Transcription  │   │ • Extension mgmt │   │ • HTTP server    │         │
│  └──────────────────┘   └──────────────────┘   └──────────────────┘         │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
                    ┌─────────────────────────────────┐
                    │        External Services        │
                    ├─────────────────────────────────┤
                    │  • OpenAI API (GPT-4o, Whisper) │
                    │  • Groq API (Llama, Whisper)    │
                    │  • User's Web Application       │
                    └─────────────────────────────────┘
```

### 1.4 Data Flow

```
User Action                Processing                          Output
───────────────────────────────────────────────────────────────────────────

[Generate Demo] ──────► Scanner.generateDemoScript() ──────► DemoScript JSON
                              │
                              ├─► analyzeProject()
                              ├─► getFileTree()
                              ├─► identifyKeyFiles() ──► AI API
                              ├─► readKeyFiles()
                              ├─► generateSteps() ──► AI API
                              └─► generateUserSteps() ──► AI API

[Dev Walkthrough] ────► DemoPlayer.play() ─────────────────► Code + Voice
                              │
                              ├─► Open file in editor
                              ├─► Highlight lines
                              ├─► Speak explanation ──► Webview TTS
                              └─► Wait for speech finish

[End-User Demo] ──────► BrowserDemo.play() ────────────────► Browser + Voice
                              │
                              ├─► Launch Chromium
                              ├─► Navigate/Click/Type
                              ├─► Speak explanation ──► Webview TTS
                              └─► Wait for speech finish

[Ask Question] ───────► handleUserQuestion() ──────────────► Voice Answer
                              │
                              ├─► Pause demo
                              ├─► Get current context
                              ├─► Query AI ──► AI API
                              ├─► Speak answer ──► Webview TTS
                              └─► Prompt to continue
```

---

## 2. Core Services

### 2.1 Scanner Service (`src/services/scanner.ts`)

**Purpose:** Analyzes the codebase and generates AI-powered demo scripts.

#### Key Methods

| Method | Description |
|--------|-------------|
| `generateDemoScript(rootPath, apiKey)` | Main entry point - orchestrates full scan |
| `analyzeProject(rootPath)` | Detects project type, frameworks, languages |
| `getFileTree(rootPath, maxDepth)` | Builds filtered directory tree |
| `identifyKeyFiles(fileTree, analysis)` | AI selects important files |
| `generateSteps(fileContents, analysis)` | AI creates developer walkthrough steps |
| `generateUserSteps(analysis, fileContents)` | AI creates browser demo steps |
| `answerQuestion(question, context, apiKey)` | Handles Q&A during demos |
| `detectPort(rootPath)` | Auto-detects application port |

#### AI Provider Configuration

```typescript
const PROVIDERS = {
    openai: {
        baseURL: 'https://api.openai.com/v1',
        model: 'gpt-4o'
    },
    groq: {
        baseURL: 'https://api.groq.com/openai/v1',
        model: 'llama-3.3-70b-versatile'
    }
};
```

#### Token Limits (Groq Free Tier Optimization)

| Constant | Value | Purpose |
|----------|-------|---------|
| `MAX_FILE_CONTENT_LENGTH` | 2500 | Truncates file content |
| `MAX_KEY_FILES` | 4 | Limits files analyzed |
| `MAX_FILE_TREE_LENGTH` | 1500 | Truncates directory tree |

#### Port Detection Sources

1. `.env` file (`PORT=...`)
2. `.env.local` file
3. `package.json` scripts (`-p`, `--port`, `PORT=`)
4. `vite.config.js/ts` (`port: ...`)
5. Server files (`.listen(PORT)`)

---

### 2.2 DemoPlayer Service (`src/services/demoPlayer.ts`)

**Purpose:** Orchestrates developer code walkthroughs with synchronized speech.

#### State Management

```typescript
private isPlaying: boolean = false;
private isPaused: boolean = false;
private currentStepIndex: number = 0;
private demoScript: DemoScript | null = null;
private waitingForStepSpeech: boolean = false;
```

#### Key Methods

| Method | Description |
|--------|-------------|
| `play(script, sidebar, mode)` | Starts the walkthrough |
| `playStep(step, index, total)` | Executes a single step |
| `onSpeechFinished()` | Callback when TTS completes |
| `nextStep()` / `previousStep()` | Navigation controls |
| `pause()` / `resume()` | Playback controls |
| `stop()` | Ends demo and cleans up |
| `getCurrentContext()` | Returns context for Q&A |

#### Step Execution Flow

```
playStep()
    │
    ├─► Open file (vscode.workspace.openTextDocument)
    │
    ├─► Show in editor (vscode.window.showTextDocument)
    │
    ├─► Calculate highlight range
    │
    ├─► Apply decoration (editor.setDecorations)
    │
    ├─► Scroll to range (editor.revealRange)
    │
    ├─► Set selection (editor.selection)
    │
    ├─► Send speak command to webview
    │
    └─► waitForSpeech() ─► Promise resolves on 'speechFinished'
```

---

### 2.3 BrowserDemo Service (`src/services/browserDemo.ts`)

**Purpose:** Automates browser interactions for end-user demonstrations.

#### Playwright Configuration

```typescript
this.browser = await chromium.launch({
    headless: false,
    slowMo: 100,
    args: ['--start-maximized']
});

const context = await this.browser.newContext({
    viewport: { width: 1280, height: 720 }
});
```

#### Supported Actions

| Action | Parameters | Description |
|--------|------------|-------------|
| `navigate` | `url` | Navigates to relative path |
| `click` | `selector` | Clicks element with highlight |
| `type` | `selector`, `value` | Fills input field |
| `scroll` | - | Scrolls page down 300px |
| `wait` | `waitTime` | Pauses execution |
| `hover` | `selector` | Hovers over element |

#### Element Highlighting

```typescript
await this.page.evaluate((sel: string) => {
    const element = document.querySelector(sel);
    if (element) {
        element.style.outline = '3px solid #FFD700';
        element.style.outlineOffset = '2px';
        setTimeout(() => {
            element.style.outline = originalOutline;
        }, 2000);
    }
}, selector);
```

---

### 2.4 WhisperService (`src/services/whisperService.ts`)

**Purpose:** Provides speech-to-text transcription via Whisper API.

#### Available Models

| Model ID | Provider | Description |
|----------|----------|-------------|
| `whisper-1` | OpenAI | Whisper large-v2 |
| `whisper-large-v3` | Groq | Best accuracy |
| `whisper-large-v3-turbo` | Groq | Faster inference |
| `distil-whisper-large-v3-en` | Groq | Fastest, English-only |

#### Transcription Options

```typescript
interface TranscribeOptions {
    audioData: string;      // Base64 encoded
    mimeType?: string;      // audio/webm, audio/mp3, etc.
    language?: string;      // 'en', 'es', 'auto', etc.
}
```

#### Supported Languages

`auto`, `en`, `es`, `fr`, `de`, `it`, `pt`, `nl`, `ja`, `zh`, `ko`, `ru`, `ar`, `hi`

---

### 2.5 VoiceInputService (`src/services/voiceInputService.ts`)

**Purpose:** Integrates with VS Code Speech extension for local STT.

#### Key Features

- Checks for `ms-vscode.vscode-speech` extension
- Prompts installation if not present
- Falls back to text input
- Uses local on-device processing (no API key required)

#### Voice Status

```typescript
interface VoiceStatus {
    speechExtensionInstalled: boolean;
    whisperApiConfigured: boolean;
    preferredMethod: 'vscode-speech' | 'whisper-api' | 'text-only';
    speechLanguage: string;
}
```

---

### 2.6 AudioRecorderService (`src/services/audioRecorderService.ts`)

**Purpose:** Provides browser-based microphone recording as webview fallback.

#### How It Works

1. Starts local HTTP server on random port
2. Opens browser page with microphone access
3. Records audio using MediaRecorder API
4. Posts Base64 audio to `/audio` endpoint
5. Triggers callback with audio data

#### Server Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/` | GET | Serves recording HTML page |
| `/audio` | POST | Receives recorded audio |
| `/cancel` | POST | User cancelled recording |

---

## 3. Webview UI (`src/webview/sidebarProvider.ts`)

### 3.1 Structure

The sidebar is a single HTML page with inline CSS and JavaScript, served via `resolveWebviewView()`.

### 3.2 UI Sections

| Section | Purpose |
|---------|---------|
| Header | Branding and description |
| Status Box | Current operation status |
| Generate Section | "Scan & Generate Demo" button |
| Mode Section | Developer/End-User mode selection |
| Progress Section | Playback progress and controls |
| Voice Section | Microphone button and text input |
| Settings Link | Opens VS Code settings |

### 3.3 Message Protocol

#### Webview → Extension

| Command | Payload | Description |
|---------|---------|-------------|
| `generate` | - | Start demo generation |
| `startDevDemo` | - | Start developer walkthrough |
| `startUserDemo` | - | Start end-user demo |
| `stopDemo` | - | Stop current demo |
| `pauseDemo` | - | Pause playback |
| `resumeDemo` | - | Resume playback |
| `nextStep` | - | Skip to next step |
| `previousStep` | - | Go to previous step |
| `userQuestion` | `text` | User asked a question |
| `speechFinished` | - | TTS completed |
| `transcribeAudio` | `audioData`, `mimeType` | Audio for transcription |
| `startRecording` | - | Request voice input |

#### Extension → Webview

| Command | Payload | Description |
|---------|---------|-------------|
| `speak` | `text` | Trigger TTS |
| `speakWithCallback` | `text` | TTS with callback |
| `status` | `text`, `type` | Update status box |
| `demoGenerated` | `script`, `message` | Generation complete |
| `demoStarted` | `mode` | Demo playback started |
| `stepUpdate` | `currentStep`, `totalSteps`, `step` | Progress update |
| `demoCompleted` | - | Demo finished |
| `demoStopped` | - | Demo stopped |
| `demoPaused` | - | Demo paused |
| `demoResumed` | - | Demo resumed |
| `transcriptionResult` | `text`, `error` | STT result |
| `micNotAvailable` | `text` | Microphone unavailable |

### 3.4 Text-to-Speech Implementation

```javascript
function speak(text, sendAnswerCallback = false) {
    synth.cancel();
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = parseFloat(localStorage.getItem('voiceSpeed') || '1.0');
    
    utterance.onend = () => {
        vscode.postMessage({ command: 'speechFinished' });
        if (sendAnswerCallback) {
            vscode.postMessage({ command: 'answerSpoken' });
        }
    };
    
    setTimeout(() => synth.speak(utterance), 100);
}
```

### 3.5 Audio Recording Implementation

```javascript
async function startRecording() {
    const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: { channelCount: 1, sampleRate: 16000, echoCancellation: true }
    });
    
    mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });
    
    mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunks, { type: mimeType });
        const base64Audio = await blobToBase64(audioBlob);
        vscode.postMessage({ command: 'transcribeAudio', audioData: base64Audio });
    };
    
    mediaRecorder.start(100);
}
```

---

## 4. Data Types (`src/types.ts`)

### 4.1 DemoScript

```typescript
interface DemoScript {
    projectName: string;
    projectType: string;
    generatedAt: string;
    summary: string;
    steps: DemoStep[];
    userSteps?: UserDemoStep[];
    detectedPort?: number;
}
```

### 4.2 DemoStep (Developer Mode)

```typescript
interface DemoStep {
    id: string;
    filePath: string;
    startLine: number;
    endLine: number;
    speechText: string;
    title?: string;
    codeSnippet?: string;
}
```

### 4.3 UserDemoStep (End-User Mode)

```typescript
interface UserDemoStep {
    id: string;
    action: 'navigate' | 'click' | 'type' | 'scroll' | 'wait' | 'hover';
    selector?: string;
    url?: string;
    text?: string;
    value?: string;
    speechText: string;
    waitTime?: number;
}
```

### 4.4 ProjectAnalysis

```typescript
interface ProjectAnalysis {
    name: string;
    type: string;
    frameworks: string[];
    languages: string[];
    entryPoints: string[];
    keyFiles: string[];
    structure: string;
    detectedPort?: number;
}
```

---

## 5. Extension Configuration

### 5.1 Package.json Contributions

#### Commands

| Command ID | Title |
|------------|-------|
| `codenarrator.generateDemo` | Generate Demo Script |
| `codenarrator.startDevDemo` | Start Developer Walkthrough |
| `codenarrator.startUserDemo` | Start End-User Demo |
| `codenarrator.stopDemo` | Stop Demo |
| `codenarrator.setApiKey` | Set API Key |
| `codenarrator.setupVoice` | Setup Voice Input |
| `codenarrator.generateDocumentation` | Generate Application Documentation |

#### Settings

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `codenarrator.aiProvider` | enum | `groq` | OpenAI or Groq |
| `codenarrator.apiKey` | string | `""` | API key |
| `codenarrator.voiceSpeed` | number | `1.0` | Speech speed (0.5-2.0) |
| `codenarrator.autoAdvance` | boolean | `true` | Auto-advance steps |
| `codenarrator.highlightColor` | string | `rgba(255,255,0,0.3)` | Highlight color |
| `codenarrator.appUrl` | string | `http://localhost:3000` | End-user demo URL |
| `codenarrator.whisperModel` | enum | `whisper-large-v3` | STT model |
| `codenarrator.whisperLanguage` | enum | `en` | Speech language |

---

## 6. Feature Documentation

### 6.1 Demo Generation

**Trigger:** Click "Scan & Generate Demo" or run `codenarrator.generateDemo`

**Process:**

1. Validates API key is configured
2. Analyzes project structure
3. Detects frameworks and entry points
4. AI identifies 3-4 key files
5. AI generates 4-6 developer steps
6. AI generates 3-5 end-user steps (for web apps)
7. Saves script to `.codenarrator/demo-script.json`
8. Stores in workspace state

**Output:** `DemoScript` with steps for both modes

---

### 6.2 Developer Walkthrough

**Trigger:** Click "Developer Walkthrough" or run `codenarrator.startDevDemo`

**Behavior:**

1. Speaks introduction
2. For each step:
   - Opens file in editor
   - Highlights specified lines (yellow background)
   - Scrolls to center the code
   - Speaks explanation
   - Waits for speech to complete
3. Speaks conclusion
4. Offers to generate comprehensive documentation

**Controls:**

- ⏮️ Previous step
- ⏸️ Pause/▶️ Resume
- ⏭️ Next step
- ⏹️ Stop

---

### 6.3 Application Documentation Generation

**Trigger:** 
- Click "Generate Application Documentation" button after generating demo
- Automatically offered after completing developer walkthrough
- Run `codenarrator.generateDocumentation` command

**Process:**

1. Analyzes project structure (6-8 key files)
2. Generates Part 1: High-Level Overview
   - Business Logic Summary
   - Architecture Overview with ASCII diagram
   - Technology Stack table
   - Setup & Installation instructions
3. Generates Part 2: Feature Documentation
   - Identifies 3-5 key features
   - For each feature:
     - Workflow Overview
     - Mermaid.js Flowchart
     - File & Function Map table
     - Dependencies list
4. Saves to `.codenarrator/APPLICATION_DOCUMENTATION.md`
5. Opens document in editor

**AI Prompt Used:**

The documentation generator uses a comprehensive prompt that instructs the AI to:

```
Act as a Senior Technical Lead and Documentation Specialist. Generate a comprehensive 
"System Architecture and Feature Documentation" for this application.

Part 1: High-Level Overview
- Business Logic Summary
- Architecture Overview (with diagram)
- Technology Stack table
- Code Setup & Installation

Part 2: Feature Documentation (for each feature)
- Workflow Overview
- Flowchart Logic (Mermaid.js)
- File & Function Map table
- Dependencies list
```

---

### 6.4 End-User Demo

**Trigger:** Click "End-User Demo" or run `codenarrator.startUserDemo`

**Behavior:**

1. Prompts for application URL (if not detected)
2. Launches Chromium browser
3. Navigates to application
4. For each step:
   - Executes action (click, type, scroll, etc.)
   - Highlights element (gold outline)
   - Speaks explanation
5. Leaves browser open for exploration

**Requirements:**

- Application must be running
- Playwright browsers installed (`npx playwright install chromium`)

---

### 6.5 Voice Q&A

**Trigger:** Click mic button or type in input field

**Process:**

1. Pauses current demo
2. Captures question (voice or text)
3. Gets current context (file, lines, explanation)
4. Queries AI for answer
5. Speaks answer
6. Asks "Would you like me to continue?"
7. Handles response:
   - "Yes/Continue" → Resumes demo
   - "No/Stop" → Stays paused

**Context Provided to AI:**

```typescript
{
    currentFile: string,
    currentLines: { start: number, end: number },
    currentExplanation: string,
    recentSteps: DemoStep[]
}
```

---

### 6.6 Voice Input Methods

#### Option 1: VS Code Speech (Recommended)

- Install `ms-vscode.vscode-speech`
- Works offline with local processing
- No API key required
- Integrated into VS Code input boxes

#### Option 2: Whisper API

- Requires API key (OpenAI or Groq)
- Cloud-based transcription
- Multiple language support
- Uses MediaRecorder in webview

#### Option 3: Browser Recording Page

- Fallback when webview mic fails
- Opens separate browser tab
- Full microphone access
- Posts audio to local HTTP server

---

### 6.7 Supported Frameworks

**JavaScript/TypeScript:**
- React, Vue, Angular, Next.js, Svelte, Nuxt, Gatsby, Remix
- Express, NestJS

**Python:**
- Django, Flask, FastAPI

**Detection Source:** `package.json`, `requirements.txt`

---

## 7. Error Handling

### 7.1 API Key Not Configured

```typescript
if (!apiKey) {
    const setKey = await vscode.window.showErrorMessage(
        'API key not configured...',
        'Set API Key'
    );
    if (setKey) await setApiKey();
}
```

### 7.2 File Not Found

```typescript
try {
    document = await vscode.workspace.openTextDocument(filePath);
} catch (e) {
    sidebar.postMessage({
        command: 'speak',
        text: `I couldn't find the file ${step.filePath}. Let me continue...`
    });
}
```

### 7.3 Browser Connection Failed

```typescript
try {
    await this.page.goto(baseUrl, { timeout: 15000 });
} catch (navError) {
    sidebar.postMessage({
        command: 'speak',
        text: `I couldn't connect to ${baseUrl}. Please make sure your application is running...`
    });
}
```

### 7.4 Transcription Failed

```typescript
if (!result.success) {
    sidebarProvider.postMessage({ 
        command: 'transcriptionResult', 
        error: result.error || 'Transcription failed' 
    });
}
```

---

## 8. File Structure

```
codenarrator/
├── .vscode/
│   ├── launch.json           # Debug configuration
│   ├── tasks.json            # Build tasks
│   └── settings.json         # Workspace settings
├── media/
│   └── icon.svg              # Sidebar activity bar icon
├── src/
│   ├── extension.ts          # Extension entry point & orchestration
│   ├── types.ts              # TypeScript interfaces
│   ├── services/
│   │   ├── scanner.ts        # AI codebase analysis
│   │   ├── demoPlayer.ts     # Developer walkthrough
│   │   ├── browserDemo.ts    # Playwright automation
│   │   ├── whisperService.ts # Whisper STT
│   │   ├── voiceInputService.ts  # VS Code Speech integration
│   │   └── audioRecorderService.ts # Browser recording fallback
│   └── webview/
│       └── sidebarProvider.ts # Webview UI
├── out/                       # Compiled JavaScript
├── package.json              # Extension manifest
├── tsconfig.json             # TypeScript configuration
└── README.md                 # User documentation
```

---

## 9. Build & Development

### 9.1 Development Setup

```bash
cd codenarrator
npm install
npx playwright install chromium
npm run compile
```

### 9.2 Running in Debug

1. Press `F5` in VS Code
2. Extension Development Host window opens
3. Test extension features

### 9.3 Scripts

| Script | Purpose |
|--------|---------|
| `npm run compile` | Build TypeScript |
| `npm run watch` | Watch mode |
| `npm run lint` | ESLint check |
| `npm run vscode:prepublish` | Pre-publish build |

---

## 10. Security Considerations

### 10.1 API Key Storage

- Stored in VS Code global settings
- Not committed to version control
- User prompted via secure input box

### 10.2 Content Security Policy

```html
<meta http-equiv="Content-Security-Policy" 
      content="default-src 'none'; 
               style-src 'unsafe-inline'; 
               script-src 'unsafe-inline'; 
               media-src blob: mediastream:;">
```

### 10.3 Local Server Security

- AudioRecorderService binds to `127.0.0.1` only
- Uses random available port
- Auto-closes after recording
