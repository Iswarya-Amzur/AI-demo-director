import * as vscode from 'vscode';
import { WebviewMessage } from '../types';
import { IDEDetectionService, IDECapabilities } from '../services/ideDetectionService';

export class SidebarProvider implements vscode.WebviewViewProvider {
    private _view?: vscode.WebviewView;
    private _extensionUri: vscode.Uri;
    private _messageHandlers: ((message: any) => void)[] = [];
    private _ideCapabilities: IDECapabilities;

    constructor(extensionUri: vscode.Uri) {
        this._extensionUri = extensionUri;
        this._ideCapabilities = IDEDetectionService.getCapabilities();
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
        const isCursor = IDEDetectionService.isCursor();
        const ideName = IDEDetectionService.getIDEDisplayName();
        
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; media-src blob: mediastream: data:;">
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
            cursor: pointer;
            border: none;
            transition: all 0.2s ease;
        }

        .btn-mic:hover {
            transform: scale(1.05);
            opacity: 0.9;
        }

        .btn-mic:disabled {
            background-color: #666;
            cursor: not-allowed;
        }

        .btn-mic.listening {
            background-color: #f44336;
            animation: pulse 1s infinite;
        }

        .question-input-container {
            display: flex;
            gap: 8px;
            margin-top: 10px;
        }

        .question-input {
            flex: 1;
            padding: 10px;
            border: 1px solid var(--vscode-input-border);
            background: var(--vscode-input-background);
            color: var(--vscode-input-foreground);
            border-radius: 4px;
            font-size: 0.9em;
        }

        .question-input::placeholder {
            color: var(--vscode-input-placeholderForeground);
        }

        .btn-send {
            padding: 10px 16px;
            background: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
            border: none;
            border-radius: 4px;
            cursor: pointer;
        }

