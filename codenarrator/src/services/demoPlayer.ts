import * as vscode from 'vscode';
import { DemoScript, DemoStep, CodeContext } from '../types';
import { SidebarProvider } from '../webview/sidebarProvider';

export class DemoPlayer {
    private isPlaying: boolean = false;
    private isPaused: boolean = false;
    private currentStepIndex: number = 0;
    private demoScript: DemoScript | null = null;
    private sidebarProvider: SidebarProvider | null = null;
    private highlightDecoration: vscode.TextEditorDecorationType | null = null;
    private speechFinishedResolver: (() => void) | null = null;
    private autoAdvance: boolean = true;
    private waitingForStepSpeech: boolean = false; // Track if we're waiting for step speech

    setHighlightDecoration(decoration: vscode.TextEditorDecorationType) {
        this.highlightDecoration = decoration;
    }

    getHighlightDecoration(): vscode.TextEditorDecorationType | null {
        return this.highlightDecoration;
    }

    /**
     * Start playing the demo
     */
    async play(script: DemoScript, sidebar: SidebarProvider, mode: 'developer' | 'enduser'): Promise<void> {
        this.demoScript = script;
        this.sidebarProvider = sidebar;
        this.isPlaying = true;
        this.isPaused = false;
        this.currentStepIndex = 0;
        this.autoAdvance = vscode.workspace.getConfiguration('codenarrator').get('autoAdvance') ?? true;

        // Introduction
        this.waitingForStepSpeech = true;
        sidebar.postMessage({
            command: 'speak',
            text: `Welcome to the ${script.projectName} walkthrough. ${script.summary} Let's begin!`
        });

        await this.waitForSpeech();
        this.waitingForStepSpeech = false;

        // Play through each step
        for (let i = 0; i < script.steps.length; i++) {
            if (!this.isPlaying) break;

            // Wait if paused
            while (this.isPaused && this.isPlaying) {
                await this.sleep(100);
            }

            if (!this.isPlaying) break;

            this.currentStepIndex = i;
            await this.playStep(script.steps[i], i, script.steps.length);
        }

        if (this.isPlaying) {
            // Conclusion
            sidebar.postMessage({
                command: 'speak',
                text: "That concludes our walkthrough. Feel free to ask any questions!"
            });
            this.isPlaying = false;
            sidebar.postMessage({ command: 'demoCompleted' });
        }
    }

    /**
     * Play a single demo step
     */
    private async playStep(step: DemoStep, index: number, total: number): Promise<void> {
        if (!this.sidebarProvider) return;

        // Update progress
        this.sidebarProvider.postMessage({
            command: 'stepUpdate',
            currentStep: index + 1,
            totalSteps: total,
            step: step
        });

        try {
            // 1. Open the file
            const workspaceFolders = vscode.workspace.workspaceFolders;
            if (!workspaceFolders) return;

            const filePath = vscode.Uri.joinPath(workspaceFolders[0].uri, step.filePath);
            
            let document: vscode.TextDocument;
            try {
                document = await vscode.workspace.openTextDocument(filePath);
            } catch (e) {
                console.error(`Could not open file: ${step.filePath}`);
                this.sidebarProvider.postMessage({
                    command: 'speak',
                    text: `I couldn't find the file ${step.filePath}. Let me continue to the next step.`
                });
                await this.waitForSpeech();
                return;
            }

            const editor = await vscode.window.showTextDocument(document, {
                preview: false,
                preserveFocus: false
            });

            // 2. Validate and fix line numbers
            // Ensure startLine and endLine are valid numbers
            let startLine = typeof step.startLine === 'number' ? step.startLine : parseInt(step.startLine as any) || 1;
            let endLine = typeof step.endLine === 'number' ? step.endLine : parseInt(step.endLine as any) || startLine + 10;
            
            // Convert to 0-based index and clamp to valid range
            startLine = Math.max(0, Math.min(startLine - 1, document.lineCount - 1));
            endLine = Math.max(startLine, Math.min(endLine - 1, document.lineCount - 1));
            
            // Ensure we have at least 1 line highlighted
            if (endLine < startLine) {
                endLine = Math.min(startLine + 5, document.lineCount - 1);
            }

            // Log for debugging
            console.log(`Step ${step.id}: Highlighting lines ${startLine + 1}-${endLine + 1} in ${step.filePath} (file has ${document.lineCount} lines)`);

            const range = new vscode.Range(
                new vscode.Position(startLine, 0),
                new vscode.Position(endLine, document.lineAt(endLine).text.length)
            );

            if (this.highlightDecoration) {
                editor.setDecorations(this.highlightDecoration, [range]);
            }

            // 3. Scroll to reveal the highlighted section
            editor.revealRange(range, vscode.TextEditorRevealType.InCenter);

            // Also set selection for visibility
            editor.selection = new vscode.Selection(range.start, range.end);

            // 4. Speak the explanation
            this.sidebarProvider.postMessage({
                command: 'speak',
                text: step.speechText
            });

            // 5. Wait for speech to finish (mark that we're waiting for step speech)
            this.waitingForStepSpeech = true;
            await this.waitForSpeech();
            this.waitingForStepSpeech = false;

            // If we're not playing anymore, exit
            if (!this.isPlaying) return;

            // Small pause between steps
            await this.sleep(500);

        } catch (error) {
            console.error('Error playing step:', error);
        }
    }

