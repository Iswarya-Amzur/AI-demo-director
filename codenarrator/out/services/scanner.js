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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Scanner = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const openai_1 = __importDefault(require("openai"));
// Provider configurations
const PROVIDERS = {
    openai: {
        baseURL: 'https://api.openai.com/v1',
        model: 'gpt-4o'
    },
    groq: {
        baseURL: 'https://api.groq.com/openai/v1',
        model: 'llama-3.3-70b-versatile'
    }
};
class Scanner {
    constructor() {
        this.openai = null;
        this.model = 'gpt-4o';
    }
    /**
     * Generate a complete demo script by analyzing the codebase
     */
    async generateDemoScript(rootPath, apiKey) {
        // Get provider configuration
        const provider = vscode.workspace.getConfiguration('codenarrator').get('aiProvider') || 'groq';
        const config = PROVIDERS[provider] || PROVIDERS.groq;
        this.model = config.model;
        this.openai = new openai_1.default({
            apiKey,
            baseURL: config.baseURL
        });
        console.log(`Using ${provider} with model ${this.model}`);
        // Step 1: Analyze project structure
        console.log('Analyzing project structure...');
        const projectAnalysis = await this.analyzeProject(rootPath);
        // Step 2: Get file tree (excluding common ignore patterns)
        console.log('Building file tree...');
        const fileTree = await this.getFileTree(rootPath);
        // Step 3: Ask AI to identify key files
        console.log('Identifying key files...');
        const keyFiles = await this.identifyKeyFiles(fileTree, projectAnalysis);
        // Step 4: Read content of key files
        console.log('Reading key files...');
        const fileContents = await this.readKeyFiles(rootPath, keyFiles);
        // Step 5: Generate demo script with AI
        console.log('Generating demo script...');
        const demoSteps = await this.generateSteps(fileContents, projectAnalysis);
        // Step 6: Generate end-user steps if applicable
        let userSteps = [];
        if (this.isWebProject(projectAnalysis)) {
            console.log('Generating end-user demo steps...');
            userSteps = await this.generateUserSteps(projectAnalysis, fileContents);
        }
        return {
            projectName: projectAnalysis.name,
            projectType: projectAnalysis.type,
            generatedAt: new Date().toISOString(),
            summary: `A walkthrough of the ${projectAnalysis.name} ${projectAnalysis.type} project.`,
            steps: demoSteps,
            userSteps: userSteps
        };
    }
    /**
     * Analyze project to understand tech stack
     */
    async analyzeProject(rootPath) {
        const analysis = {
            name: path.basename(rootPath),
            type: 'unknown',
            frameworks: [],
            languages: [],
            entryPoints: [],
            keyFiles: [],
            structure: ''
        };
        // Check for package.json (Node.js/JavaScript)
        const packageJsonPath = path.join(rootPath, 'package.json');
        if (fs.existsSync(packageJsonPath)) {
            try {
                const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
                analysis.name = packageJson.name || analysis.name;
                analysis.languages.push('JavaScript', 'TypeScript');
                const deps = { ...packageJson.dependencies, ...packageJson.devDependencies };
                if (deps.react) {
                    analysis.frameworks.push('React');
                    analysis.type = 'React Application';
                }
                if (deps.vue) {
                    analysis.frameworks.push('Vue');
                    analysis.type = 'Vue Application';
                }
                if (deps.angular) {
                    analysis.frameworks.push('Angular');
                    analysis.type = 'Angular Application';
                }
                if (deps.next) {
                    analysis.frameworks.push('Next.js');
                    analysis.type = 'Next.js Application';
                }
                if (deps.express) {
                    analysis.frameworks.push('Express');
                    analysis.type = 'Node.js Server';
                }
                if (deps.nestjs || deps['@nestjs/core']) {
                    analysis.frameworks.push('NestJS');
                    analysis.type = 'NestJS Application';
                }
                if (packageJson.main) {
                    analysis.entryPoints.push(packageJson.main);
                }
            }
            catch (e) {
                console.error('Error parsing package.json:', e);
            }
        }
        // Check for requirements.txt (Python)
        const requirementsPath = path.join(rootPath, 'requirements.txt');
        if (fs.existsSync(requirementsPath)) {
            analysis.languages.push('Python');
            const requirements = fs.readFileSync(requirementsPath, 'utf-8');
            if (requirements.includes('django')) {
                analysis.frameworks.push('Django');
                analysis.type = 'Django Application';
            }
            if (requirements.includes('flask')) {
                analysis.frameworks.push('Flask');
                analysis.type = 'Flask Application';
            }
            if (requirements.includes('fastapi')) {
                analysis.frameworks.push('FastAPI');
                analysis.type = 'FastAPI Application';
            }
        }
        // Check for common entry points
        const commonEntries = ['src/index.ts', 'src/index.js', 'src/main.ts', 'src/main.js', 'src/App.tsx', 'src/App.jsx', 'app.py', 'main.py'];
        for (const entry of commonEntries) {
            if (fs.existsSync(path.join(rootPath, entry))) {
                analysis.entryPoints.push(entry);
            }
        }
        if (analysis.type === 'unknown') {
            analysis.type = analysis.languages.length > 0 ? `${analysis.languages[0]} Project` : 'Unknown Project';
        }
        return analysis;
    }
    /**
     * Get file tree structure
     */
    async getFileTree(rootPath, maxDepth = 4) {
        const ignorePatterns = [
            'node_modules', '.git', 'dist', 'build', 'out', '.next', '__pycache__',
            '.vscode', '.idea', 'coverage', '.nyc_output', 'vendor', '.cache'
        ];
        const ignoreExtensions = [
            '.lock', '.log', '.map', '.min.js', '.min.css', '.ico', '.png', '.jpg', '.jpeg', '.gif', '.svg'
        ];
        const buildTree = (dir, depth = 0, prefix = '') => {
            if (depth > maxDepth)
                return '';
            let result = '';
            try {
                const items = fs.readdirSync(dir);
                const filtered = items.filter(item => {
                    if (ignorePatterns.includes(item))
                        return false;
                    if (item.startsWith('.') && item !== '.env.example')
                        return false;
                    const ext = path.extname(item);
                    if (ignoreExtensions.includes(ext))
                        return false;
                    return true;
                });
                filtered.forEach((item, index) => {
                    const fullPath = path.join(dir, item);
                    const isLast = index === filtered.length - 1;
                    const connector = isLast ? '└── ' : '├── ';
                    const newPrefix = prefix + (isLast ? '    ' : '│   ');
                    try {
                        const stat = fs.statSync(fullPath);
                        if (stat.isDirectory()) {
                            result += `${prefix}${connector}${item}/\n`;
                            result += buildTree(fullPath, depth + 1, newPrefix);
                        }
                        else {
                            result += `${prefix}${connector}${item}\n`;
                        }
                    }
                    catch (e) {
                        // Skip files we can't access
                    }
                });
            }
            catch (e) {
                console.error('Error reading directory:', e);
            }
            return result;
        };
        return buildTree(rootPath);
    }
    /**
     * Use AI to identify the most important files for the demo
     */
    async identifyKeyFiles(fileTree, analysis) {
        if (!this.openai)
            throw new Error('OpenAI not initialized');
        const response = await this.openai.chat.completions.create({
            model: this.model,
            messages: [
                {
                    role: 'system',
                    content: `You are a code analysis expert. Analyze the file structure and identify the 5-7 most important files that would help someone understand this ${analysis.type} project.

Focus on:
- Main entry points
- Core business logic
- API routes or controllers
- Key components or modules
- Configuration files that explain the architecture

Return ONLY a JSON array of file paths, nothing else. Example: ["src/index.ts", "src/App.tsx"]`
                },
                {
                    role: 'user',
                    content: `Project: ${analysis.name}
Type: ${analysis.type}
Frameworks: ${analysis.frameworks.join(', ')}

File Structure:
${fileTree}`
                }
            ],
            temperature: 0.3,
            max_tokens: 500
        });
        const content = response.choices[0].message.content || '[]';
        try {
            // Extract JSON array from response
            const match = content.match(/\[[\s\S]*\]/);
            if (match) {
                return JSON.parse(match[0]);
            }
        }
        catch (e) {
            console.error('Error parsing key files:', e);
        }
        // Fallback to entry points
        return analysis.entryPoints;
    }
    /**
     * Read content of key files
     */
    async readKeyFiles(rootPath, keyFiles) {
        const contents = new Map();
        for (const file of keyFiles) {
            const fullPath = path.join(rootPath, file);
            try {
                if (fs.existsSync(fullPath)) {
                    const content = fs.readFileSync(fullPath, 'utf-8');
                    // Limit content size to avoid token limits
                    contents.set(file, content.substring(0, 8000));
                }
            }
            catch (e) {
                console.error(`Error reading file ${file}:`, e);
            }
        }
        return contents;
    }
    /**
     * Generate demo steps using AI
     */
    async generateSteps(fileContents, analysis) {
        if (!this.openai)
            throw new Error('OpenAI not initialized');
        // Prepare file contents for prompt
        let filesPrompt = '';
        fileContents.forEach((content, filePath) => {
            filesPrompt += `\n\n=== FILE: ${filePath} ===\n${content}`;
        });
        const response = await this.openai.chat.completions.create({
            model: this.model,
            messages: [
                {
                    role: 'system',
                    content: `You are creating a voice-guided code walkthrough for developers. Generate a JSON array of demo steps.

Each step should:
1. Focus on ONE concept or code section
2. Have clear, conversational speech text (2-3 sentences max)
3. Highlight specific, meaningful line ranges
4. Build understanding progressively

Return a JSON array with this structure:
[
  {
    "id": "step-1",
    "filePath": "src/index.ts",
    "startLine": 1,
    "endLine": 10,
    "title": "Application Entry Point",
    "speechText": "Let's start with the main entry point. This file initializes our application and sets up the core configuration."
  }
]

IMPORTANT: 
- Line numbers are 1-based
- Keep speechText natural and conversational
- Generate 5-10 steps covering the most important parts
- Return ONLY valid JSON, no markdown`
                },
                {
                    role: 'user',
                    content: `Create a developer walkthrough for this ${analysis.type} project.

Project: ${analysis.name}
Frameworks: ${analysis.frameworks.join(', ')}

Files to cover:
${filesPrompt}`
                }
            ],
            temperature: 0.5,
            max_tokens: 3000
        });
        const content = response.choices[0].message.content || '[]';
        try {
            // Extract JSON array from response
            const match = content.match(/\[[\s\S]*\]/);
            if (match) {
                return JSON.parse(match[0]);
            }
        }
        catch (e) {
            console.error('Error parsing demo steps:', e);
            console.log('Raw content:', content);
        }
        return [];
    }
    /**
     * Generate end-user demo steps for web applications
     */
    async generateUserSteps(analysis, fileContents) {
        if (!this.openai)
            throw new Error('OpenAI not initialized');
        const response = await this.openai.chat.completions.create({
            model: this.model,
            messages: [
                {
                    role: 'system',
                    content: `You are creating an end-user demo script for a web application. Generate browser automation steps.

Each step should have:
- action: 'navigate' | 'click' | 'type' | 'scroll' | 'wait' | 'hover'
- selector: CSS selector for the element (if applicable)
- url: URL to navigate to (for navigate action)
- value: text to type (for type action)
- speechText: What to say while performing this action
- waitTime: milliseconds to wait (optional)

Return a JSON array. Example:
[
  {
    "id": "user-1",
    "action": "navigate",
    "url": "/",
    "speechText": "Let's start at the home page. Here you can see the main dashboard."
  },
  {
    "id": "user-2", 
    "action": "click",
    "selector": "#login-button",
    "speechText": "Click the login button to access your account."
  }
]

Generate 5-8 steps showing common user flows. Return ONLY valid JSON.`
                },
                {
                    role: 'user',
                    content: `Create an end-user demo for: ${analysis.name} (${analysis.type})
Frameworks: ${analysis.frameworks.join(', ')}`
                }
            ],
            temperature: 0.5,
            max_tokens: 2000
        });
        const content = response.choices[0].message.content || '[]';
        try {
            const match = content.match(/\[[\s\S]*\]/);
            if (match) {
                return JSON.parse(match[0]);
            }
        }
        catch (e) {
            console.error('Error parsing user steps:', e);
        }
        return [];
    }
    /**
     * Answer a user's question with context
     */
    async answerQuestion(question, context, apiKey) {
        // Get provider configuration
        const provider = vscode.workspace.getConfiguration('codenarrator').get('aiProvider') || 'groq';
        const config = PROVIDERS[provider] || PROVIDERS.groq;
        const openai = new openai_1.default({
            apiKey,
            baseURL: config.baseURL
        });
        const response = await openai.chat.completions.create({
            model: config.model,
            messages: [
                {
                    role: 'system',
                    content: `You are a helpful AI assistant explaining code during a live demo.
Keep your response concise (2-3 sentences) since it will be spoken aloud.
Use simple, clear language. Avoid jargon unless explaining it.

Current context:
- File: ${context.currentFile || 'Unknown'}
- Lines: ${context.currentLines?.start || '?'} to ${context.currentLines?.end || '?'}
- Current explanation: ${context.currentExplanation || 'None'}`
                },
                {
                    role: 'user',
                    content: question
                }
            ],
            temperature: 0.7,
            max_tokens: 200
        });
        return response.choices[0].message.content || "I'm sorry, I couldn't understand that question.";
    }
    /**
     * Check if project is a web application
     */
    isWebProject(analysis) {
        const webFrameworks = ['React', 'Vue', 'Angular', 'Next.js', 'Express', 'Django', 'Flask', 'FastAPI'];
        return analysis.frameworks.some(f => webFrameworks.includes(f));
    }
}
exports.Scanner = Scanner;
//# sourceMappingURL=scanner.js.map