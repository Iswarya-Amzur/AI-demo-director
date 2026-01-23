"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const sidebarProvider_1 = require("./webview/sidebarProvider");
const scanner_1 = require("./services/scanner");
const demoPlayer_1 = require("./services/demoPlayer");
const browserDemo_1 = require("./services/browserDemo");
const whisperService_1 = require("./services/whisperService");
const voiceInputService_1 = require("./services/voiceInputService");
const audioRecorderService_1 = require("./services/audioRecorderService");
const ideDetectionService_1 = require("./services/ideDetectionService");
let sidebarProvider;
let scanner;
let demoPlayer;
let browserDemo;
let whisperService;
let voiceInputService;
let audioRecorderService;
let waitingForContinue = false;
function activate(context) {
    const ideName = ideDetectionService_1.IDEDetectionService.getIDEDisplayName();
    const capabilities = ideDetectionService_1.IDEDetectionService.getCapabilities();
    console.log(`CodeNarrator AI is now active in ${ideName}!`);
    console.log(`IDE Capabilities: Native Audio=${capabilities.nativeWebviewAudio}, Mic Access=${capabilities.webviewMicrophoneAccess}`);
    // Initialize services
    scanner = new scanner_1.Scanner();
    demoPlayer = new demoPlayer_1.DemoPlayer();
    browserDemo = new browserDemo_1.BrowserDemo();
    whisperService = new whisperService_1.WhisperService();
    voiceInputService = new voiceInputService_1.VoiceInputService();
    audioRecorderService = new audioRecorderService_1.AudioRecorderService();
    // Add audio recorder to disposables
    context.subscriptions.push({ dispose: () => audioRecorderService.dispose() });
    // Register Sidebar Webview Provider
    sidebarProvider = new sidebarProvider_1.SidebarProvider(context.extensionUri);
    context.subscriptions.push(vscode.window.registerWebviewViewProvider('codeNarratorSidebar', sidebarProvider, {
        webviewOptions: {
            retainContextWhenHidden: true
        }
    }));
    // Set up message handling from webview
    sidebarProvider.onDidReceiveMessage(async (message) => {
        await handleWebviewMessage(message, context);
    });
    // Register Commands
    context.subscriptions.push(vscode.commands.registerCommand('codenarrator.generateDemo', async () => {
        await generateDemo(context);
    }), vscode.commands.registerCommand('codenarrator.startDevDemo', async () => {
        await startDevDemo(context);
    }), vscode.commands.registerCommand('codenarrator.startUserDemo', async () => {
        await startUserDemo(context);
    }), vscode.commands.registerCommand('codenarrator.stopDemo', () => {
        stopDemo();
    }), vscode.commands.registerCommand('codenarrator.setApiKey', async () => {
        await setApiKey();
    }), vscode.commands.registerCommand('codenarrator.setupVoice', async () => {
        await setupVoiceInput();
    }), vscode.commands.registerCommand('codenarrator.generateDocumentation', async () => {
        await generateDocumentation(context);
    }));
    // Create highlight decoration type
    demoPlayer.setHighlightDecoration(vscode.window.createTextEditorDecorationType({
        backgroundColor: vscode.workspace.getConfiguration('codenarrator').get('highlightColor') || 'rgba(255, 255, 0, 0.3)',
        isWholeLine: true,
        overviewRulerColor: 'yellow',
        overviewRulerLane: vscode.OverviewRulerLane.Full
    }));
    context.subscriptions.push(demoPlayer.getHighlightDecoration());
}
async function handleWebviewMessage(message, context) {
    switch (message.command) {
        case 'generate':
            await generateDemo(context);
            break;
        case 'startDevDemo':
            await startDevDemo(context);
            break;
        case 'startUserDemo':
            await startUserDemo(context);
            break;
        case 'stopDemo':
            stopDemo();
            break;
        case 'userQuestion':
            await handleUserQuestion(message.text);
            break;
        case 'answerSpoken':
            // After answer is spoken, ask if user wants to continue
            if (waitingForContinue) {
                sidebarProvider.postMessage({
                    command: 'speak',
                    text: 'Would you like me to continue with the demo? Say yes or type continue.'
                });
            }
            break;
        case 'speechFinished':
            demoPlayer.onSpeechFinished();
            browserDemo.onSpeechFinished();
            break;
        case 'nextStep':
            demoPlayer.nextStep();
            break;
        case 'previousStep':
            demoPlayer.previousStep();
            break;
        case 'pauseDemo':
            demoPlayer.pause();
            break;
        case 'resumeDemo':
            demoPlayer.resume();
            break;
        case 'transcribeAudio':
            await transcribeAudio(message.audioData, message.mimeType);
            break;
        case 'generateDocumentation':
            await generateDocumentation(context);
            break;
        case 'startRecording':
            // Open browser-based audio recorder with full mic access
            // This bypasses VS Code webview sandbox restrictions
            await startAudioRecording();
            break;
        case 'stopRecording':
            // Handled by VS Code Speech extension
            break;
        case 'showMicPermissionHelp':
            // Show help for microphone permission issues (mainly for Cursor)
            showMicPermissionHelp(message.ide);
            break;
        case 'ready':
            console.log('Webview is ready');
            break;
    }
}
async function generateDemo(context) {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) {
        vscode.window.showErrorMessage('Please open a folder first.');
        return;
    }
    const rootPath = workspaceFolders[0].uri.fsPath;
    const apiKey = vscode.workspace.getConfiguration('codenarrator').get('apiKey');
    const provider = vscode.workspace.getConfiguration('codenarrator').get('aiProvider') || 'groq';
    if (!apiKey) {
        const setKey = await vscode.window.showErrorMessage(`API key not configured. Please set your ${provider === 'groq' ? 'Groq' : 'OpenAI'} API key.`, 'Set API Key');
        if (setKey) {
            await setApiKey();
        }
        return;
    }
    // Show progress
    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: 'CodeNarrator AI',
        cancellable: false
    }, async (progress) => {
        try {
            progress.report({ message: 'Scanning codebase...' });
            sidebarProvider.postMessage({ command: 'status', text: 'Scanning codebase...', type: 'info' });
            progress.report({ message: 'Analyzing file structure...' });
            const demoScript = await scanner.generateDemoScript(rootPath, apiKey);
            // Save the demo script
            const scriptPath = vscode.Uri.joinPath(workspaceFolders[0].uri, '.codenarrator', 'demo-script.json');
            await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(workspaceFolders[0].uri, '.codenarrator'));
            await vscode.workspace.fs.writeFile(scriptPath, Buffer.from(JSON.stringify(demoScript, null, 2)));
            // Store in extension context
            context.workspaceState.update('demoScript', demoScript);
            sidebarProvider.postMessage({
                command: 'demoGenerated',
                script: demoScript,
                message: `Generated ${demoScript.steps.length} demo steps!`
            });
            vscode.window.showInformationMessage(`CodeNarrator: Generated ${demoScript.steps.length} demo steps!`);
        }
        catch (error) {
            console.error('Error generating demo:', error);
            sidebarProvider.postMessage({ command: 'status', text: `Error: ${error.message}`, type: 'error' });
            vscode.window.showErrorMessage(`Failed to generate demo: ${error.message}`);
        }
    });
}
async function startDevDemo(context) {
    const demoScript = context.workspaceState.get('demoScript');
    if (!demoScript || demoScript.steps.length === 0) {
        const generate = await vscode.window.showWarningMessage('No demo script found. Generate one first?', 'Generate Demo');
        if (generate) {
            await generateDemo(context);
        }
        return;
    }
    sidebarProvider.postMessage({ command: 'demoStarted', mode: 'developer' });
    // Start the demo playback
    await demoPlayer.play(demoScript, sidebarProvider, 'developer');
}
async function startUserDemo(context) {
    const demoScript = context.workspaceState.get('demoScript');
    const configuredUrl = vscode.workspace.getConfiguration('codenarrator').get('appUrl');
    if (!demoScript) {
        vscode.window.showWarningMessage('No demo script found. Please generate a demo first.');
        return;
    }
    if (!demoScript.userSteps || demoScript.userSteps.length === 0) {
        vscode.window.showWarningMessage('No end-user demo steps found. This project may not be a web application, or regenerate the demo.');
        return;
    }
    // Determine the app URL - priority: detected port > configured URL > ask user
    let appUrl;
    if (demoScript.detectedPort) {
        appUrl = `http://localhost:${demoScript.detectedPort}`;
        console.log(`Using detected port: ${demoScript.detectedPort}`);
    }
    else if (configuredUrl && configuredUrl !== 'http://localhost:3000') {
        appUrl = configuredUrl;
        console.log(`Using configured URL: ${appUrl}`);
    }
    else {
        // Ask user for the correct URL/port
        const userInput = await vscode.window.showInputBox({
            prompt: 'Enter the URL where your application is running',
            value: configuredUrl || 'http://localhost:3000',
            placeHolder: 'http://localhost:3000 or http://localhost:8080',
            ignoreFocusOut: true
        });
        if (!userInput) {
            vscode.window.showWarningMessage('End-User Demo cancelled.');
            return;
        }
        appUrl = userInput.trim();
        // Save for next time
        await vscode.workspace.getConfiguration('codenarrator').update('appUrl', appUrl, vscode.ConfigurationTarget.Workspace);
    }
    vscode.window.showInformationMessage(`Starting End-User Demo at ${appUrl}`);
    sidebarProvider.postMessage({ command: 'demoStarted', mode: 'enduser' });
    // Start browser demo
    await browserDemo.play(demoScript, sidebarProvider, appUrl);
}
function stopDemo() {
    demoPlayer.stop();
    browserDemo.stop();
    sidebarProvider.postMessage({ command: 'demoStopped' });
    vscode.window.showInformationMessage('Demo stopped.');
}
/**
 * Generate comprehensive application documentation
 */
