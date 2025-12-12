"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BrowserDemo = void 0;
const playwright_1 = require("playwright");
class BrowserDemo {
    constructor() {
        this.browser = null;
        this.page = null;
        this.isPlaying = false;
        this.isPaused = false;
        this.sidebarProvider = null;
        this.speechFinishedResolver = null;
    }
    /**
     * Start the end-user browser demo
     */
    async play(script, sidebar, baseUrl) {
        if (!script.userSteps || script.userSteps.length === 0) {
            sidebar.postMessage({
                command: 'speak',
                text: "No end-user demo steps are available for this project."
            });
            return;
        }
        this.sidebarProvider = sidebar;
        this.isPlaying = true;
        this.isPaused = false;
        try {
            // Launch browser
            sidebar.postMessage({
                command: 'status',
                text: 'Launching browser...',
                type: 'info'
            });
            this.browser = await playwright_1.chromium.launch({
                headless: false,
                slowMo: 100, // Slow down for visibility
                args: ['--start-maximized']
            });
            const context = await this.browser.newContext({
                viewport: { width: 1280, height: 720 }
            });
            this.page = await context.newPage();
            // Introduction
            sidebar.postMessage({
                command: 'speak',
                text: `Let me show you how to use ${script.projectName} from an end-user perspective.`
            });
            await this.waitForSpeech();
            // Play through each step
            for (let i = 0; i < script.userSteps.length; i++) {
                if (!this.isPlaying)
                    break;
                // Wait if paused
                while (this.isPaused && this.isPlaying) {
                    await this.sleep(100);
                }
                if (!this.isPlaying)
                    break;
                await this.playUserStep(script.userSteps[i], baseUrl, i, script.userSteps.length);
            }
            if (this.isPlaying) {
                sidebar.postMessage({
                    command: 'speak',
                    text: "That's how you use the main features of this application. Feel free to explore on your own!"
                });
                await this.waitForSpeech();
                sidebar.postMessage({ command: 'demoCompleted' });
            }
        }
        catch (error) {
            console.error('Browser demo error:', error);
            sidebar.postMessage({
                command: 'speak',
                text: `I encountered an error: ${error.message}. Please make sure the application is running.`
            });
        }
        finally {
            // Keep browser open for user to explore
            this.isPlaying = false;
        }
    }
    /**
     * Play a single user demo step
     */
    async playUserStep(step, baseUrl, index, total) {
        if (!this.page || !this.sidebarProvider)
            return;
        // Update progress
        this.sidebarProvider.postMessage({
            command: 'stepUpdate',
            currentStep: index + 1,
            totalSteps: total,
            step: { speechText: step.speechText }
        });
        try {
            switch (step.action) {
                case 'navigate':
                    const url = step.url?.startsWith('http') ? step.url : `${baseUrl}${step.url}`;
                    await this.page.goto(url, { waitUntil: 'networkidle' });
                    break;
                case 'click':
                    if (step.selector) {
                        // Highlight element before clicking
                        await this.highlightElement(step.selector);
                        await this.page.click(step.selector);
                    }
                    break;
                case 'type':
                    if (step.selector && step.value) {
                        await this.highlightElement(step.selector);
                        await this.page.fill(step.selector, step.value);
                    }
                    break;
                case 'scroll':
                    await this.page.evaluate(() => {
                        // @ts-ignore - window exists in browser context
                        globalThis.scrollBy(0, 300);
                    });
                    break;
                case 'wait':
                    await this.sleep(step.waitTime || 1000);
                    break;
                case 'hover':
                    if (step.selector) {
                        await this.highlightElement(step.selector);
                        await this.page.hover(step.selector);
                    }
                    break;
            }
            // Speak the explanation
            this.sidebarProvider.postMessage({
                command: 'speak',
                text: step.speechText
            });
            await this.waitForSpeech();
            // Wait a bit between steps
            await this.sleep(step.waitTime || 500);
        }
        catch (error) {
            console.error(`Error in step ${step.id}:`, error);
            // Try to continue with next step
            this.sidebarProvider.postMessage({
                command: 'speak',
                text: "Let me skip this step and continue."
            });
            await this.waitForSpeech();
        }
    }
    /**
     * Highlight an element on the page
     */
    async highlightElement(selector) {
        if (!this.page)
            return;
        try {
            await this.page.evaluate((sel) => {
                // This runs in browser context where document is available
                const doc = globalThis.document;
                const element = doc.querySelector(sel);
                if (element) {
                    const originalOutline = element.style.outline;
                    element.style.outline = '3px solid #FFD700';
                    element.style.outlineOffset = '2px';
                    globalThis.setTimeout(() => {
                        element.style.outline = originalOutline;
                    }, 2000);
                }
            }, selector);
        }
        catch (e) {
            // Element not found, continue anyway
        }
    }
    /**
     * Wait for speech to finish
     */
    waitForSpeech() {
        return new Promise((resolve) => {
            this.speechFinishedResolver = resolve;
        });
    }
    /**
     * Called when speech finishes
     */
    onSpeechFinished() {
        if (this.speechFinishedResolver) {
            this.speechFinishedResolver();
            this.speechFinishedResolver = null;
        }
    }
    /**
     * Pause the demo
     */
    pause() {
        this.isPaused = true;
    }
    /**
     * Resume the demo
     */
    resume() {
        this.isPaused = false;
        this.onSpeechFinished();
    }
    /**
     * Stop the demo and close browser
     */
    async stop() {
        this.isPlaying = false;
        this.isPaused = false;
        if (this.speechFinishedResolver) {
            this.speechFinishedResolver();
            this.speechFinishedResolver = null;
        }
        if (this.browser) {
            await this.browser.close();
            this.browser = null;
            this.page = null;
        }
    }
    /**
     * Helper to sleep
     */
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}
exports.BrowserDemo = BrowserDemo;
//# sourceMappingURL=browserDemo.js.map