    /**
     * Wait for the webview to signal speech has finished
     */
    private waitForSpeech(): Promise<void> {
        return new Promise((resolve) => {
            this.speechFinishedResolver = resolve;
        });
    }

    /**
     * Called when webview signals speech finished
     * Only resolve if we're actually waiting for step speech (not Q&A speech)
     */
    onSpeechFinished(): void {
        // Only advance if we're waiting for step speech and not paused
        if (this.speechFinishedResolver && this.waitingForStepSpeech && !this.isPaused) {
            this.speechFinishedResolver();
            this.speechFinishedResolver = null;
        }
    }

    /**
     * Force resolve the speech promise (used by nextStep)
     */
    private forceResolveSpeech(): void {
        if (this.speechFinishedResolver) {
            this.speechFinishedResolver();
            this.speechFinishedResolver = null;
        }
    }

    /**
     * Move to next step manually
     */
    nextStep(): void {
        if (this.speechFinishedResolver) {
            this.speechFinishedResolver();
            this.speechFinishedResolver = null;
        }
    }

    /**
     * Move to previous step
     */
    previousStep(): void {
        if (this.currentStepIndex > 0) {
            this.currentStepIndex -= 2; // Will be incremented in loop
            this.onSpeechFinished();
        }
    }

    /**
     * Pause the demo
     */
    pause(): void {
        this.isPaused = true;
        this.waitingForStepSpeech = false; // Stop waiting for step speech when paused
        this.sidebarProvider?.postMessage({ command: 'demoPaused' });
    }

    /**
     * Resume the demo - continues from current step
     */
    resume(): void {
        if (!this.isPaused) return;
        
        this.isPaused = false;
        this.sidebarProvider?.postMessage({ command: 'demoResumed' });
        
        // The playStep is blocked on waitForSpeech() because speech was interrupted
        // We need to let it complete so the loop can continue
        // The loop will advance to the next step after this
        
        // First resolve any blocked promise to unblock the loop
        this.forceResolveSpeech();
        
        // Note: This will cause the current step to complete and move to next step
        // The step's speech was already interrupted when paused, 
        // so moving to the next step is the correct behavior
    }

    /**
     * Stop the demo completely
     */
    stop(): void {
        this.isPlaying = false;
        this.isPaused = false;
        this.currentStepIndex = 0;
        
        // Clear decorations
        const editor = vscode.window.activeTextEditor;
        if (editor && this.highlightDecoration) {
            editor.setDecorations(this.highlightDecoration, []);
        }

        // Release any waiting promises
        if (this.speechFinishedResolver) {
            this.speechFinishedResolver();
            this.speechFinishedResolver = null;
        }
    }

    /**
     * Get current context for AI questions
     */
    getCurrentContext(): CodeContext {
        const currentStep = this.demoScript?.steps[this.currentStepIndex];
        const recentSteps = this.demoScript?.steps.slice(
            Math.max(0, this.currentStepIndex - 3),
            this.currentStepIndex + 1
        );

        return {
            currentFile: currentStep?.filePath,
            currentLines: currentStep ? { start: currentStep.startLine, end: currentStep.endLine } : undefined,
            currentExplanation: currentStep?.speechText,
            recentSteps: recentSteps
        };
    }

    /**
     * Check if demo is currently playing
     */
    isActive(): boolean {
        return this.isPlaying;
    }

    /**
     * Helper to sleep
     */
    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}