async function generateDocumentation(context) {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) {
        vscode.window.showErrorMessage('Please open a folder first.');
        return;
    }
    const rootPath = workspaceFolders[0].uri.fsPath;
    const apiKey = vscode.workspace.getConfiguration('codenarrator').get('apiKey');
    const provider = vscode.workspace.getConfiguration('codenarrator').get('aiProvider') || 'groq';
    if (!apiKey) {
        const setKey = await vscode.window.showErrorMessage(`API key not configured. Please set your ${provider === 'groq' ? 'Groq' : 'OpenAI'} API key.`, 'Set API Key');
        if (setKey) {
            await setApiKey();
        }
        return;
    }
    // Get the demo script for context (if available)
    const demoScript = context.workspaceState.get('demoScript');
    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: 'CodeNarrator AI - Generating Documentation',
        cancellable: false
    }, async (progress) => {
        try {
            progress.report({ message: 'Analyzing codebase structure...' });
            sidebarProvider.postMessage({ command: 'status', text: 'Generating documentation...', type: 'info' });
            progress.report({ message: 'Reading key files...' });
            progress.report({ message: 'Generating Part 1: Architecture Overview...' });
            progress.report({ message: 'Generating Part 2: Feature Documentation...' });
            const documentation = await scanner.generateDocumentation(rootPath, apiKey, demoScript);
            // Save the documentation
            const docPath = vscode.Uri.joinPath(workspaceFolders[0].uri, '.codenarrator', 'APPLICATION_DOCUMENTATION.md');
            await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(workspaceFolders[0].uri, '.codenarrator'));
            await vscode.workspace.fs.writeFile(docPath, Buffer.from(documentation));
            // Open the generated documentation
            const doc = await vscode.workspace.openTextDocument(docPath);
            await vscode.window.showTextDocument(doc, { preview: false });
            sidebarProvider.postMessage({
                command: 'status',
                text: 'Documentation generated successfully!',
                type: 'info'
            });
            sidebarProvider.postMessage({ command: 'documentationGenerated' });
            vscode.window.showInformationMessage('Documentation generated! Saved to .codenarrator/APPLICATION_DOCUMENTATION.md');
        }
        catch (error) {
            console.error('Error generating documentation:', error);
            sidebarProvider.postMessage({ command: 'status', text: `Error: ${error.message}`, type: 'error' });
            vscode.window.showErrorMessage(`Failed to generate documentation: ${error.message}`);
        }
    });
}
async function handleUserQuestion(question) {
    const apiKey = vscode.workspace.getConfiguration('codenarrator').get('apiKey');
    if (!apiKey) {
        sidebarProvider.postMessage({
            command: 'speak',
            text: 'Please configure your API key first.'
        });
        return;
    }
    // Check if user is responding to "continue?" prompt
    const lowerQuestion = question.toLowerCase().trim();
    const continueKeywords = ['yes', 'continue', 'resume', 'go ahead', 'proceed', 'next', 'ok', 'okay', 'sure', 'yep', 'yeah'];
    if (waitingForContinue && continueKeywords.some(kw => lowerQuestion.includes(kw))) {
        waitingForContinue = false;
        sidebarProvider.postMessage({ command: 'status', text: 'Resuming demo...', type: 'info' });
        demoPlayer.resume(); // resume() will speak and continue
        return;
    }
    // Check if user wants to stop
    const stopKeywords = ['no', 'stop', 'pause', 'wait', 'hold on', 'nope'];
    if (waitingForContinue && stopKeywords.some(kw => lowerQuestion.includes(kw))) {
        waitingForContinue = false;
        sidebarProvider.postMessage({ command: 'speak', text: 'Okay, demo is paused. Ask me anything or click play when ready.' });
        sidebarProvider.postMessage({ command: 'status', text: 'Demo paused. Ask a question or click play.', type: 'info' });
        return;
    }
    // It's a real question - reset the waiting flag
    waitingForContinue = false;
    // Pause the demo if playing
    demoPlayer.pause();
    sidebarProvider.postMessage({ command: 'status', text: 'Thinking...', type: 'info' });
    try {
        // Get current context
        const context = demoPlayer.getCurrentContext();
        // Query AI for answer
        const answer = await scanner.answerQuestion(question, context, apiKey);
        // Set flag to ask about continuing after answer is spoken
        waitingForContinue = true;
        // Speak the answer (webview will send 'answerSpoken' when done)
        sidebarProvider.postMessage({ command: 'speakWithCallback', text: answer });
        sidebarProvider.postMessage({ command: 'status', text: 'Answering your question...', type: 'info' });
    }
    catch (error) {
        console.error('Error answering question:', error);
        sidebarProvider.postMessage({
            command: 'speak',
            text: 'Sorry, I had trouble answering that. Please try again.'
        });
        sidebarProvider.postMessage({ command: 'status', text: 'Error answering question', type: 'error' });
    }
}
/**
 * Prompt for voice input using VS Code Speech or fallback to text input
 */
