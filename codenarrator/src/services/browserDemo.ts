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
    private usedInputSelectors: Set<string> = new Set(); // Track elements we've already typed into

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
        this.usedInputSelectors.clear(); // Reset for new demo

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

        let actionSuccess = true;
        let errorMessage = '';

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
                            await this.sleep(500); // Wait for page to settle
                        } catch (navErr) {
                            console.error(`Navigation failed: ${url}`);
                            actionSuccess = false;
                            errorMessage = 'Could not navigate to that page';
                        }
                    }
                    break;

                case 'click':
                    if (step.selector) {
                        actionSuccess = await this.safeClick(step.selector);
                        if (!actionSuccess) {
                            errorMessage = `Could not find element: ${step.selector}`;
                        }
                    }
                    break;

                case 'type':
                    if (step.selector) {
                        const textToType = step.value || step.text || 'Sample text';
                        actionSuccess = await this.safeType(step.selector, textToType);
                        if (!actionSuccess) {
                            errorMessage = `Could not type in element: ${step.selector}`;
                        }
                    }
                    break;

                case 'scroll':
                    await this.page.evaluate('window.scrollBy({ top: 300, behavior: "smooth" })');
                    await this.sleep(500);
                    break;

                case 'wait':
                    await this.sleep(step.waitTime || 1000);
                    break;

                case 'hover':
                    if (step.selector) {
                        actionSuccess = await this.safeHover(step.selector);
                        if (!actionSuccess) {
                            errorMessage = `Could not find element to hover: ${step.selector}`;
                        }
                    }
                    break;
            }

        } catch (error: any) {
            console.error(`Error in step ${step.id}:`, error.message);
            actionSuccess = false;
            errorMessage = error.message;
        }

        // Speak the explanation
        let speechText = step.speechText;
        if (!actionSuccess && errorMessage) {
            console.warn(`Step ${step.id} failed: ${errorMessage}`);
            // Don't mention the error in speech to keep demo smooth
        }

        this.sidebarProvider.postMessage({
            command: 'speak',
            text: speechText
        });

        await this.waitForSpeech();

        // Wait a bit between steps
        await this.sleep(step.waitTime || 1000);
    }

    /**
     * Safely click an element with multiple fallback strategies
     */
    private async safeClick(selector: string): Promise<boolean> {
        if (!this.page) return false;

        const selectors = this.expandSelectors(selector);
        
        for (const sel of selectors) {
            try {
                // First wait for the element to be visible
                const element = await this.page.waitForSelector(sel, { 
                    state: 'visible', 
                    timeout: 3000 
                });
                
                if (element) {
                    // Highlight it
                    await this.highlightElement(sel);
                    await this.sleep(300);
                    
                    // Scroll into view if needed
                    await element.scrollIntoViewIfNeeded();
                    await this.sleep(200);
                    
                    // Click with force option as fallback
                    try {
                        await element.click({ timeout: 3000 });
                    } catch {
                        // Try force click if regular click fails
                        await element.click({ force: true });
                    }
                    
                    console.log(`Successfully clicked: ${sel}`);
                    await this.sleep(500); // Wait for any UI updates
                    return true;
                }
            } catch (e) {
                console.log(`Selector ${sel} not found, trying next...`);
            }
        }

        // Last resort: try to find by text content
        try {
            const textMatch = selector.match(/["']([^"']+)["']/);
            if (textMatch) {
                const buttonByText = await this.page.getByRole('button', { name: textMatch[1] }).first();
                if (buttonByText) {
                    await buttonByText.click({ timeout: 3000 });
                    console.log(`Clicked button by text: ${textMatch[1]}`);
                    return true;
                }
            }
        } catch (e) {
            console.log('Text-based click also failed');
        }

        return false;
    }

    /**
     * Safely type into an element with multiple fallback strategies
     */
    private async safeType(selector: string, text: string): Promise<boolean> {
        if (!this.page) return false;

        const selectors = this.expandSelectorsForType(selector);
        
        for (const sel of selectors) {
            try {
                // Find all matching elements and pick one we haven't used yet
                const elements = await this.page.$$(sel);
                
                for (const element of elements) {
                    // Generate a unique identifier for this element
                    const elementId = await element.evaluate((el: any) => {
                        // Create a unique identifier based on element properties
                        const id = el.id || '';
                        const name = el.name || '';
                        const placeholder = el.placeholder || '';
                        const className = el.className || '';
                        const tagName = el.tagName.toLowerCase();
                        const type = el.type || '';
                        return `${tagName}#${id}.${className}[name=${name}][placeholder=${placeholder}][type=${type}]`;
                    });
                    
                    // Skip if we've already typed in this element
                    if (this.usedInputSelectors.has(elementId)) {
                        console.log(`Skipping already-used element: ${elementId}`);
                        continue;
                    }
                    
                    // Check if element is visible
                    const isVisible = await element.isVisible();
                    if (!isVisible) continue;
                    
                    // Highlight it
                    await this.highlightElementHandle(element);
                    await this.sleep(300);
                    
                    // Scroll into view
                    await element.scrollIntoViewIfNeeded();
                    
                    // Click to focus first
                    await element.click({ timeout: 2000 });
                    await this.sleep(200);
                    
                    // Clear existing content and type new text
                    try {
                        await element.fill(text);
                    } catch {
                        await element.evaluate((el: any) => el.value = '');
                        await element.type(text, { delay: 50 });
                    }
                    
                    // Mark this element as used
                    this.usedInputSelectors.add(elementId);
                    
                    console.log(`Successfully typed "${text}" in: ${sel} (${elementId})`);
                    await this.sleep(300);
                    return true;
                }
            } catch (e) {
                console.log(`Selector ${sel} not found for typing, trying next...`);
            }
        }

        // Try to find input by placeholder or label
        try {
            const placeholderMatch = selector.match(/placeholder[=~*]*["']([^"']+)["']/i);
            if (placeholderMatch) {
                const input = await this.page.getByPlaceholder(placeholderMatch[1]).first();
                if (input) {
                    const isVisible = await input.isVisible();
                    if (isVisible) {
                        await input.click();
                        await input.fill(text);
                        console.log(`Typed in input with placeholder: ${placeholderMatch[1]}`);
                        return true;
                    }
                }
            }
        } catch (e) {
            console.log('Placeholder-based input also failed');
        }

        // Last resort: find the next unused input field (respecting order in DOM)
        try {
            const inputs = await this.page.$$('input:visible, textarea:visible');
            for (const input of inputs) {
                const elementId = await input.evaluate((el: any) => {
                    const id = el.id || '';
                    const name = el.name || '';
                    const placeholder = el.placeholder || '';
                    const className = el.className || '';
                    const tagName = el.tagName.toLowerCase();
                    const type = el.type || '';
                    return `${tagName}#${id}.${className}[name=${name}][placeholder=${placeholder}][type=${type}]`;
                });
                
                // Skip already used elements
                if (this.usedInputSelectors.has(elementId)) {
                    continue;
                }
                
                await input.scrollIntoViewIfNeeded();
                await this.highlightElementHandle(input);
                await input.click();
                await input.fill(text);
                this.usedInputSelectors.add(elementId);
                console.log(`Typed in next unused input: ${elementId}`);
                return true;
            }
        } catch (e) {
            console.log('Generic input typing also failed');
        }

        return false;
    }

    /**
     * Safely hover over an element
     */
    private async safeHover(selector: string): Promise<boolean> {
        if (!this.page) return false;

        const selectors = this.expandSelectors(selector);
        
        for (const sel of selectors) {
            try {
                const element = await this.page.waitForSelector(sel, { 
                    state: 'visible', 
                    timeout: 3000 
                });
                
                if (element) {
                    await this.highlightElement(sel);
                    await element.hover();
                    console.log(`Successfully hovered: ${sel}`);
                    return true;
                }
            } catch (e) {
                console.log(`Selector ${sel} not found for hover, trying next...`);
            }
        }

        return false;
    }

    /**
     * Expand a selector into multiple possible variations for type action
     * More conservative than general expansion - respects the intended element type
     */
    private expandSelectorsForType(selector: string): string[] {
        const selectors = [selector];
        const lowerSelector = selector.toLowerCase();
        
        // If it's a textarea selector, only try textarea variations
        if (lowerSelector === 'textarea' || lowerSelector.includes('textarea')) {
            selectors.push('textarea');
            selectors.push('textarea:visible');
            if (selector.includes('[')) {
                // Has attribute selector, also try without
                selectors.push('textarea');
            }
            return [...new Set(selectors)]; // Remove duplicates
        }
        
        // If it's specifically an input selector, don't add textarea
        if (lowerSelector.startsWith('input') || lowerSelector.includes('input[')) {
            if (!selector.includes('[')) {
                selectors.push('input[type="text"]');
                selectors.push('input:not([type="hidden"]):not([type="submit"]):not([type="button"])');
            }
            return [...new Set(selectors)];
        }
        
        // For ID or class selectors, add common variations but don't cross input/textarea boundary
        if (selector.startsWith('#')) {
            const id = selector.slice(1);
            selectors.push(`[id="${id}"]`);
            selectors.push(`[id*="${id}"]`);
        } else if (selector.startsWith('.')) {
            const className = selector.slice(1);
            selectors.push(`[class*="${className}"]`);
        } else if (!selector.includes('[') && !selector.includes(' ')) {
            // Simple string - try common patterns
            selectors.push(`.${selector}`);
            selectors.push(`#${selector}`);
            selectors.push(`[data-testid="${selector}"]`);
            selectors.push(`[name="${selector}"]`);
            selectors.push(`[placeholder*="${selector}" i]`);
        }
        
        return [...new Set(selectors)];
    }

    /**
     * Expand a selector into multiple possible variations
     */
    private expandSelectors(selector: string): string[] {
        const selectors = [selector];
        
        // If it's a simple selector, add common variations
        if (!selector.includes('[') && !selector.includes(' ')) {
            // Add variations with common frameworks
            if (!selector.startsWith('.') && !selector.startsWith('#')) {
                selectors.push(`.${selector}`);
                selectors.push(`#${selector}`);
                selectors.push(`[data-testid="${selector}"]`);
                selectors.push(`[data-cy="${selector}"]`);
            }
        }

        // Handle class selectors - also try partial matches
        if (selector.startsWith('.')) {
            const className = selector.slice(1);
            selectors.push(`[class*="${className}"]`);
        }

        // Handle ID selectors
        if (selector.startsWith('#')) {
            const id = selector.slice(1);
            selectors.push(`[id*="${id}"]`);
        }

        // Add button/input type variations for common patterns
        if (selector.toLowerCase().includes('submit') || selector.toLowerCase().includes('add') || selector.toLowerCase().includes('save')) {
            selectors.push('button[type="submit"]');
            selectors.push('input[type="submit"]');
            selectors.push('button:has-text("Submit")');
            selectors.push('button:has-text("Add")');
            selectors.push('button:has-text("Save")');
        }

        return selectors;
    }

    /**
     * Highlight an element handle directly
     */
    private async highlightElementHandle(element: any): Promise<void> {
        try {
            await element.evaluate((el: any) => {
                const originalOutline = el.style.outline;
                el.style.outline = '3px solid #FFD700';
                el.style.outlineOffset = '2px';
                setTimeout(() => {
                    el.style.outline = originalOutline;
                }, 2000);
            });
        } catch (e) {
            // Ignore highlight errors
        }
    }

    /**
     * Highlight an element on the page
     */
    private async highlightElement(selector: string): Promise<void> {
        if (!this.page) return;

        try {
            // Try to find the element first
            const element = await this.page.$(selector);
            if (element) {
                await element.evaluate((el) => {
                    const htmlEl = el as unknown as { style: { outline: string; outlineOffset: string; transition: string } };
                    const originalOutline = htmlEl.style.outline;
                    const originalOutlineOffset = htmlEl.style.outlineOffset;
                    htmlEl.style.outline = '3px solid #FFD700';
                    htmlEl.style.outlineOffset = '2px';
                    htmlEl.style.transition = 'outline 0.2s ease-in-out';
                    
                    setTimeout(() => {
                        htmlEl.style.outline = originalOutline;
                        htmlEl.style.outlineOffset = originalOutlineOffset;
                    }, 2000);
                });
            }
        } catch (e) {
            // Element not found, continue anyway
            console.log(`Could not highlight element: ${selector}`);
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
        this.usedInputSelectors.clear();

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
