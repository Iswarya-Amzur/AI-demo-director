import { chromium, Browser, Page } from 'playwright';
import { DemoScript, UserDemoStep } from '../types';
import { SidebarProvider } from '../webview/sidebarProvider';

export class BrowserDemo {
    private browser: Browser | null = null;
    private page: Page | null = null;
    private isPlaying: boolean = false;
    private isPaused: boolean = false;
    private sidebarProvider: SidebarProvider | null = null;
    private speechFinishedResolver: (() => void) | null = null;

    /**
     * Start the end-user browser demo
     */
    async play(script: DemoScript, sidebar: SidebarProvider, baseUrl: string): Promise<void> {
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
                text: `Launching browser for ${baseUrl}...`,
                type: 'info'
            });

            this.browser = await chromium.launch({
                headless: false,
                slowMo: 100,
                args: ['--start-maximized']
            });

            const context = await this.browser.newContext({
                viewport: { width: 1280, height: 720 }
            });

            this.page = await context.newPage();

            // First, verify the app is reachable
            sidebar.postMessage({
                command: 'speak',
                text: `Connecting to the application at ${baseUrl}. Please make sure your app is running.`
            });
            await this.waitForSpeech();

            try {
                await this.page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
            } catch (navError: any) {
                console.error('Failed to connect:', navError.message);
                sidebar.postMessage({
                    command: 'speak',
                    text: `I couldn't connect to ${baseUrl}. Please make sure your application is running on that URL, then try again. You can change the URL in CodeNarrator settings under App URL.`
                });
                await this.waitForSpeech();
                sidebar.postMessage({ command: 'demoStopped' });
                await this.browser.close();
                this.browser = null;
                this.page = null;
                this.isPlaying = false;
                return;
            }

            // Introduction
            sidebar.postMessage({
                command: 'speak',
                text: `Connected! Let me show you how to use ${script.projectName} from an end-user perspective.`
            });

            await this.waitForSpeech();

            // Play through each step
            for (let i = 0; i < script.userSteps.length; i++) {
                if (!this.isPlaying) break;

                // Wait if paused
                while (this.isPaused && this.isPlaying) {
                    await this.sleep(100);
                }

                if (!this.isPlaying) break;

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

        } catch (error: any) {
            console.error('Browser demo error:', error);
            sidebar.postMessage({
                command: 'speak',
                text: `I encountered an error: ${error.message}. Please make sure the application is running.`
            });
        } finally {
            // Keep browser open for user to explore
            this.isPlaying = false;
        }
    }

    /**
     * Play a single user demo step
     */
    private async playUserStep(step: UserDemoStep, baseUrl: string, index: number, total: number): Promise<void> {
        if (!this.page || !this.sidebarProvider) return;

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
                    // Build the URL
                    let url = baseUrl;
                    if (step.url && step.url !== '/') {
                        const cleanPath = step.url.replace(/^https?:\/\/[^/]+/, '').replace(/^\/*/, '/');
                        url = `${baseUrl}${cleanPath}`;
                    }
                    
                    // Skip if we're already on this URL (first navigate is done in play())
                    const currentUrl = this.page.url();
                    if (currentUrl === url || (step.url === '/' && currentUrl.startsWith(baseUrl))) {
                        console.log(`Already on ${url}, skipping navigation`);
                    } else {
                        console.log(`Navigating to: ${url}`);
                        try {
                            await this.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 });
                        } catch (navErr) {
                            console.error(`Navigation failed: ${url}`);
                            // Don't throw - we'll still speak the step
                        }
                    }
                    break;

                case 'click':
                    if (step.selector) {
                        // Highlight element before clicking
                        await this.highlightElement(step.selector);
                        await this.page.click(step.selector, { timeout: 5000 });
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
                        (globalThis as any).scrollBy(0, 300);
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

        } catch (error: any) {
            console.error(`Error in step ${step.id}:`, error.message);
            // Continue to speak the explanation even if the action failed
        }

        // Always speak the explanation (outside try-catch so it always runs)
        this.sidebarProvider.postMessage({
            command: 'speak',
            text: step.speechText
        });

        await this.waitForSpeech();

        // Wait a bit between steps
        await this.sleep(step.waitTime || 1000);
    }

    /**
     * Highlight an element on the page
     */
    private async highlightElement(selector: string): Promise<void> {
        if (!this.page) return;

        try {
            await this.page.evaluate((sel: string) => {
                // This runs in browser context where document is available
                const doc = (globalThis as any).document;
                const element = doc.querySelector(sel);
                if (element) {
                    const originalOutline = element.style.outline;
                    element.style.outline = '3px solid #FFD700';
                    element.style.outlineOffset = '2px';
                    
                    (globalThis as any).setTimeout(() => {
                        element.style.outline = originalOutline;
                    }, 2000);
                }
            }, selector);
        } catch (e) {
            // Element not found, continue anyway
        }
    }

    /**
     * Wait for speech to finish
     */
    private waitForSpeech(): Promise<void> {
        return new Promise((resolve) => {
            this.speechFinishedResolver = resolve;
        });
    }

    /**
     * Called when speech finishes
     */
    onSpeechFinished(): void {
        if (this.speechFinishedResolver) {
            this.speechFinishedResolver();
            this.speechFinishedResolver = null;
        }
    }

    /**
     * Pause the demo
     */
    pause(): void {
        this.isPaused = true;
    }

    /**
     * Resume the demo
     */
    resume(): void {
        this.isPaused = false;
        this.onSpeechFinished();
    }

    /**
     * Stop the demo and close browser
     */
    async stop(): Promise<void> {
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
    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}
