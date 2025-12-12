import * as vscode from 'vscode';
import { WebviewMessage } from '../types';

export class SidebarProvider implements vscode.WebviewViewProvider {
    private _view?: vscode.WebviewView;
    private _extensionUri: vscode.Uri;
    private _messageHandlers: ((message: any) => void)[] = [];

    constructor(extensionUri: vscode.Uri) {
        this._extensionUri = extensionUri;
    }

    /**
     * Called when the webview is created
     */
    public resolveWebviewView(
        webviewView: vscode.WebviewView,
        context: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken
    ): void {
        this._view = webviewView;

        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
        };

        webviewView.webview.html = this._getHtmlContent(webviewView.webview);

        // Handle messages from the webview
        webviewView.webview.onDidReceiveMessage(message => {
            this._messageHandlers.forEach(handler => handler(message));
        });
    }

    /**
     * Register a message handler
     */
    public onDidReceiveMessage(handler: (message: any) => void): void {
        this._messageHandlers.push(handler);
    }

    /**
     * Send a message to the webview
     */
    public postMessage(message: WebviewMessage): void {
        if (this._view) {
            this._view.webview.postMessage(message);
        }
    }

    /**
     * Get the webview for direct access
     */
    public get webview(): vscode.Webview | undefined {
        return this._view?.webview;
    }

    /**
     * Generate the HTML content for the sidebar
     */
    private _getHtmlContent(webview: vscode.Webview): string {
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
    <title>CodeNarrator AI</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        body {
            font-family: var(--vscode-font-family);
            font-size: var(--vscode-font-size);
            color: var(--vscode-foreground);
            background-color: var(--vscode-sideBar-background);
            padding: 16px;
        }

        .header {
            text-align: center;
            margin-bottom: 20px;
        }

        .header h1 {
            font-size: 1.4em;
            margin-bottom: 5px;
            color: var(--vscode-textLink-foreground);
        }

        .header p {
            font-size: 0.85em;
            opacity: 0.8;
        }

        .section {
            margin-bottom: 20px;
        }

        .section-title {
            font-size: 0.9em;
            font-weight: bold;
            margin-bottom: 10px;
            text-transform: uppercase;
            opacity: 0.7;
        }

        button {
            width: 100%;
            padding: 10px 15px;
            margin-bottom: 8px;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            font-size: 0.9em;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            transition: background-color 0.2s;
        }

        .btn-primary {
            background-color: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
        }

        .btn-primary:hover {
            background-color: var(--vscode-button-hoverBackground);
        }

        .btn-secondary {
            background-color: var(--vscode-button-secondaryBackground);
            color: var(--vscode-button-secondaryForeground);
        }

        .btn-secondary:hover {
            background-color: var(--vscode-button-secondaryHoverBackground);
        }

        .btn-danger {
            background-color: #d32f2f;
            color: white;
        }

        .btn-mic {
            background-color: #4CAF50;
            color: white;
            border-radius: 50%;
            width: 60px;
            height: 60px;
            margin: 10px auto;
            font-size: 1.5em;
        }

        .btn-mic.listening {
            background-color: #f44336;
            animation: pulse 1s infinite;
        }

        @keyframes pulse {
            0% { transform: scale(1); }
            50% { transform: scale(1.05); }
            100% { transform: scale(1); }
        }

        .status-box {
            padding: 12px;
            border-radius: 4px;
            margin-bottom: 15px;
            font-size: 0.85em;
        }

        .status-info {
            background-color: var(--vscode-inputValidation-infoBackground);
            border: 1px solid var(--vscode-inputValidation-infoBorder);
        }

        .status-error {
            background-color: var(--vscode-inputValidation-errorBackground);
            border: 1px solid var(--vscode-inputValidation-errorBorder);
        }

        .status-success {
            background-color: rgba(76, 175, 80, 0.2);
            border: 1px solid #4CAF50;
        }

        .progress-container {
            margin: 15px 0;
        }

        .progress-bar {
            height: 6px;
            background-color: var(--vscode-progressBar-background);
            border-radius: 3px;
            overflow: hidden;
        }

        .progress-fill {
            height: 100%;
            background-color: var(--vscode-textLink-foreground);
            transition: width 0.3s ease;
        }

        .progress-text {
            text-align: center;
            font-size: 0.8em;
            margin-top: 5px;
            opacity: 0.8;
        }

        .current-step {
            padding: 12px;
            background-color: var(--vscode-editor-background);
            border-radius: 4px;
            margin-bottom: 15px;
            border-left: 3px solid var(--vscode-textLink-foreground);
        }

        .step-title {
            font-weight: bold;
            margin-bottom: 5px;
        }

        .step-text {
            font-size: 0.85em;
            opacity: 0.9;
            line-height: 1.4;
        }

        .controls {
            display: flex;
            gap: 10px;
            justify-content: center;
            margin: 15px 0;
        }

        .control-btn {
            width: 40px;
            height: 40px;
            border-radius: 50%;
            border: none;
            cursor: pointer;
            font-size: 1em;
            display: flex;
            align-items: center;
            justify-content: center;
            background-color: var(--vscode-button-secondaryBackground);
            color: var(--vscode-button-secondaryForeground);
        }

        .control-btn:hover {
            background-color: var(--vscode-button-secondaryHoverBackground);
        }

        .hidden {
            display: none !important;
        }

        .voice-indicator {
            text-align: center;
            padding: 10px;
            font-size: 0.85em;
        }

        .voice-indicator.speaking {
            color: #4CAF50;
        }

        .voice-indicator.listening {
            color: #2196F3;
        }

        .divider {
            height: 1px;
            background-color: var(--vscode-widget-border);
            margin: 20px 0;
        }

        .settings-link {
            text-align: center;
            margin-top: 20px;
        }

        .settings-link a {
            color: var(--vscode-textLink-foreground);
            text-decoration: none;
            font-size: 0.85em;
        }

        .settings-link a:hover {
            text-decoration: underline;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>🎙️ CodeNarrator AI</h1>
        <p>Voice-Guided Code Walkthroughs</p>
    </div>

    <!-- Status Box -->
    <div id="statusBox" class="status-box status-info">
        Ready to generate demo
    </div>

    <!-- Generate Section -->
    <div id="generateSection" class="section">
        <div class="section-title">Step 1: Generate</div>
        <button class="btn-primary" onclick="generateDemo()">
            🔍 Scan & Generate Demo
        </button>
    </div>

    <!-- Mode Selection -->
    <div id="modeSection" class="section hidden">
        <div class="section-title">Step 2: Choose Mode</div>
        <button class="btn-primary" onclick="startDevDemo()">
            👩‍💻 Developer Walkthrough
        </button>
        <button class="btn-secondary" onclick="startUserDemo()">
            👤 End-User Demo
        </button>
    </div>

    <!-- Demo Progress -->
    <div id="progressSection" class="section hidden">
        <div class="progress-container">
            <div class="progress-bar">
                <div id="progressFill" class="progress-fill" style="width: 0%"></div>
            </div>
            <div id="progressText" class="progress-text">Step 0 of 0</div>
        </div>

        <div id="currentStep" class="current-step hidden">
            <div id="stepTitle" class="step-title"></div>
            <div id="stepText" class="step-text"></div>
        </div>

        <!-- Playback Controls -->
        <div class="controls">
            <button class="control-btn" onclick="previousStep()" title="Previous">⏮️</button>
            <button id="playPauseBtn" class="control-btn" onclick="togglePlayPause()" title="Pause">⏸️</button>
            <button class="control-btn" onclick="nextStep()" title="Next">⏭️</button>
            <button class="control-btn" onclick="stopDemo()" title="Stop" style="background-color: #d32f2f; color: white;">⏹️</button>
        </div>
    </div>

    <div class="divider"></div>

    <!-- Voice Interaction -->
    <div class="section">
        <div class="section-title">Voice Interaction</div>
        <div class="voice-indicator" id="voiceIndicator">Click mic to ask a question</div>
        <button id="micButton" class="btn-mic" onclick="toggleListening()">🎤</button>
    </div>

    <div class="settings-link">
        <a href="command:workbench.action.openSettings?%5B%22codenarrator%22%5D">⚙️ Settings</a>
    </div>

    <script>
        const vscode = acquireVsCodeApi();
        
        // Speech Synthesis
        const synth = window.speechSynthesis;
        let currentUtterance = null;
        
        // Speech Recognition
        let recognition = null;
        let isListening = false;
        
        // State
        let isPlaying = false;
        let isPaused = false;

        // Initialize speech recognition if available
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            recognition = new SpeechRecognition();
            recognition.continuous = false;
            recognition.interimResults = false;
            recognition.lang = 'en-US';

            recognition.onresult = (event) => {
                const transcript = event.results[0][0].transcript;
                console.log('Heard:', transcript);
                updateVoiceIndicator('Heard: ' + transcript, '');
                vscode.postMessage({ command: 'userQuestion', text: transcript });
                stopListening();
            };

            recognition.onerror = (event) => {
                console.error('Speech recognition error:', event.error);
                updateVoiceIndicator('Error: ' + event.error, '');
                stopListening();
            };

            recognition.onend = () => {
                stopListening();
            };
        }

        // Handle messages from the extension
        window.addEventListener('message', event => {
            const message = event.data;

            switch (message.command) {
                case 'speak':
                    speak(message.text);
                    break;

                case 'status':
                    updateStatus(message.text, message.type || 'info');
                    break;

                case 'demoGenerated':
                    onDemoGenerated(message);
                    break;

                case 'demoStarted':
                    onDemoStarted(message.mode);
                    break;

                case 'stepUpdate':
                    onStepUpdate(message);
                    break;

                case 'demoCompleted':
                    onDemoCompleted();
                    break;

                case 'demoStopped':
                    onDemoStopped();
                    break;

                case 'demoPaused':
                    isPaused = true;
                    document.getElementById('playPauseBtn').textContent = '▶️';
                    break;

                case 'demoResumed':
                    isPaused = false;
                    document.getElementById('playPauseBtn').textContent = '⏸️';
                    break;
            }
        });

        // Text-to-Speech
        function speak(text) {
            // Cancel any ongoing speech
            synth.cancel();

            updateVoiceIndicator('Speaking...', 'speaking');

            const utterance = new SpeechSynthesisUtterance(text);
            utterance.rate = parseFloat(localStorage.getItem('voiceSpeed') || '1.0');
            utterance.pitch = 1;
            utterance.volume = 1;

            utterance.onend = () => {
                updateVoiceIndicator('Click mic to ask a question', '');
                vscode.postMessage({ command: 'speechFinished' });
            };

            utterance.onerror = (event) => {
                console.error('Speech error:', event);
                vscode.postMessage({ command: 'speechFinished' });
            };

            currentUtterance = utterance;
            synth.speak(utterance);
        }

        // Speech-to-Text
        function toggleListening() {
            if (isListening) {
                stopListening();
            } else {
                startListening();
            }
        }

        function startListening() {
            if (!recognition) {
                updateVoiceIndicator('Speech recognition not supported', '');
                return;
            }

            // Pause any ongoing speech
            synth.cancel();

            isListening = true;
            document.getElementById('micButton').classList.add('listening');
            updateVoiceIndicator('Listening...', 'listening');

            try {
                recognition.start();
            } catch (e) {
                console.error('Error starting recognition:', e);
                stopListening();
            }
        }

        function stopListening() {
            isListening = false;
            document.getElementById('micButton').classList.remove('listening');
            updateVoiceIndicator('Click mic to ask a question', '');

            if (recognition) {
                try {
                    recognition.stop();
                } catch (e) {
                    // Already stopped
                }
            }
        }

        function updateVoiceIndicator(text, className) {
            const indicator = document.getElementById('voiceIndicator');
            indicator.textContent = text;
            indicator.className = 'voice-indicator ' + className;
        }

        // UI Updates
        function updateStatus(text, type) {
            const statusBox = document.getElementById('statusBox');
            statusBox.textContent = text;
            statusBox.className = 'status-box status-' + type;
        }

        function onDemoGenerated(message) {
            updateStatus(message.message, 'success');
            document.getElementById('modeSection').classList.remove('hidden');
        }

        function onDemoStarted(mode) {
            isPlaying = true;
            isPaused = false;
            document.getElementById('generateSection').classList.add('hidden');
            document.getElementById('modeSection').classList.add('hidden');
            document.getElementById('progressSection').classList.remove('hidden');
            updateStatus('Demo in progress - ' + (mode === 'developer' ? 'Developer Mode' : 'End-User Mode'), 'info');
        }

        function onStepUpdate(message) {
            const progress = (message.currentStep / message.totalSteps) * 100;
            document.getElementById('progressFill').style.width = progress + '%';
            document.getElementById('progressText').textContent = 'Step ' + message.currentStep + ' of ' + message.totalSteps;

            if (message.step) {
                document.getElementById('currentStep').classList.remove('hidden');
                document.getElementById('stepTitle').textContent = message.step.title || 'Step ' + message.currentStep;
                document.getElementById('stepText').textContent = message.step.speechText || '';
            }
        }

        function onDemoCompleted() {
            isPlaying = false;
            updateStatus('Demo completed! 🎉', 'success');
            resetUI();
        }

        function onDemoStopped() {
            isPlaying = false;
            updateStatus('Demo stopped', 'info');
            resetUI();
        }

        function resetUI() {
            document.getElementById('generateSection').classList.remove('hidden');
            document.getElementById('modeSection').classList.remove('hidden');
            document.getElementById('progressSection').classList.add('hidden');
            document.getElementById('currentStep').classList.add('hidden');
            document.getElementById('progressFill').style.width = '0%';
        }

        // Button handlers
        function generateDemo() {
            updateStatus('Scanning codebase...', 'info');
            vscode.postMessage({ command: 'generate' });
        }

        function startDevDemo() {
            vscode.postMessage({ command: 'startDevDemo' });
        }

        function startUserDemo() {
            vscode.postMessage({ command: 'startUserDemo' });
        }

        function stopDemo() {
            synth.cancel();
            vscode.postMessage({ command: 'stopDemo' });
        }

        function togglePlayPause() {
            if (isPaused) {
                vscode.postMessage({ command: 'resumeDemo' });
            } else {
                synth.pause();
                vscode.postMessage({ command: 'pauseDemo' });
            }
        }

        function nextStep() {
            synth.cancel();
            vscode.postMessage({ command: 'nextStep' });
        }

        function previousStep() {
            synth.cancel();
            vscode.postMessage({ command: 'previousStep' });
        }

        // Signal ready
        vscode.postMessage({ command: 'ready' });
    </script>
</body>
</html>`;
    }
}
