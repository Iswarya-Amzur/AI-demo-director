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
let sidebarProvider;
let scanner;
let demoPlayer;
let browserDemo;
let waitingForContinue = false;
function activate(context) {
    console.log('CodeNarrator AI is now active!');
    // Initialize services
    scanner = new scanner_1.Scanner();
    demoPlayer = new demoPlayer_1.DemoPlayer();
    browserDemo = new browserDemo_1.BrowserDemo();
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
        case 'startRecording':
            // VS Code webview doesn't support microphone access
            // Use VS Code's input box as a reliable alternative
            await promptVoiceInput();
            break;
        case 'stopRecording':
            // No-op since we use input box instead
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
    const appUrl = vscode.workspace.getConfiguration('codenarrator').get('appUrl') || 'http://localhost:3000';
    if (!demoScript || demoScript.userSteps?.length === 0) {
        vscode.window.showWarningMessage('No end-user demo steps found in the script.');
        return;
    }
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
 * Prompt for voice input using VS Code's input box
 * (VS Code webview sandbox prevents direct microphone access)
 */
async function promptVoiceInput() {
    // Notify webview that we're using text input
    sidebarProvider.postMessage({
        command: 'micNotAvailable',
        text: 'Microphone not available in VS Code sidebar. Please use the text input below.'
    });
    // Show VS Code's input box for the question
    const question = await vscode.window.showInputBox({
        prompt: 'Ask a question about the code',
        placeHolder: 'Type your question here...',
        ignoreFocusOut: true
    });
    if (question && question.trim()) {
        await handleUserQuestion(question.trim());
    }
    else {
        sidebarProvider.postMessage({
            command: 'status',
            text: 'No question entered. Use the text input in the sidebar.',
            type: 'info'
        });
    }
}
/**
 * Transcribe audio using Groq/OpenAI Whisper API
 */
async function transcribeAudio(audioData, mimeType) {
    const apiKey = vscode.workspace.getConfiguration('codenarrator').get('apiKey');
    const provider = vscode.workspace.getConfiguration('codenarrator').get('aiProvider') || 'groq';
    if (!apiKey) {
        sidebarProvider.postMessage({
            command: 'transcriptionResult',
            error: 'API key not configured'
        });
        return;
    }
    try {
        // Convert base64 to buffer
        const audioBuffer = Buffer.from(audioData, 'base64');
        // Create form data for the API
        const FormData = require('form-data');
        const form = new FormData();
        // Append audio file
        form.append('file', audioBuffer, {
            filename: 'audio.webm',
            contentType: mimeType || 'audio/webm'
        });
        form.append('model', 'whisper-large-v3');
        form.append('response_format', 'json');
        form.append('language', 'en');
        // Determine API endpoint
        const baseUrl = provider === 'groq'
            ? 'https://api.groq.com/openai/v1'
            : 'https://api.openai.com/v1';
        // Make API request
        const response = await fetch(`${baseUrl}/audio/transcriptions`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                ...form.getHeaders()
            },
            body: form
        });
        if (!response.ok) {
            const errorText = await response.text();
            console.error('Whisper API error:', errorText);
            sidebarProvider.postMessage({
                command: 'transcriptionResult',
                error: `API error: ${response.status}`
            });
            return;
        }
        const result = await response.json();
        const transcription = result.text?.trim();
        if (transcription) {
            console.log('Transcription:', transcription);
            sidebarProvider.postMessage({
                command: 'transcriptionResult',
                text: transcription
            });
        }
        else {
            sidebarProvider.postMessage({
                command: 'transcriptionResult',
                error: 'No speech detected'
            });
        }
    }
    catch (error) {
        console.error('Transcription error:', error);
        sidebarProvider.postMessage({
            command: 'transcriptionResult',
            error: error.message || 'Transcription failed'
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
function deactivate() {
    demoPlayer?.stop();
    browserDemo?.stop();
}
//# sourceMappingURL=extension.js.map