        .btn-send:hover {
            background: var(--vscode-button-hoverBackground);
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
        <p style="font-size: 0.7em; opacity: 0.6; margin-top: 4px;">Running in ${ideName}${isCursor ? ' • Native mic enabled' : ''}</p>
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

    <!-- Documentation Section -->
    <div id="docSection" class="section hidden">
        <div class="section-title">Generate Documentation</div>
        <button class="btn-primary" onclick="generateDocumentation()" style="background-color: #9C27B0;">
            📄 Generate Application Documentation
        </button>
        <p style="font-size: 0.8em; opacity: 0.7; margin-top: 8px; text-align: center;">
            Creates a comprehensive Markdown document with architecture diagrams, feature docs, and flowcharts
        </p>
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
        <div class="section-title">Ask a Question</div>
        <div class="voice-indicator" id="voiceIndicator">${isCursor ? 'Click mic to record your question' : 'Click mic for voice input (opens browser)'}</div>
        <button id="micButton" class="btn-mic" onclick="toggleListening()" title="${isCursor ? 'Click to record (native mic)' : 'Click to speak (opens voice recorder)'}">🎤</button>
        <div id="micStatus" style="text-align: center; font-size: 0.8em; color: var(--vscode-descriptionForeground); margin-bottom: 10px;">
            ${isCursor ? 'Native microphone enabled - Click to record' : 'Click mic to record (uses Whisper AI)'}
        </div>
        <div class="question-input-container">
            <input type="text" id="questionInput" class="question-input" placeholder="Or type your question here..." onkeypress="handleQuestionKeypress(event)" />
            <button class="btn-send" onclick="sendTypedQuestion()">Ask</button>
        </div>
    </div>

    <div class="settings-link">
        <a href="command:workbench.action.openSettings?%5B%22codenarrator%22%5D">⚙️ Settings</a>
    </div>

    <script>
        const vscode = acquireVsCodeApi();
        
        // IDE Detection - passed from extension
        const isCursor = ${isCursor};
        const ideName = '${ideName}';
        const supportsNativeAudio = ${isCursor};
        
        // Speech Synthesis
        const synth = window.speechSynthesis;
        let currentUtterance = null;
        
        // Audio Recording state (handled by extension host)
        let isRecording = false;
        
        // State
        let isPlaying = false;
        let isPaused = false;
        
        // Log IDE info
        console.log('[CodeNarrator] Running in ' + ideName + ', Native audio: ' + supportsNativeAudio);

        // Handle messages from the extension
        window.addEventListener('message', event => {
            const message = event.data;

            switch (message.command) {
                case 'speak':
                    speak(message.text, false);
                    break;

                case 'speakWithCallback':
                    speak(message.text, true);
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

                case 'transcriptionResult':
                    // Received transcription from Whisper API
                    const micStatus = document.getElementById('micStatus');
                    if (message.text) {
                        updateVoiceIndicator('You said: ' + message.text, '');
                        micStatus.textContent = 'Transcription successful!';
                        vscode.postMessage({ command: 'userQuestion', text: message.text });
                    } else if (message.error) {
                        updateVoiceIndicator('Transcription failed: ' + message.error, '');
                        micStatus.textContent = 'Error: ' + message.error;
                    }
                    // Reset mic button state
                    stopRecordingUI();
                    break;

                case 'micNotAvailable':
                    // Microphone not available in VS Code webview
                    updateVoiceIndicator(message.text || 'Mic not available. Use text input.', '');
                    document.getElementById('micStatus').textContent = 'Use text input below';
                    stopRecordingUI();
                    document.getElementById('questionInput').focus();
                    break;

                case 'documentationGenerated':
                    onDocumentationGenerated();
                    break;
            }
        });

        // Text-to-Speech
        function speak(text, sendAnswerCallback = false) {
            // Cancel any ongoing speech
            synth.cancel();

            // Check if speech synthesis is available
            if (!synth || !text) {
                console.log('Speech synthesis not available or no text');
                vscode.postMessage({ command: 'speechFinished' });
                if (sendAnswerCallback) {
                    vscode.postMessage({ command: 'answerSpoken' });
                }
                return;
            }

            updateVoiceIndicator('Speaking...', 'speaking');
            console.log('Starting speech:', text.substring(0, 50) + '...');

            const utterance = new SpeechSynthesisUtterance(text);
            utterance.rate = parseFloat(localStorage.getItem('voiceSpeed') || '1.0');
            utterance.pitch = 1;
            utterance.volume = 1;

            utterance.onstart = () => {
                console.log('Speech started');
            };

            utterance.onend = () => {
                console.log('Speech ended');
                updateVoiceIndicator('Type below or click mic to respond', '');
                vscode.postMessage({ command: 'speechFinished' });
                
                // If this was an answer to a question, notify extension
                if (sendAnswerCallback) {
                    vscode.postMessage({ command: 'answerSpoken' });
                }
            };

            utterance.onerror = (event) => {
                console.error('Speech error:', event.error);
                updateVoiceIndicator('Speech error: ' + event.error, '');
                vscode.postMessage({ command: 'speechFinished' });
            };

            currentUtterance = utterance;
            
            // Workaround for Chrome bug where speech doesn't start
            // if there was a recent cancel
            setTimeout(() => {
                synth.speak(utterance);
            }, 100);
        }

        // Voice Recording - attempts browser MediaRecorder, falls back to extension host
        let mediaRecorder = null;
        let audioChunks = [];
        let recordingStream = null;

        async function toggleListening() {
            if (isRecording) {
                // Stop recording
                stopRecording();
            } else {
                // Try to start recording
                await startRecording();
            }
        }

        async function startRecording() {
            const micButton = document.getElementById('micButton');
            const micStatus = document.getElementById('micStatus');

            // First, try the browser's MediaRecorder API
            // This works natively in Cursor, and may work in VS Code depending on version
            try {
                // Check if getUserMedia is available
                if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                    throw new Error('MediaDevices API not available');
                }

                micStatus.textContent = 'Requesting microphone access...';
                
                // Request microphone access
                recordingStream = await navigator.mediaDevices.getUserMedia({ 
                    audio: {
                        channelCount: 1,
                        sampleRate: 16000,
                        echoCancellation: true,
                        noiseSuppression: true
                    } 
                });

                // Create MediaRecorder
                const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') 
                    ? 'audio/webm;codecs=opus' 
                    : 'audio/webm';
                    
                mediaRecorder = new MediaRecorder(recordingStream, { mimeType });
                audioChunks = [];

                mediaRecorder.ondataavailable = (event) => {
                    if (event.data.size > 0) {
                        audioChunks.push(event.data);
                    }
                };

                mediaRecorder.onstop = async () => {
                    micStatus.textContent = 'Processing audio...';
                    
                    // Convert to base64 and send to extension
                    const audioBlob = new Blob(audioChunks, { type: mimeType });
                    const reader = new FileReader();
                    
                    reader.onloadend = () => {
                        const base64Audio = reader.result.split(',')[1];
                        vscode.postMessage({ 
                            command: 'transcribeAudio', 
                            audioData: base64Audio,
                            mimeType: mimeType
                        });
                    };
                    
                    reader.readAsDataURL(audioBlob);
                    
                    // Clean up stream
                    if (recordingStream) {
                        recordingStream.getTracks().forEach(track => track.stop());
                        recordingStream = null;
                    }
                };

                mediaRecorder.onerror = (event) => {
                    console.error('MediaRecorder error:', event.error);
                    micStatus.textContent = 'Recording error. Use text input.';
                    stopRecordingUI();
                };

                // Start recording
                mediaRecorder.start(100); // Collect data every 100ms
                isRecording = true;
                micButton.classList.add('listening');
                const sourceInfo = supportsNativeAudio ? '(native mic)' : '';
                updateVoiceIndicator('🎤 Recording... Click to stop ' + sourceInfo, 'listening');
                micStatus.textContent = 'Recording... Click mic again to stop';
                
                console.log('[CodeNarrator] Recording started' + (supportsNativeAudio ? ' using native Cursor audio' : ''));
                
            } catch (error) {
                console.log('Browser audio recording not available:', error.message);
                
                // For Cursor, we should have native access - show a more helpful error
                if (supportsNativeAudio) {
                    micStatus.textContent = 'Mic permission denied. Please allow microphone access.';
                    updateVoiceIndicator('Please allow microphone access in ' + ideName, '');
                    
                    // Try to provide guidance
                    vscode.postMessage({ 
                        command: 'showMicPermissionHelp',
                        ide: ideName
                    });
                } else {
                    // VS Code: Microphone access not available in webview
                    // Fall back to browser-based recording with Whisper transcription
                    micStatus.textContent = 'Opening voice recorder in browser...';
                    updateVoiceIndicator('Opening external recorder...', '');
                    
                    // Tell extension to open browser-based recorder
                    vscode.postMessage({ command: 'startRecording' });
                }
            }
        }

