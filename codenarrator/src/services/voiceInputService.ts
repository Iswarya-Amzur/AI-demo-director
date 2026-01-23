import * as vscode from 'vscode';
import { IDEDetectionService } from './ideDetectionService';

/**
 * VS Code Speech Integration Service
 * Provides speech-to-text using the VS Code Speech extension (ms-vscode.vscode-speech)
 * which uses local on-device processing via Azure Speech SDK
 * 
 * Note: In Cursor, native microphone access is available in webviews,
 * so users can record directly without needing the Speech extension or browser fallback.
 */
export class VoiceInputService {
    private static readonly SPEECH_EXTENSION_ID = 'ms-vscode.vscode-speech';
    
    /**
     * Commands exposed by VS Code Speech extension
     */
    private static readonly COMMANDS = {
        START_VOICE_CHAT: 'workbench.action.chat.startVoiceChat',
        STOP_VOICE_CHAT: 'workbench.action.chat.stopListeningAndSubmit',
        START_DICTATION: 'workbench.action.editorDictation.start',
        STOP_DICTATION: 'workbench.action.editorDictation.stop'
    };

    /**
     * Check if VS Code Speech extension is installed and active
     */
    async isSpeechExtensionAvailable(): Promise<boolean> {
        const extension = vscode.extensions.getExtension(VoiceInputService.SPEECH_EXTENSION_ID);
        
        if (!extension) {
            return false;
        }

        // Activate if not already active
        if (!extension.isActive) {
            try {
                await extension.activate();
            } catch (error) {
                console.error('[VoiceInputService] Failed to activate speech extension:', error);
                return false;
            }
        }

        return true;
    }

    /**
     * Prompt user to install VS Code Speech extension
     */
    async promptInstallSpeechExtension(): Promise<boolean> {
        const result = await vscode.window.showInformationMessage(
            'For the best voice input experience, install the VS Code Speech extension. It provides local, offline speech-to-text with no API key required.',
            'Install Extension',
            'Use Text Input'
        );

        if (result === 'Install Extension') {
            // Open the extension in VS Code Marketplace
            await vscode.commands.executeCommand(
                'workbench.extensions.installExtension',
                VoiceInputService.SPEECH_EXTENSION_ID
            );
            
            vscode.window.showInformationMessage(
                'Installing VS Code Speech... Please reload VS Code after installation completes.'
            );
            return true;
        }

        return false;
    }

    /**
     * Start voice input using VS Code's input box with speech support
     * This is a workaround since we can't directly access microphone from webview
     */
    async startVoiceInput(prompt: string = 'Ask a question about the code'): Promise<string | undefined> {
        const speechAvailable = await this.isSpeechExtensionAvailable();

        if (speechAvailable) {
            // Show input box - if VS Code Speech is installed, 
            // it will show a microphone icon in the input box
            return await vscode.window.showInputBox({
                prompt: `${prompt} (Use 🎤 for voice input if available)`,
                placeHolder: 'Type or speak your question...',
                ignoreFocusOut: true
            });
        } else {
            // Offer to install or use text
            const shouldInstall = await this.promptInstallSpeechExtension();
            
            if (!shouldInstall) {
                return await vscode.window.showInputBox({
                    prompt,
                    placeHolder: 'Type your question...',
                    ignoreFocusOut: true
                });
            }
            
            return undefined;
        }
    }

    /**
     * Start editor dictation mode
     * User's speech will be transcribed directly into the active editor
     */
    async startEditorDictation(): Promise<boolean> {
        if (!await this.isSpeechExtensionAvailable()) {
            vscode.window.showWarningMessage(
                'VS Code Speech extension is required for dictation. Would you like to install it?',
                'Install'
            ).then(selection => {
                if (selection === 'Install') {
                    this.promptInstallSpeechExtension();
                }
            });
            return false;
        }

        try {
            await vscode.commands.executeCommand(VoiceInputService.COMMANDS.START_DICTATION);
            return true;
        } catch (error) {
            console.error('[VoiceInputService] Failed to start dictation:', error);
            return false;
        }
    }

