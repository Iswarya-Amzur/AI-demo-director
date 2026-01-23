import * as vscode from 'vscode';

/**
 * IDE Detection Service
 * Detects whether the extension is running in VS Code, Cursor, or another compatible IDE
 */
export class IDEDetectionService {
    private static _cachedIDE: IDEType | null = null;

    /**
     * Get the current IDE type
     */
    static getIDEType(): IDEType {
        if (this._cachedIDE) {
            return this._cachedIDE;
        }

        // Detect based on various signals
        const appName = vscode.env.appName.toLowerCase();
        const appHost = vscode.env.appHost?.toLowerCase() || '';
        
        if (appName.includes('cursor') || appHost.includes('cursor')) {
            this._cachedIDE = IDEType.Cursor;
        } else if (appName.includes('visual studio code') || appName.includes('code - oss') || appName.includes('vscode')) {
            this._cachedIDE = IDEType.VSCode;
        } else {
            // Default to VS Code behavior for other compatible IDEs
            this._cachedIDE = IDEType.VSCode;
        }

        console.log(`[IDEDetection] Detected IDE: ${this._cachedIDE} (appName: ${vscode.env.appName}, appHost: ${appHost})`);
        return this._cachedIDE;
    }

    /**
     * Check if running in Cursor
     */
    static isCursor(): boolean {
        return this.getIDEType() === IDEType.Cursor;
    }

    /**
     * Check if running in VS Code
     */
    static isVSCode(): boolean {
        return this.getIDEType() === IDEType.VSCode;
    }

    /**
     * Check if native audio recording is supported in the webview
     * Cursor allows native microphone access in webviews
     */
    static supportsNativeWebviewAudio(): boolean {
        return this.isCursor();
    }

    /**
     * Get IDE-specific capabilities
     */
    static getCapabilities(): IDECapabilities {
        const isCursor = this.isCursor();
        
        return {
            nativeWebviewAudio: isCursor,
            webviewMicrophoneAccess: isCursor,
            // VS Code Speech extension works in both, but Cursor has native support too
            speechExtensionSupported: true,
            // Cursor has its own AI features, but our extension works independently
            hasBuiltInAI: isCursor,
        };
    }

    /**
     * Get display name for the current IDE
     */
    static getIDEDisplayName(): string {
        switch (this.getIDEType()) {
            case IDEType.Cursor:
                return 'Cursor';
            case IDEType.VSCode:
                return 'VS Code';
            default:
                return 'IDE';
        }
    }
}

/**
 * Enum for supported IDE types
 */
export enum IDEType {
    VSCode = 'vscode',
    Cursor = 'cursor',
}

/**
 * IDE-specific capabilities
 */
export interface IDECapabilities {
    /** Whether the webview supports native audio recording */
    nativeWebviewAudio: boolean;
    /** Whether the webview has microphone access */
    webviewMicrophoneAccess: boolean;
    /** Whether VS Code Speech extension is supported */
    speechExtensionSupported: boolean;
    /** Whether the IDE has built-in AI features */
    hasBuiltInAI: boolean;
}
