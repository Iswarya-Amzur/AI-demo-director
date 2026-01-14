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
// Note: llama-3.3-70b-versatile has highest TPM (12K) on Groq free tier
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
// Token limits for Groq free tier - reduce content to stay under 12K TPM
const MAX_FILE_CONTENT_LENGTH = 3000; // Increased for better feature coverage
const MAX_KEY_FILES = 20; // Increased to capture files across multiple features
const MAX_FILE_TREE_LENGTH = 2000; // Increased for larger projects
// Sensitive file patterns to skip during demo generation
const SENSITIVE_FILE_PATTERNS = [
    // Environment and secrets
    '.env', '.env.local', '.env.development', '.env.production', '.env.test',
    '.env.staging', 'secrets.json', 'secrets.yaml', 'secrets.yml',
    // Credentials and keys
    'credentials.json', 'serviceAccountKey.json', 'firebase-adminsdk',
    '.pem', '.key', '.cert', '.crt', 'id_rsa', 'id_dsa', 'id_ecdsa', 'id_ed25519',
    // Config files that may contain secrets
    'config.production.json', 'config.prod.json', 'database.yml',
    // Auth related
    'auth.config', 'oauth', '.htpasswd', '.htaccess',
    // Cloud provider configs
    'aws-credentials', '.aws/credentials', 'gcloud', 'azure',
    // API keys
    'apikeys', 'api-keys', 'api_keys',
    // Docker secrets
    'docker-compose.override', '.dockerconfigjson',
    // CI/CD secrets
    '.github/workflows', 'gitlab-ci', 'jenkins', 'travis.yml',
    // Private
    'private', 'secret', 'password', 'token'
];
// File extensions to always skip
const SENSITIVE_EXTENSIONS = [
    '.pem', '.key', '.cert', '.crt', '.p12', '.pfx', '.jks'
];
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
        // Step 6: Generate end-user steps for all projects (for testing/demo purposes)
        let userSteps = [];
        const isWeb = this.isWebProject(projectAnalysis);
        console.log(`Project type: ${projectAnalysis.type}, Frameworks: ${projectAnalysis.frameworks.join(', ')}, Is Web: ${isWeb}`);
        // Always generate userSteps - user can configure appUrl for any running web app
        console.log('Generating end-user demo steps...');
        userSteps = await this.generateUserSteps(projectAnalysis, fileContents);
        console.log(`Generated ${userSteps.length} end-user steps`);
        return {
            projectName: projectAnalysis.name,
            projectType: projectAnalysis.type,
            generatedAt: new Date().toISOString(),
            summary: `A walkthrough of the ${projectAnalysis.name} ${projectAnalysis.type} project.`,
            steps: demoSteps,
            userSteps: userSteps,
            detectedPort: projectAnalysis.detectedPort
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
        // Detect port from various sources
        analysis.detectedPort = this.detectPort(rootPath);
        if (analysis.detectedPort) {
            console.log(`Detected application port: ${analysis.detectedPort}`);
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
     * Detect the port the application runs on
     */
    detectPort(rootPath) {
        // 1. Check .env file
        const envPath = path.join(rootPath, '.env');
        if (fs.existsSync(envPath)) {
            const envContent = fs.readFileSync(envPath, 'utf-8');
            const portMatch = envContent.match(/^PORT\s*=\s*(\d+)/m);
            if (portMatch)
                return parseInt(portMatch[1]);
        }
        // 2. Check .env.local
        const envLocalPath = path.join(rootPath, '.env.local');
        if (fs.existsSync(envLocalPath)) {
            const envContent = fs.readFileSync(envLocalPath, 'utf-8');
            const portMatch = envContent.match(/^PORT\s*=\s*(\d+)/m);
            if (portMatch)
                return parseInt(portMatch[1]);
        }
        // 3. Check package.json scripts for port
        const packageJsonPath = path.join(rootPath, 'package.json');
        if (fs.existsSync(packageJsonPath)) {
            try {
                const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
                const scripts = packageJson.scripts || {};
                // Check dev, start, serve scripts for port flags
                for (const scriptName of ['dev', 'start', 'serve']) {
                    const script = scripts[scriptName] || '';
                    // Match patterns like: -p 3001, --port 3001, -port=3001, PORT=3001
                    const portMatch = script.match(/(?:-p\s+|--port[=\s]+|PORT=)(\d+)/);
                    if (portMatch)
                        return parseInt(portMatch[1]);
                }
            }
            catch (e) {
                // Ignore parse errors
            }
        }
        // 4. Check vite.config.js/ts
        for (const configFile of ['vite.config.js', 'vite.config.ts']) {
            const configPath = path.join(rootPath, configFile);
            if (fs.existsSync(configPath)) {
                const content = fs.readFileSync(configPath, 'utf-8');
                const portMatch = content.match(/port\s*:\s*(\d+)/);
                if (portMatch)
                    return parseInt(portMatch[1]);
            }
        }
        // 5. Check next.config.js for custom port (rare, usually in scripts)
        // 6. Check for common server files
        for (const serverFile of ['server.js', 'server.ts', 'app.js', 'app.ts', 'index.js', 'src/index.js', 'src/server.js']) {
            const serverPath = path.join(rootPath, serverFile);
            if (fs.existsSync(serverPath)) {
                const content = fs.readFileSync(serverPath, 'utf-8');
                // Match: listen(3000), listen(PORT || 3000), .listen(3001)
                const portMatch = content.match(/\.listen\s*\(\s*(?:PORT\s*\|\|\s*)?(\d+)/);
                if (portMatch)
                    return parseInt(portMatch[1]);
            }
        }
        // Default: return undefined (will use config setting or 3000)
        return undefined;
    }
    /**
     * Get file tree structure (excluding sensitive files)
     */
    async getFileTree(rootPath, maxDepth = 4) {
        const ignorePatterns = [
            'node_modules', '.git', 'dist', 'build', 'out', '.next', '__pycache__',
            '.vscode', '.idea', 'coverage', '.nyc_output', 'vendor', '.cache'
        ];
        const ignoreExtensions = [
            '.lock', '.log', '.map', '.min.js', '.min.css', '.ico', '.png', '.jpg', '.jpeg', '.gif', '.svg',
            ...SENSITIVE_EXTENSIONS // Also ignore sensitive file extensions
        ];
        // Sensitive file name patterns to hide from tree
        const sensitiveNamePatterns = [
            '.env', 'secrets', 'credentials', 'serviceAccountKey', 'private',
            'apikey', 'api-key', 'api_key', '.pem', '.key', '.cert', 'password', 'token'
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
                    // Skip files matching sensitive patterns
                    const lowerItem = item.toLowerCase();
                    if (sensitiveNamePatterns.some(pattern => lowerItem.includes(pattern)))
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
                    content: `You are a code analysis expert. Identify the MOST important files for understanding this ${analysis.type} project.

## Goal
Select files that cover AT LEAST 3 distinct features of the application.

## File Selection Strategy
1. **Entry Point** (1 file): Main app file (index.ts, App.tsx, main.ts)
2. **Feature 1 Files** : Core feature - main component + logic/service
3. **Feature 2 Files** : Secondary feature - component + handler
4. **Feature 3 Files** : Third feature or utility - component + API/data layer
5. **Shared/Config** : Shared utilities, types, or config

## Priority Order
1. Main entry points (index.ts, App.tsx, main.ts)
2. Page/Route components (pages/, routes/, views/)
3. Feature-specific components with business logic
4. Services, hooks, or utilities that handle data
5. API routes or data layer files

CRITICAL: NEVER include sensitive files:
- NO .env, .env.local, .env.production, or any environment files
- NO credentials.json, secrets.json, serviceAccountKey files
- NO files with 'secret', 'password', 'token', 'apikey' in the name

Return ONLY a JSON array of 6-8 file paths. Example: ["src/App.tsx", "src/features/auth/Login.tsx", "src/features/auth/authService.ts", ...]`
                },
                {
                    role: 'user',
                    content: `Project: ${analysis.name} (${analysis.type})
Frameworks: ${analysis.frameworks.join(', ')}

Files:
${fileTree.substring(0, MAX_FILE_TREE_LENGTH)}`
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
     * Read content of key files (excluding sensitive files)
     * Adds line numbers to content for accurate AI reference
     */
    async readKeyFiles(rootPath, keyFiles) {
        const contents = new Map();
        // Filter out sensitive files first, then limit to MAX_KEY_FILES
        const safeFiles = keyFiles.filter(file => !this.isSensitiveFile(file));
        const limitedFiles = safeFiles.slice(0, MAX_KEY_FILES);
        for (const file of limitedFiles) {
            const fullPath = path.join(rootPath, file);
            try {
                if (fs.existsSync(fullPath)) {
                    const rawContent = fs.readFileSync(fullPath, 'utf-8');
                    // Add line numbers to help AI reference exact lines
                    const numberedContent = this.addLineNumbers(rawContent, MAX_FILE_CONTENT_LENGTH);
                    contents.set(file, numberedContent);
                }
            }
            catch (e) {
                console.error(`Error reading file ${file}:`, e);
            }
        }
        return contents;
    }
    /**
     * Add line numbers to content for accurate AI reference
     * Format: "  1: code here"
     */
    addLineNumbers(content, maxLength) {
        const lines = content.split('\n');
        let result = '';
        let currentLength = 0;
        for (let i = 0; i < lines.length; i++) {
            const lineNum = i + 1; // 1-based line numbers
            const paddedNum = String(lineNum).padStart(4, ' ');
            const numberedLine = `${paddedNum}: ${lines[i]}\n`;
            // Check if adding this line would exceed the limit
            if (currentLength + numberedLine.length > maxLength) {
                // Add truncation notice
                result += `\n... (truncated at line ${lineNum - 1}, file continues) ...\n`;
                break;
            }
            result += numberedLine;
            currentLength += numberedLine.length;
        }
        return result;
    }
    /**
     * Check if a file path matches sensitive patterns
     */
    isSensitiveFile(filePath) {
        const lowerPath = filePath.toLowerCase();
        // Check sensitive extensions
        for (const ext of SENSITIVE_EXTENSIONS) {
            if (lowerPath.endsWith(ext))
                return true;
        }
        // Check sensitive patterns
        for (const pattern of SENSITIVE_FILE_PATTERNS) {
            if (lowerPath.includes(pattern.toLowerCase()))
                return true;
        }
        return false;
    }
    /**
     * Generate demo steps using AI with comprehensive feature analysis
     */
    async generateSteps(fileContents, analysis) {
        if (!this.openai)
            throw new Error('OpenAI not initialized');
        // Filter out sensitive files and prepare content
        let filesPrompt = '';
        fileContents.forEach((content, filePath) => {
            // Skip sensitive files
            if (this.isSensitiveFile(filePath)) {
                console.log(`Skipping sensitive file: ${filePath}`);
                return;
            }
            filesPrompt += `\n=== ${filePath} ===\n${content}`;
        });
        const response = await this.openai.chat.completions.create({
            model: this.model,
            messages: [
                {
                    role: 'system',
                    content: `You are a Senior Technical Lead creating a comprehensive code walkthrough demo. Generate a FEATURE-BASED demo script with DETAILED explanations.

## Your Task
Create 12-15 demo steps organized around the TOP 3 FEATURES of this application.
Each step must provide COMPREHENSIVE feature understanding, not just brief descriptions.

## REQUIRED STRUCTURE (Follow this exactly)

### Introduction (2 steps)
- Step 1: **Architecture Overview** - Entry point, tech stack, how the app initializes
- Step 2: **Project Structure** - Key folders, file organization, design patterns used

### Feature 1: [Name the primary feature] (4 steps)
- Step 3: **Feature Overview** - What this feature does, its business value, entry point
- Step 4: **Workflow & Data Flow** - How requests travel through the system (trigger → logic → data → response)
- Step 5: **Core Implementation** - Main functions, their responsibilities, how they connect
- Step 6: **Integration & Dependencies** - APIs called, external services, middleware used

### Feature 2: [Name the secondary feature] (4 steps)
- Step 7: **Feature Overview** - Purpose and business value
- Step 8: **Workflow & Data Flow** - Request flow from UI to data layer
- Step 9: **Core Implementation** - Key functions and their roles
- Step 10: **Integration & Dependencies** - How it connects to other parts

### Feature 3: [Name the third feature] (4 steps)
- Step 11: **Feature Overview** - Purpose and value
- Step 12: **Workflow & Data Flow** - System flow
- Step 13: **Core Implementation** - Key code
- Step 14-15: **Integration & Utilities** - Supporting code and connections

## CRITICAL: Line Number Accuracy
Each file is provided with LINE NUMBERS in the format "   1: code here". 
You MUST use the EXACT line numbers shown. Example: "  15: function App()" means startLine is 15.

## Output Format
Return a JSON array where each step includes:
{
  "id": "step-1",
  "filePath": "exact/path/to/file.ts",
  "startLine": <EXACT line number from the code>,
  "endLine": <ending line number, 5-15 lines after startLine>,
  "title": "[Feature] - [Aspect]",
  "speechText": "<COMPREHENSIVE explanation - see below>"
}

## speechText Requirements (IMPORTANT!)
Each speechText MUST be 4-6 sentences and include:

For **Overview** steps:
"This is the [feature name] feature which [business purpose]. It allows users to [user action]. The workflow starts when [trigger], then [process], and finally [result]. This feature depends on [key dependencies]."

For **Workflow** steps:
"Let me walk you through how data flows in this feature. When a user [trigger action], this function [what it does]. It then calls [next function/service] which [its role]. The data is [transformed/validated/stored] and finally [response/update]. This follows the [pattern name] pattern."

For **Implementation** steps:
"This function [name] is responsible for [specific task]. It takes [inputs] and [what it does with them]. Notice how it [key technique or pattern]. This connects to [other parts] by [how it integrates]. Error handling is done through [mechanism]."

For **Integration** steps:
"This feature integrates with [services/modules]. The API endpoint [URL] handles [what]. It uses [middleware] for [purpose]. External dependencies include [list]. The response flows back through [path] to update the UI."

## Title Format
"[Feature Name] - [Step Type]"
Examples:
- "Architecture - App Entry Point"
- "Auth Feature - Workflow Overview"
- "Auth Feature - Login Implementation"
- "Tasks Feature - API Integration"

## Important Guidelines
- Generate 12-15 steps (not less!)
- speechText must be 4-6 sentences with SPECIFIC details from the code
- Mention actual function names, file names, and how they connect
- Explain the "WHY" and "HOW", not just "WHAT"
- USE EXACT LINE NUMBERS from the numbered code
- NEVER reference .env files, secrets, or credentials

Return ONLY a valid JSON array. No markdown, no explanation text.`
                },
                {
                    role: 'user',
                    content: `Project: ${analysis.name}
Type: ${analysis.type}
Frameworks: ${analysis.frameworks.join(', ')}
Languages: ${analysis.languages.join(', ')}

Key Files to Analyze (with line numbers shown as "LINE_NUM: code"):
${filesPrompt}`
                }
            ],
            temperature: 0.3,
            max_tokens: 6000 // Increased for comprehensive feature explanations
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
     * Analyzes actual codebase to create accurate browser automation steps
     */
    async generateUserSteps(analysis, fileContents) {
        if (!this.openai)
            throw new Error('OpenAI not initialized');
        // Build context from actual file contents
        let codeContext = '';
        fileContents.forEach((content, filePath) => {
            // Focus on files that define UI/routes
            const isRelevant = filePath.includes('page') ||
                filePath.includes('route') ||
                filePath.includes('App') ||
                filePath.includes('component') ||
                filePath.includes('view') ||
                filePath.includes('screen') ||
                filePath.includes('index');
            if (isRelevant || codeContext.length < 3000) {
                codeContext += `\n=== ${filePath} ===\n${content.substring(0, 1500)}\n`;
            }
        });
        const response = await this.openai.chat.completions.create({
            model: this.model,
            messages: [
                {
                    role: 'system',
                    content: `You are analyzing a web application's source code to generate Playwright browser automation steps.

CRITICAL: Generate steps based ONLY on features visible in the provided code.
- Do NOT invent features like login, authentication, user management unless the code shows them
- Look for: forms, inputs, buttons, links, navigation elements in the actual JSX/HTML

Generate 3-5 browser demo steps as a JSON array.

SELECTOR RULES (VERY IMPORTANT):
- For inputs: Use "input[placeholder*='task']" or "input[type='text']" or "#taskInput" or ".task-input"
- For textareas: Use "textarea" or "textarea[placeholder*='description']"
- For buttons: Use "button" or "button[type='submit']" or ".add-button" or "#addBtn"
- PREFER simple tag selectors like "input", "button", "textarea" over complex selectors
- LOOK for actual class names and IDs in the code provided

ACTION RULES:
1. First step: Navigate to "/" with action="navigate"
2. For input fields: Use action="type" with selector and value (the text to type)
3. For buttons: Use action="click" with selector
4. For scrolling: Use action="scroll"

EXAMPLE for a task manager:
[
  {"id":"user-1","action":"navigate","url":"/","speechText":"Welcome to the task manager application."},
  {"id":"user-2","action":"type","selector":"input[type='text']","value":"Buy groceries","speechText":"Let me add a new task. I'll type the task title here."},
  {"id":"user-3","action":"type","selector":"textarea","value":"Get milk, eggs, and bread","speechText":"Now I'll add a description for more details."},
  {"id":"user-4","action":"click","selector":"button","speechText":"Finally, I'll click the add button to create the task."},
  {"id":"user-5","action":"scroll","speechText":"Let's scroll down to see our tasks."}
]

Return ONLY a valid JSON array. No markdown code blocks, no explanation text.`
                },
                {
                    role: 'user',
                    content: `Project: ${analysis.name} (${analysis.type})
Frameworks: ${analysis.frameworks.join(', ')}

Analyze this code and generate demo steps. Look carefully for:
- Form elements: <input>, <textarea>, <button>, <form>
- CSS classes and IDs used in the code
- What the application actually does

CODE:
${codeContext.substring(0, 6000)}`
                }
            ],
            temperature: 0.2, // Lower temperature for more accurate/consistent output
            max_tokens: 1500
        });
        const content = response.choices[0].message.content || '[]';
        console.log('AI response for userSteps:', content);
        try {
            const match = content.match(/\[[\s\S]*\]/);
            if (match) {
                const parsed = JSON.parse(match[0]);
                if (parsed.length > 0) {
                    return parsed;
                }
            }
        }
        catch (e) {
            console.error('Error parsing user steps:', e);
        }
        // Fallback: return generic demo steps based on what we know
        console.log('Using fallback default user steps');
        return [
            {
                id: 'user-1',
                action: 'navigate',
                url: '/',
                speechText: `Welcome to ${analysis.name}! This is the main page of the application.`
            },
            {
                id: 'user-2',
                action: 'scroll',
                speechText: 'Let me scroll down to show you the content on this page.'
            },
            {
                id: 'user-3',
                action: 'scroll',
                speechText: 'The application is built with ' + (analysis.frameworks.join(' and ') || 'modern web technologies') + '.'
            }
        ];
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
        const webFrameworks = ['React', 'Vue', 'Angular', 'Next.js', 'Express', 'Django', 'Flask', 'FastAPI', 'NestJS', 'Svelte', 'Nuxt', 'Gatsby', 'Remix'];
        const webProjectTypes = ['React Application', 'Vue Application', 'Angular Application', 'Next.js Application', 'Node.js Server', 'NestJS Application', 'Django Application', 'Flask Application', 'FastAPI Application'];
        return analysis.frameworks.some(f => webFrameworks.includes(f)) ||
            webProjectTypes.includes(analysis.type);
    }
    /**
     * Generate comprehensive application documentation using AI
     * This is triggered after completing a developer demo walkthrough
     */
    async generateDocumentation(rootPath, apiKey, demoScript) {
        // Get provider configuration
        const provider = vscode.workspace.getConfiguration('codenarrator').get('aiProvider') || 'groq';
        const config = PROVIDERS[provider] || PROVIDERS.groq;
        this.model = config.model;
        this.openai = new openai_1.default({
            apiKey,
            baseURL: config.baseURL
        });
        console.log(`Generating documentation using ${provider} with model ${this.model}`);
        // Step 1: Analyze project structure
        const projectAnalysis = await this.analyzeProject(rootPath);
        // Step 2: Get file tree
        const fileTree = await this.getFileTree(rootPath, 5);
        // Step 3: Identify and read all key files (more comprehensive for docs)
        const keyFiles = await this.identifyKeyFilesForDocs(fileTree, projectAnalysis);
        const fileContents = await this.readKeyFilesForDocs(rootPath, keyFiles);
        // Step 4: Generate documentation in parts to handle token limits
        const part1 = await this.generateDocPart1(projectAnalysis, fileTree, fileContents);
        const part2 = await this.generateDocPart2(projectAnalysis, fileContents, demoScript);
        // Combine parts into final document
        const fullDoc = this.combineDocumentation(projectAnalysis, part1, part2);
        return fullDoc;
    }
    /**
     * Identify key files for documentation (more comprehensive than demo)
     */
    async identifyKeyFilesForDocs(fileTree, analysis) {
        if (!this.openai)
            throw new Error('OpenAI not initialized');
        const response = await this.openai.chat.completions.create({
            model: this.model,
            messages: [
                {
                    role: 'system',
                    content: `You are a code analysis expert. Identify the 6-8 MOST important files for generating comprehensive documentation of this ${analysis.type} project.

Include: entry points, main logic, key components, services, API routes, models/types, configuration files.

Return ONLY a JSON array of file paths. Example: ["src/index.ts", "src/App.tsx", "src/services/api.ts"]`
                },
                {
                    role: 'user',
                    content: `Project: ${analysis.name} (${analysis.type})
Frameworks: ${analysis.frameworks.join(', ')}

Files:
${fileTree.substring(0, 3000)}`
                }
            ],
            temperature: 0.3,
            max_tokens: 600
        });
        const content = response.choices[0].message.content || '[]';
        try {
            const match = content.match(/\[[\s\S]*\]/);
            if (match) {
                return JSON.parse(match[0]);
            }
        }
        catch (e) {
            console.error('Error parsing key files for docs:', e);
        }
        return analysis.entryPoints;
    }
    /**
     * Read key files for documentation (with higher limits)
     */
    async readKeyFilesForDocs(rootPath, keyFiles) {
        const contents = new Map();
        const maxFiles = 8;
        const maxContentPerFile = 4000;
        const limitedFiles = keyFiles.slice(0, maxFiles);
        for (const file of limitedFiles) {
            const fullPath = path.join(rootPath, file);
            try {
                if (fs.existsSync(fullPath)) {
                    const content = fs.readFileSync(fullPath, 'utf-8');
                    contents.set(file, content.substring(0, maxContentPerFile));
                }
            }
            catch (e) {
                console.error(`Error reading file ${file}:`, e);
            }
        }
        return contents;
    }
    /**
     * Generate Part 1: High-Level Overview
     */
    async generateDocPart1(analysis, fileTree, fileContents) {
        if (!this.openai)
            throw new Error('OpenAI not initialized');
        let filesPrompt = '';
        fileContents.forEach((content, filePath) => {
            filesPrompt += `\n=== ${filePath} ===\n${content.substring(0, 2000)}`;
        });
        const response = await this.openai.chat.completions.create({
            model: this.model,
            messages: [
                {
                    role: 'system',
                    content: `You are a Senior Technical Lead and Documentation Specialist. Generate Part 1 of a comprehensive System Architecture documentation.

Create these sections in Markdown format:

## 1. High-Level Overview

### 1.1 Business Logic Summary
Explain the core problem this application solves and the primary business value it provides.

### 1.2 Architecture Overview
Describe the high-level architecture (e.g., MVC, Microservices, Monolith) and create an ASCII diagram showing the main components and their relationships.

### 1.3 Technology Stack
Create a table listing all technologies, frameworks, and libraries used.

### 1.4 Code Setup & Installation
Explain how to set up the environment, install dependencies, and run the application locally.

Be thorough but concise. Use proper Markdown formatting with tables and code blocks where appropriate.`
                },
                {
                    role: 'user',
                    content: `Project: ${analysis.name}
Type: ${analysis.type}
Frameworks: ${analysis.frameworks.join(', ')}
Languages: ${analysis.languages.join(', ')}

File Structure:
${fileTree.substring(0, 2000)}

Key Files:
${filesPrompt.substring(0, 6000)}`
                }
            ],
            temperature: 0.5,
            max_tokens: 3000
        });
        return response.choices[0].message.content || '';
    }
    /**
     * Generate Part 2: Feature Documentation with flowcharts
     */
    async generateDocPart2(analysis, fileContents, demoScript) {
        if (!this.openai)
            throw new Error('OpenAI not initialized');
        let filesPrompt = '';
        fileContents.forEach((content, filePath) => {
            filesPrompt += `\n=== ${filePath} ===\n${content.substring(0, 2000)}`;
        });
        // Include demo steps as context if available
        let demoContext = '';
        if (demoScript?.steps) {
            demoContext = `\nDemo Walkthrough Steps:\n${demoScript.steps.map((s) => `- ${s.title || s.filePath}: ${s.speechText?.substring(0, 100)}`).join('\n')}`;
        }
        const response = await this.openai.chat.completions.create({
            model: this.model,
            messages: [
                {
                    role: 'system',
                    content: `You are a Senior Technical Lead and Documentation Specialist. Generate Part 2: Feature Documentation.

Identify 3-5 key features in this application. For EACH feature, use this EXACT format:

## [Feature Name]

### 1. Workflow Overview
Step-by-step explanation of how a user request travels through the system.

### 2. Flowchart (Mermaid.js)
\`\`\`mermaid
flowchart TD
    A[Start] --> B[Process]
    B --> C{Decision}
    C -->|Yes| D[Action 1]
    C -->|No| E[Action 2]
    D --> F[End]
    E --> F
\`\`\`

### 3. File & Function Map
| File Path | Function Name | Responsibility |
|-----------|---------------|----------------|
| path/file.ts | functionName | What it does |

### 4. Dependencies
List external services, libraries, or internal modules this feature uses.

---

Be specific and accurate based on the code provided. Each flowchart should accurately represent the code logic.`
                },
                {
                    role: 'user',
                    content: `Project: ${analysis.name} (${analysis.type})
Frameworks: ${analysis.frameworks.join(', ')}
${demoContext}

Key Files:
${filesPrompt.substring(0, 8000)}`
                }
            ],
            temperature: 0.5,
            max_tokens: 4000
        });
        return response.choices[0].message.content || '';
    }
    /**
     * Combine all documentation parts into final document
     */
    combineDocumentation(analysis, part1, part2) {
        const header = `# ${analysis.name} - System Architecture and Feature Documentation

> Auto-generated by CodeNarrator AI on ${new Date().toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        })}

---

`;
        const tableOfContents = `## Table of Contents

1. [High-Level Overview](#1-high-level-overview)
   - [Business Logic Summary](#11-business-logic-summary)
   - [Architecture Overview](#12-architecture-overview)
   - [Technology Stack](#13-technology-stack)
   - [Code Setup & Installation](#14-code-setup--installation)
2. [Feature Documentation](#feature-documentation)

---

`;
        return header + tableOfContents + part1 + '\n\n---\n\n# Feature Documentation\n\n' + part2;
    }
}
exports.Scanner = Scanner;
//# sourceMappingURL=scanner.js.map