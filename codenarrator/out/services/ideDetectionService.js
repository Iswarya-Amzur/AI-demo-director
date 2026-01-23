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
exports.IDEType = exports.IDEDetectionService = void 0;
const vscode = __importStar(require("vscode"));
/**
 * IDE Detection Service
 * Detects whether the extension is running in VS Code, Cursor, or another compatible IDE
 */
class IDEDetectionService {
    /**
     * Get the current IDE type
     */
    static getIDEType() {
        if (this._cachedIDE) {
            return this._cachedIDE;
        }
        // Detect based on various signals
        const appName = vscode.env.appName.toLowerCase();
        const appHost = vscode.env.appHost?.toLowerCase() || '';
        if (appName.includes('cursor') || appHost.includes('cursor')) {
            this._cachedIDE = IDEType.Cursor;
        }
        else if (appName.includes('visual studio code') || appName.includes('code - oss') || appName.includes('vscode')) {
            this._cachedIDE = IDEType.VSCode;
        }
        else {
            // Default to VS Code behavior for other compatible IDEs
            this._cachedIDE = IDEType.VSCode;
        }
        console.log(`[IDEDetection] Detected IDE: ${this._cachedIDE} (appName: ${vscode.env.appName}, appHost: ${appHost})`);
        return this._cachedIDE;
    }
    /**
     * Check if running in Cursor
     */
    static isCursor() {
        return this.getIDEType() === IDEType.Cursor;
    }
    /**
     * Check if running in VS Code
     */
    static isVSCode() {
        return this.getIDEType() === IDEType.VSCode;
    }
    /**
     * Check if native audio recording is supported in the webview
     * Cursor allows native microphone access in webviews
     */
    static supportsNativeWebviewAudio() {
        return this.isCursor();
    }
    /**
     * Get IDE-specific capabilities
     */
    static getCapabilities() {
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
    static getIDEDisplayName() {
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
exports.IDEDetectionService = IDEDetectionService;
IDEDetectionService._cachedIDE = null;
/**
 * Enum for supported IDE types
 */
var IDEType;
(function (IDEType) {
    IDEType["VSCode"] = "vscode";
    IDEType["Cursor"] = "cursor";
})(IDEType || (exports.IDEType = IDEType = {}));
//# sourceMappingURL=ideDetectionService.js.map