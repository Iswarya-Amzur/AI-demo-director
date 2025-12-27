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
exports.WhisperService = void 0;
const vscode = __importStar(require("vscode"));
const FormData = require("form-data");
/**
 * Whisper Speech-to-Text Service
 * Supports OpenAI Whisper and Groq Whisper APIs
 */
class WhisperService {
    constructor() {
        this.OPENAI_WHISPER_URL = 'https://api.openai.com/v1/audio/transcriptions';
        this.GROQ_WHISPER_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
    }
    /**
     * Transcribe audio data to text
     */
    async transcribe(options) {
        const { audioData, mimeType = 'audio/webm', language = 'en' } = options;
        // Get configuration
        const config = vscode.workspace.getConfiguration('codenarrator');
        const apiKey = config.get('apiKey');
        const provider = config.get('aiProvider') || 'groq';
        const whisperModel = config.get('whisperModel') || this.getDefaultModel(provider);
        if (!apiKey) {
            return {
                success: false,
                error: 'API key not configured. Please set your API key in settings.'
            };
        }
        try {
            // Convert base64 to buffer
            const audioBuffer = Buffer.from(audioData, 'base64');
            // Validate audio size (max 25MB for OpenAI, 25MB for Groq)
            const maxSize = 25 * 1024 * 1024; // 25MB
            if (audioBuffer.length > maxSize) {
                return {
                    success: false,
                    error: `Audio file too large. Maximum size is 25MB. Your file is ${(audioBuffer.length / 1024 / 1024).toFixed(2)}MB`
                };
            }
            // Create form data
            const form = new FormData();
            // Determine file extension from MIME type
            const extension = this.getExtensionFromMime(mimeType);
            form.append('file', audioBuffer, {
                filename: `audio.${extension}`,
                contentType: mimeType
            });
            // Set model based on provider
            form.append('model', whisperModel);
            form.append('response_format', 'verbose_json'); // Get more detailed response
            // Only set language if not using auto-detect
            if (language && language !== 'auto') {
                form.append('language', language);
            }
            // Optional: Add timestamp granularities for more detailed output
            form.append('timestamp_granularities[]', 'word');
            // Get the appropriate API URL
            const apiUrl = provider === 'groq' ? this.GROQ_WHISPER_URL : this.OPENAI_WHISPER_URL;
            console.log(`[WhisperService] Transcribing with ${provider} using model ${whisperModel}`);
            // Make API request
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    ...form.getHeaders()
                },
                body: form
            });
            if (!response.ok) {
                const errorData = await response.text();
                console.error('[WhisperService] API Error:', errorData);
                // Parse error message if possible
                let errorMessage = `API error (${response.status})`;
                try {
                    const errorJson = JSON.parse(errorData);
                    errorMessage = errorJson.error?.message || errorMessage;
                }
                catch {
                    // Use raw error text if not JSON
                    if (errorData.length < 200) {
                        errorMessage = errorData;
                    }
                }
                return {
                    success: false,
                    error: errorMessage
                };
            }
            const result = await response.json();
            if (!result.text || result.text.trim() === '') {
                return {
                    success: false,
                    error: 'No speech detected in the audio'
                };
            }
            console.log(`[WhisperService] Transcription successful: "${result.text.substring(0, 50)}..."`);
            return {
                success: true,
                text: result.text.trim(),
                language: result.language,
                duration: result.duration,
                words: result.words
            };
        }
        catch (error) {
            console.error('[WhisperService] Error:', error);
            return {
                success: false,
                error: error.message || 'Transcription failed'
            };
        }
    }
    /**
     * Transcribe audio from a file URI
     */
    async transcribeFile(fileUri) {
        try {
            const fileData = await vscode.workspace.fs.readFile(fileUri);
            const base64Data = Buffer.from(fileData).toString('base64');
            // Determine MIME type from extension
            const extension = fileUri.path.split('.').pop()?.toLowerCase() || 'wav';
            const mimeType = this.getMimeFromExtension(extension);
            return this.transcribe({
                audioData: base64Data,
                mimeType
            });
        }
        catch (error) {
            return {
                success: false,
                error: `Failed to read audio file: ${error.message}`
            };
        }
    }
    /**
     * Get default Whisper model based on provider
     */
    getDefaultModel(provider) {
        return provider === 'groq' ? 'whisper-large-v3' : 'whisper-1';
    }
    /**
     * Get file extension from MIME type
     */
    getExtensionFromMime(mimeType) {
        const mimeMap = {
            'audio/webm': 'webm',
            'audio/mp3': 'mp3',
            'audio/mpeg': 'mp3',
            'audio/wav': 'wav',
            'audio/wave': 'wav',
            'audio/x-wav': 'wav',
            'audio/flac': 'flac',
            'audio/m4a': 'm4a',
            'audio/x-m4a': 'm4a',
            'audio/ogg': 'ogg',
            'audio/opus': 'opus'
        };
        return mimeMap[mimeType] || 'webm';
    }
    /**
     * Get MIME type from file extension
     */
    getMimeFromExtension(extension) {
        const extMap = {
            'webm': 'audio/webm',
            'mp3': 'audio/mp3',
            'wav': 'audio/wav',
            'flac': 'audio/flac',
            'm4a': 'audio/m4a',
            'ogg': 'audio/ogg',
            'opus': 'audio/opus'
        };
        return extMap[extension] || 'audio/wav';
    }
    /**
     * Check if the service is properly configured
     */
    isConfigured() {
        const config = vscode.workspace.getConfiguration('codenarrator');
        const apiKey = config.get('apiKey');
        return !!apiKey && apiKey.length > 0;
    }
    /**
     * Get available models for the current provider
     */
    getAvailableModels() {
        const config = vscode.workspace.getConfiguration('codenarrator');
        const provider = config.get('aiProvider') || 'groq';
        return Object.entries(WhisperService.MODELS)
            .filter(([_, model]) => model.provider === provider)
            .map(([id, model]) => ({
            id,
            name: model.name,
            description: model.description
        }));
    }
}
exports.WhisperService = WhisperService;
/**
 * Available Whisper models
 */
WhisperService.MODELS = {
    // OpenAI models
    'whisper-1': { provider: 'openai', name: 'Whisper v2 (OpenAI)', description: 'OpenAI Whisper large-v2 model' },
    // Groq models (faster inference)
    'whisper-large-v3': { provider: 'groq', name: 'Whisper Large v3 (Groq)', description: 'Latest Whisper model with improved accuracy' },
    'whisper-large-v3-turbo': { provider: 'groq', name: 'Whisper Large v3 Turbo (Groq)', description: 'Faster inference with similar accuracy' },
    'distil-whisper-large-v3-en': { provider: 'groq', name: 'Distil Whisper (Groq)', description: 'Optimized English-only model, fastest' }
};
/**
 * Supported audio formats
 */
WhisperService.SUPPORTED_FORMATS = [
    'audio/webm',
    'audio/mp3',
    'audio/mpeg',
    'audio/wav',
    'audio/flac',
    'audio/m4a',
    'audio/ogg'
];
//# sourceMappingURL=whisperService.js.map