/**
 * Types for CodeNarrator AI
 */

export interface DemoStep {
    id: string;
    filePath: string;
    startLine: number;
    endLine: number;
    speechText: string;
    title?: string;
    codeSnippet?: string;
}

export interface UserDemoStep {
    id: string;
    action: 'navigate' | 'click' | 'type' | 'scroll' | 'wait' | 'hover';
    selector?: string;
    url?: string;
    text?: string;
    value?: string;
    speechText: string;
    waitTime?: number;
}

export interface DemoScript {
    projectName: string;
    projectType: string;
    generatedAt: string;
    summary: string;
    steps: DemoStep[];
    userSteps?: UserDemoStep[];
    detectedPort?: number;
}

export interface FileInfo {
    path: string;
    relativePath: string;
    name: string;
    isDirectory: boolean;
    size?: number;
    extension?: string;
}

export interface ProjectAnalysis {
    name: string;
    type: string;
    frameworks: string[];
    languages: string[];
    entryPoints: string[];
    keyFiles: string[];
    structure: string;
    detectedPort?: number;
}

export interface CodeContext {
    currentFile?: string;
    currentLines?: { start: number; end: number };
    currentExplanation?: string;
    recentSteps?: DemoStep[];
    projectInfo?: ProjectAnalysis;
}

export interface WebviewMessage {
    command: string;
    text?: string;
    type?: 'info' | 'error' | 'success';
    script?: DemoScript;
    step?: DemoStep | { speechText: string };
    mode?: 'developer' | 'enduser';
    message?: string;
    currentStep?: number;
    totalSteps?: number;
    error?: string;
    /** Detected language from speech-to-text */
    language?: string;
    /** Audio duration in seconds */
    duration?: number;
}