async function promptVoiceInput() {
    // Check if VS Code Speech extension is installed
    const voiceStatus = await voiceInputService.getVoiceStatus();
    if (voiceStatus.speechExtensionInstalled) {
        // VS Code Speech is available
        sidebarProvider.postMessage({
            command: 'status',
            text: '🎤 Speak now! (Input box will open with voice support)',
            type: 'info'
        });
        // Use VS Code input box - with VS Code Speech installed, it has a mic button
        const question = await vscode.window.showInputBox({
            prompt: '🎤 Ask a question (click mic icon or type)',
            placeHolder: 'Click the 🎤 icon to speak, or type your question...',
            ignoreFocusOut: true
        });
        if (question && question.trim()) {
            sidebarProvider.postMessage({
                command: 'status',
                text: 'Processing your question...',
                type: 'info'
            });
            await handleUserQuestion(question.trim());
        }
        else {
            sidebarProvider.postMessage({
                command: 'status',
                text: 'Cancelled. Use text input in sidebar or try again.',
                type: 'info'
            });
        }
    }
    else {
        // VS Code Speech not installed - offer to install
        const choice = await vscode.window.showInformationMessage('🎤 For voice input, install the "VS Code Speech" extension (free, works offline)', 'Install Now', 'Type Instead');
        if (choice === 'Install Now') {
            await vscode.commands.executeCommand('workbench.extensions.installExtension', 'ms-vscode.vscode-speech');
            vscode.window.showInformationMessage('Installing VS Code Speech... Reload VS Code after installation to use voice input.');
        }
        else if (choice === 'Type Instead') {
            const question = await vscode.window.showInputBox({
                prompt: 'Type your question about the code',
                placeHolder: 'What does this function do?',
                ignoreFocusOut: true
            });
            if (question && question.trim()) {
                await handleUserQuestion(question.trim());
            }
        }
        sidebarProvider.postMessage({
            command: 'micNotAvailable',
            text: 'Install VS Code Speech extension for voice input.'
        });
    }
}
/**
 * Start audio recording by opening a browser window with mic access
 * This bypasses VS Code webview sandbox restrictions
 */