        function stopRecording() {
            if (mediaRecorder && mediaRecorder.state !== 'inactive') {
                mediaRecorder.stop();
            }
            stopRecordingUI();
        }

        function stopRecordingUI() {
            isRecording = false;
            const micButton = document.getElementById('micButton');
            const micStatus = document.getElementById('micStatus');
            micButton.classList.remove('listening');
            micStatus.textContent = 'Click mic or use text input below';
        }

        // Text input for questions (fallback when mic doesn't work)
        function handleQuestionKeypress(event) {
            if (event.key === 'Enter') {
                sendTypedQuestion();
            }
        }

        function sendTypedQuestion() {
            const input = document.getElementById('questionInput');
            const question = input.value.trim();
            
            if (question) {
                console.log('Sending question:', question);
                updateVoiceIndicator('Question: ' + question, '');
                vscode.postMessage({ command: 'userQuestion', text: question });
                input.value = '';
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
            document.getElementById('docSection').classList.remove('hidden');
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
            updateStatus('Demo completed! 🎉 Would you like to generate documentation?', 'success');
            resetUI();
            // Highlight the documentation section
            document.getElementById('docSection').classList.remove('hidden');
            document.getElementById('docSection').style.animation = 'pulse 1s 2';
        }

        function onDocumentationGenerated() {
            updateStatus('Documentation generated successfully! 📄', 'success');
        }

        function onDemoStopped() {
            isPlaying = false;
            updateStatus('Demo stopped', 'info');
            resetUI();
        }

        function resetUI() {
            document.getElementById('generateSection').classList.remove('hidden');
            document.getElementById('modeSection').classList.remove('hidden');
            document.getElementById('docSection').classList.remove('hidden');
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

        function generateDocumentation() {
            updateStatus('Generating comprehensive documentation...', 'info');
            vscode.postMessage({ command: 'generateDocumentation' });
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