    /**
     * Stop editor dictation mode
     */
    async stopEditorDictation(): Promise<void> {
        try {
            await vscode.commands.executeCommand(VoiceInputService.COMMANDS.STOP_DICTATION);
        } catch (error) {
            console.error('[VoiceInputService] Failed to stop dictation:', error);
        }
    }

    /**
     * Get the current speech language setting
     */
    getSpeechLanguage(): string {
        const config = vscode.workspace.getConfiguration('accessibility.voice');
        return config.get<string>('speechLanguage') || 'en-US';
    }

    /**
     * Get status information about voice capabilities
     */
    async getVoiceStatus(): Promise<VoiceStatus> {
        const speechExtensionAvailable = await this.isSpeechExtensionAvailable();
        const config = vscode.workspace.getConfiguration('codenarrator');
        const whisperConfigured = !!config.get<string>('apiKey');
        const nativeAudioAvailable = IDEDetectionService.supportsNativeWebviewAudio();

        // Determine preferred method based on IDE and available features
        let preferredMethod: 'native-audio' | 'vscode-speech' | 'whisper-api' | 'text-only';
        if (nativeAudioAvailable && whisperConfigured) {
            preferredMethod = 'native-audio';
        } else if (speechExtensionAvailable) {
            preferredMethod = 'vscode-speech';
        } else if (whisperConfigured) {
            preferredMethod = 'whisper-api';
        } else {
            preferredMethod = 'text-only';
        }

        return {
            speechExtensionInstalled: speechExtensionAvailable,
            whisperApiConfigured: whisperConfigured,
            nativeAudioAvailable: nativeAudioAvailable,
            preferredMethod: preferredMethod,
            speechLanguage: this.getSpeechLanguage(),
            ideName: IDEDetectionService.getIDEDisplayName()
        };
    }

    /**
     * Get recommended setup message for users
     */
    getSetupInstructions(): string {
        const isCursor = IDEDetectionService.isCursor();
        
        if (isCursor) {
            return `
## Voice Input Setup (Cursor)

### Native Microphone (Recommended)
Cursor supports native microphone access in the sidebar!
- Just click the **🎤 microphone button** to start recording
- Click again to stop and transcribe with Whisper AI
- No additional extensions needed

### Option 2: Whisper API
For cloud-based transcription using OpenAI Whisper:
1. Set your API key (OpenAI or Groq)
2. Choose your preferred Whisper model in settings
3. Use the record button in the sidebar

Both options support multiple languages!
            `.trim();
        }
        
        return `
## Voice Input Setup (VS Code)

### Option 1: VS Code Speech (Recommended)
Install the **VS Code Speech** extension for the best experience:
- **Offline processing** - no internet required
- **No API key needed** - completely free
- **Low latency** - instant transcription
- Works with voice commands in any VS Code input

To install: Run command "Extensions: Install Extension" and search for "VS Code Speech"

### Option 2: Whisper API
If you prefer cloud-based transcription using OpenAI Whisper:
1. Set your API key (OpenAI or Groq)
2. Choose your preferred Whisper model in settings
3. Use the record button in the sidebar (opens browser recorder)

### Option 3: Try Cursor
[Cursor](https://cursor.sh) is a VS Code-compatible editor that supports native microphone access in extensions!

Both options support multiple languages!
        `.trim();
    }
}

/**
 * Voice capability status
 */
export interface VoiceStatus {
    /** Whether VS Code Speech extension is installed */
    speechExtensionInstalled: boolean;
    /** Whether Whisper API is configured (API key set) */
    whisperApiConfigured: boolean;
    /** Whether native audio recording is available (e.g., in Cursor) */
    nativeAudioAvailable: boolean;
    /** The recommended input method */
    preferredMethod: 'native-audio' | 'vscode-speech' | 'whisper-api' | 'text-only';
    /** Current speech language setting */
    speechLanguage: string;
    /** Name of the IDE (VS Code, Cursor, etc.) */
    ideName: string;
}