async function startAudioRecording() {
    sidebarProvider.postMessage({
        command: 'status',
        text: '🎤 Opening voice recorder in browser...',
        type: 'info'
    });
    // Check if Whisper API is configured
    if (!whisperService.isConfigured()) {
        const choice = await vscode.window.showErrorMessage('API key required for voice transcription. Please configure your Groq or OpenAI API key.', 'Set API Key', 'Cancel');
        if (choice === 'Set API Key') {
            await setApiKey();
        }
        sidebarProvider.postMessage({
            command: 'status',
            text: 'API key required for voice input',
            type: 'error'
        });
        return;
    }
    try {
        vscode.window.showInformationMessage('🎤 Voice Recorder opened in browser. Speak your question and click stop when done.');
        await audioRecorderService.startRecording(async (audioData, mimeType) => {
            console.log('[AudioRecorder] Received audio, transcribing with Whisper...');
            sidebarProvider.postMessage({
                command: 'status',
                text: '🔄 Transcribing speech with Whisper...',
                type: 'info'
            });
            // Transcribe the recorded audio
            await transcribeAudio(audioData, mimeType);
        });
    }
    catch (error) {
        console.error('[AudioRecorder] Error:', error);
        sidebarProvider.postMessage({
            command: 'status',
            text: `Recording error: ${error.message}`,
            type: 'error'
        });
    }
}
/**
 * Transcribe audio using Whisper API (Groq or OpenAI)
 */
