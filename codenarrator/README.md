# CodeNarrator AI

🎙️ **Zero-config extension for VS Code and Cursor that auto-scans your codebase, generates a demo script, and delivers a voice-guided interactive walkthrough.**

> **✨ Now with Cursor Support!** Native microphone access in Cursor means you can ask questions vocally without any additional setup.

Perfect for:
- **Onboarding new developers** to a codebase
- **Creating product demos** for stakeholders
- **Recording video tutorials** with AI narration
- **Code reviews** with automated explanations

---

## 🆚 VS Code vs Cursor

| Feature | VS Code | Cursor |
|---------|---------|--------|
| Extension Compatibility | ✅ Full | ✅ Full |
| Voice Q&A | ✅ Via browser/Speech extension | ✅ **Native mic in sidebar** |
| Text-to-Speech | ✅ Built-in | ✅ Built-in |
| AI Demo Generation | ✅ Full | ✅ Full |

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| 🔍 **Auto-Scan** | Analyzes your project structure and identifies key files |
| 🤖 **AI-Powered** | Uses GPT-4 to generate intelligent, context-aware explanations |
| 🎤 **Voice Narration** | Built-in text-to-speech for hands-free demos |
| 🎙️ **Voice Q&A** | Interrupt anytime with voice questions |
| 👩‍💻 **Developer Mode** | Navigate code, highlight lines, explain logic |
| 👤 **End-User Mode** | Launch browser, click buttons, demonstrate features |
| ⏯️ **Playback Controls** | Play, pause, skip, go back |

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     VS Code Extension Host                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐          │
│  │   Scanner   │    │ DemoPlayer  │    │ BrowserDemo │          │
│  │   Service   │    │   Service   │    │   Service   │          │
│  │             │    │             │    │             │          │
│  │ • Analyze   │    │ • Open file │    │ • Playwright│          │
│  │ • GPT-4 API │    │ • Highlight │    │ • Click     │          │
│  │ • Generate  │    │ • Navigate  │    │ • Type      │          │
│  └──────┬──────┘    └──────┬──────┘    └──────┬──────┘          │
│         │                  │                  │                  │
│         └──────────────────┼──────────────────┘                  │
│                            │                                     │
│                    ┌───────▼───────┐                             │
│                    │  extension.ts │                             │
│                    │ (Orchestrator)│                             │
│                    └───────┬───────┘                             │
│                            │                                     │
│                    ┌───────▼───────┐                             │
│                    │   Webview     │                             │
│                    │   Sidebar     │                             │
│                    │               │                             │
│                    │ • TTS (speak) │                             │
│                    │ • STT (listen)│                             │
│                    │ • UI Controls │                             │
│                    └───────────────┘                             │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🚀 Installation

### From Source (Development)

1. **Clone and install dependencies:**
   ```bash
   cd codenarrator
   npm install
   ```

2. **Install Playwright browsers (for End-User mode):**
   ```bash
   npx playwright install chromium
   ```

3. **Compile TypeScript:**
   ```bash
   npm run compile
   ```

4. **Run the extension:**
   - Press **F5** in VS Code
   - A new Extension Development Host window opens

### From Marketplace (Coming Soon)

```
ext install codenarrator.codenarrator-ai
```

---

## 🔧 Configuration

Open VS Code Settings and search for "CodeNarrator":

| Setting | Default | Description |
|---------|---------|-------------|
| `codenarrator.openaiApiKey` | `""` | Your OpenAI API key (required) |
| `codenarrator.voiceSpeed` | `1.0` | Speech speed (0.5 - 2.0) |
| `codenarrator.autoAdvance` | `true` | Auto-advance to next step after speech |
| `codenarrator.highlightColor` | `rgba(255, 255, 0, 0.3)` | Code highlight color |
| `codenarrator.appUrl` | `http://localhost:3000` | URL for End-User demo |

### Set API Key via Command

1. Press `Ctrl+Shift+P`
2. Run: `CodeNarrator: Set OpenAI API Key`
3. Enter your key

---

## 📖 Usage

### Quick Start

1. **Open your project** in VS Code
2. **Click the CodeNarrator icon** in the sidebar (microphone icon)
3. **Click "Scan & Generate Demo"**
4. **Wait for AI analysis** (30-60 seconds)
5. **Choose your mode:**
   - 👩‍💻 **Developer Walkthrough** - For code explanations
   - 👤 **End-User Demo** - For UI demonstrations

### During the Demo

- **🎤 Ask Questions**: Click the mic button or interrupt with voice
- **⏸️ Pause/Resume**: Use the playback controls
- **⏭️ Skip**: Jump to next/previous step
- **⏹️ Stop**: End the demo

### Voice Commands

While the demo is running, click the microphone and ask:

> "What does this function do?"  
> "Why is this pattern used here?"  
> "Can you explain this import?"  
> "What's the purpose of this middleware?"

The AI will pause, answer your question with context, then ask if you're ready to continue.

---

## 👩‍💻 Developer Mode

The Developer Walkthrough:
- Opens files in the editor
- Highlights relevant code sections
- Explains the logic step-by-step
- Automatically scrolls to important parts