async function transcribeAudio(audioData, mimeType) {
    if (!whisperService.isConfigured()) {
        sidebarProvider.postMessage({
            command: 'transcriptionResult',
            error: 'API key not configured. Please set your API key in settings.'
        });
        return;
    }
    sidebarProvider.postMessage({
        command: 'status',
        text: 'Transcribing speech...',
        type: 'info'
    });
    const config = vscode.workspace.getConfiguration('codenarrator');
    const language = config.get('whisperLanguage') || 'en';
    const result = await whisperService.transcribe({
        audioData,
        mimeType,
        language
    });
    if (result.success && result.text) {
        console.log('[Whisper] Transcription:', result.text);
        sidebarProvider.postMessage({
            command: 'transcriptionResult',
            text: result.text,
            language: result.language,
            duration: result.duration
        });
        sidebarProvider.postMessage({
            command: 'status',
            text: 'Speech transcribed successfully',
            type: 'info'
        });
    }
    else {
        console.error('[Whisper] Error:', result.error);
        sidebarProvider.postMessage({
            command: 'transcriptionResult',
            error: result.error || 'Transcription failed'
        });
        sidebarProvider.postMessage({
            command: 'status',
            text: result.error || 'Transcription failed',
            type: 'error'
        });
    }
}
async function setApiKey() {
    const provider = vscode.workspace.getConfiguration('codenarrator').get('aiProvider') || 'groq';
    const providerName = provider === 'groq' ? 'Groq' : 'OpenAI';
    const apiKey = await vscode.window.showInputBox({
        prompt: `Enter your ${providerName} API Key`,
        password: true,
        placeHolder: provider === 'groq' ? 'gsk_...' : 'sk-...'
    });
    if (apiKey) {
        await vscode.workspace.getConfiguration('codenarrator').update('apiKey', apiKey, vscode.ConfigurationTarget.Global);
        vscode.window.showInformationMessage(`${providerName} API Key saved successfully!`);
    }
}
/**
 * Setup voice input - show options and install recommended extensions
 */
async function setupVoiceInput() {
    const voiceStatus = await voiceInputService.getVoiceStatus();
    // Build status message
    let statusMessage = `## Voice Input Status (${voiceStatus.ideName})\n\n`;
    // Show native audio status if in Cursor
    if (voiceStatus.nativeAudioAvailable) {
        statusMessage += '✅ **Native Microphone** - Available in Cursor!\n';
        statusMessage += '   Click the mic button in the sidebar to record\n\n';
    }
    if (voiceStatus.speechExtensionInstalled) {
        statusMessage += '✅ **VS Code Speech** - Installed and ready!\n';
        statusMessage += `   Language: ${voiceStatus.speechLanguage}\n\n`;
    }
    else if (!voiceStatus.nativeAudioAvailable) {
        statusMessage += '❌ **VS Code Speech** - Not installed\n';
        statusMessage += '   Recommended for best voice experience\n\n';
    }
    if (voiceStatus.whisperApiConfigured) {
        statusMessage += '✅ **Whisper API** - Configured and ready!\n\n';
    }
    else {
        statusMessage += '⚠️ **Whisper API** - API key not set\n';
        statusMessage += '   Set your API key to enable cloud transcription\n\n';
    }
    statusMessage += `**Preferred method:** ${voiceStatus.preferredMethod}`;
    // Show options
    const options = [];
    if (!voiceStatus.speechExtensionInstalled && !voiceStatus.nativeAudioAvailable) {
        options.push('Install VS Code Speech (Recommended)');
    }
    if (!voiceStatus.whisperApiConfigured) {
        options.push('Configure Whisper API Key');
    }
    options.push('Show Setup Guide');
    options.push('Cancel');
    const selection = await vscode.window.showQuickPick(options, {
        title: 'Voice Input Setup',
        placeHolder: voiceStatus.preferredMethod === 'text-only'
            ? 'No voice input configured. Choose an option:'
            : `Current method: ${voiceStatus.preferredMethod}`
    });
    switch (selection) {
        case 'Install VS Code Speech (Recommended)':
            await voiceInputService.promptInstallSpeechExtension();
            break;
        case 'Configure Whisper API Key':
            await setApiKey();
            break;
        case 'Show Setup Guide':
            // Show the setup instructions in a new document
            const doc = await vscode.workspace.openTextDocument({
                content: voiceInputService.getSetupInstructions(),
                language: 'markdown'
            });
            await vscode.window.showTextDocument(doc, { preview: true });
            break;
    }
}
/**
 * Show help message for microphone permission issues
 */
function showMicPermissionHelp(ideName) {
    const message = ideName === 'Cursor'
        ? 'Microphone access was denied. Please allow microphone access in your system settings, then restart Cursor.'
        : 'Microphone access is not available in VS Code webviews. Use the browser-based recorder or VS Code Speech extension instead.';
    vscode.window.showWarningMessage(message, 'Open Settings').then(selection => {
        if (selection === 'Open Settings') {
            if (ideName === 'Cursor') {
                // Try to open system privacy settings
                vscode.env.openExternal(vscode.Uri.parse('x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone'));
            }
            else {
                vscode.commands.executeCommand('workbench.action.openSettings', 'codenarrator');
            }
        }
    });
}
function deactivate() {
    demoPlayer?.stop();
    browserDemo?.stop();
}
//# sourceMappingURL=extension.js.map