### Example Demo Script

```json
{
  "projectName": "my-react-app",
  "projectType": "React Application",
  "steps": [
    {
      "id": "step-1",
      "filePath": "src/App.tsx",
      "startLine": 1,
      "endLine": 15,
      "title": "Main Application Component",
      "speechText": "This is the main App component. It sets up the router and provides the global context for our application."
    },
    {
      "id": "step-2",
      "filePath": "src/components/Auth/Login.tsx",
      "startLine": 20,
      "endLine": 45,
      "title": "Login Form Handler",
      "speechText": "Here's the login form. When submitted, it validates the credentials and redirects to the dashboard."
    }
  ]
}
```

---

## 👤 End-User Mode

The End-User Demo uses **Playwright** to control a real browser:

- Navigates to your application
- Clicks buttons and fills forms
- Demonstrates user workflows
- Explains features in simple language

### Requirements

- Your application must be running (e.g., `npm run dev`)
- Set the URL in settings: `codenarrator.appUrl`

### Example User Script

```json
{
  "userSteps": [
    {
      "id": "user-1",
      "action": "navigate",
      "url": "/",
      "speechText": "Let's start at the home page. Here you can see the main dashboard."
    },
    {
      "id": "user-2",
      "action": "click",
      "selector": "#login-button",
      "speechText": "Click the login button to access your account."
    },
    {
      "id": "user-3",
      "action": "type",
      "selector": "#email",
      "value": "demo@example.com",
      "speechText": "Enter your email address in this field."
    }
  ]
}
```

---

## 🎯 How AI Scanning Works

1. **Project Analysis**
   - Reads `package.json` or `requirements.txt`
   - Identifies frameworks (React, Vue, Express, Django, etc.)
   - Finds entry points

2. **File Tree Scan**
   - Maps the project structure
   - Ignores `node_modules`, `.git`, build folders

3. **Key File Selection**
   - GPT-4 analyzes the structure
   - Identifies 5-7 most important files
   - Focuses on business logic, APIs, components

4. **Content Analysis**
   - Reads selected files
   - Generates step-by-step explanations
   - Creates line-by-line highlights

5. **Script Generation**
   - Outputs structured JSON
   - Includes developer and user steps
   - Saved to `.codenarrator/demo-script.json`

---

## 📁 Project Structure

```
codenarrator/
├── .vscode/
│   ├── launch.json          # Debug configuration
│   └── tasks.json            # Build tasks
├── media/
│   └── icon.svg              # Sidebar icon
├── src/
│   ├── extension.ts          # Main entry point
│   ├── types.ts              # TypeScript interfaces
│   ├── services/
│   │   ├── scanner.ts        # AI codebase scanner
│   │   ├── demoPlayer.ts     # Developer mode player
│   │   └── browserDemo.ts    # End-user mode (Playwright)
│   └── webview/
│       └── sidebarProvider.ts # Sidebar UI with voice
├── package.json              # Extension manifest
├── tsconfig.json             # TypeScript config
└── README.md                 # This file
```

---

## 🔊 Voice Technology

### Text-to-Speech (TTS)
- Uses browser's built-in `speechSynthesis` API
- Works in the Webview sidebar
- Adjustable speed via settings

### Speech-to-Text (STT)
- Uses `webkitSpeechRecognition` API
- Click mic button or use voice activation
- Transcribes to text → sends to GPT-4 → speaks response

---

## 🛠️ Commands

| Command | Description |
|---------|-------------|
| `CodeNarrator: Generate Demo Script` | Scan codebase and generate demo |
| `CodeNarrator: Start Developer Walkthrough` | Begin code walkthrough |
| `CodeNarrator: Start End-User Demo` | Begin browser demo |
| `CodeNarrator: Stop Demo` | Stop current demo |
| `CodeNarrator: Set OpenAI API Key` | Configure API key |

---

## 🐛 Troubleshooting

### "OpenAI API key not configured"
1. Open Command Palette (`Ctrl+Shift+P`)
2. Run: `CodeNarrator: Set OpenAI API Key`
3. Enter your key from https://platform.openai.com/api-keys

### Voice not working
- Ensure your browser/VS Code has microphone permissions
- Check that speakers are not muted
- Try a different voice in system settings

### Playwright errors in End-User mode
1. Install browsers: `npx playwright install chromium`
2. Ensure your app is running at the configured URL
3. Check console for specific errors

### Files not found during demo
- Ensure the project structure hasn't changed since generating the script
- Re-generate the demo script: click "Scan & Generate Demo"

---

## 📄 License

MIT License - Use freely in personal and commercial projects.

---

## 🤝 Contributing

Contributions welcome! Please:
1. Fork the repository
2. Create a feature branch
3. Submit a pull request

---

## 🔗 Resources

- [VS Code Extension API](https://code.visualstudio.com/api)
- [OpenAI API Documentation](https://platform.openai.com/docs)
- [Playwright Documentation](https://playwright.dev/docs/intro)
- [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API)

---

**Made with ❤️ for developers who love to explain code**
