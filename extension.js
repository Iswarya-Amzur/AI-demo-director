const vscode = require('vscode');
const { WebSocketServer } = require('ws');

/** @type {WebSocketServer | null} */
let wss = null;

/** @type {vscode.TextEditorDecorationType | null} */
let highlightDecorationType = null;

/** @type {vscode.TextEditor | null} */
let currentDecoratedEditor = null;

/**
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
    console.log('AI Demo Director is now active!');

    // Create the highlight decoration type with yellow background
    highlightDecorationType = vscode.window.createTextEditorDecorationType({
        backgroundColor: 'rgba(255, 255, 0, 0.3)',
        isWholeLine: true,
        overviewRulerColor: 'yellow',
        overviewRulerLane: vscode.OverviewRulerLane.Full
    });

    // Start WebSocket server on port 54321
    startWebSocketServer();

    // Register a command to manually start the server (useful for debugging)
    const startCommand = vscode.commands.registerCommand('ai-demo-director.start', () => {
        if (wss) {
            vscode.window.showInformationMessage('WebSocket server is already running on port 54321');
        } else {
            startWebSocketServer();
        }
    });

    context.subscriptions.push(startCommand);

    // Clean up on deactivation
    context.subscriptions.push({
        dispose: () => {
            stopWebSocketServer();
            if (highlightDecorationType) {
                highlightDecorationType.dispose();
            }
        }
    });
}

function startWebSocketServer() {
    try {
        wss = new WebSocketServer({ port: 54321 });

        wss.on('listening', () => {
            console.log('AI Demo Director WebSocket server listening on port 54321');
            vscode.window.showInformationMessage('AI Demo Director: WebSocket server started on port 54321');
        });

        wss.on('connection', (ws) => {
            console.log('Client connected to AI Demo Director');

            ws.on('message', async (data) => {
                try {
                    const message = JSON.parse(data.toString());
                    console.log('Received command:', message);

                    const result = await handleCommand(message);
                    ws.send(JSON.stringify(result));
                } catch (error) {
                    console.error('Error processing message:', error);
                    ws.send(JSON.stringify({
                        success: false,
                        error: error.message
                    }));
                }
            });

            ws.on('close', () => {
                console.log('Client disconnected from AI Demo Director');
            });

            ws.on('error', (error) => {
                console.error('WebSocket client error:', error);
            });
        });

        wss.on('error', (error) => {
            console.error('WebSocket server error:', error);
            vscode.window.showErrorMessage(`AI Demo Director: WebSocket server error - ${error.message}`);
        });

    } catch (error) {
        console.error('Failed to start WebSocket server:', error);
        vscode.window.showErrorMessage(`AI Demo Director: Failed to start server - ${error.message}`);
    }
}

function stopWebSocketServer() {
    if (wss) {
        wss.close();
        wss = null;
        console.log('AI Demo Director WebSocket server stopped');
    }
}

/**
 * Handle incoming commands from WebSocket clients
 * @param {object} command - The command object
 * @returns {Promise<object>} - Result of the command execution
 */
async function handleCommand(command) {
    const { type, ...params } = command;

    switch (type) {
        case 'OPEN_FILE':
            return await handleOpenFile(params);

        case 'HIGHLIGHT':
            return await handleHighlight(params);

        case 'CLEAR':
            return handleClear();

        default:
            return {
                success: false,
                error: `Unknown command type: ${type}`
            };
    }
}

/**
 * Handle OPEN_FILE command
 * @param {object} params - Command parameters
 * @param {string} params.filePath - Path to the file to open
 */
async function handleOpenFile(params) {
    const { filePath } = params;

    if (!filePath) {
        return {
            success: false,
            error: 'filePath is required for OPEN_FILE command'
        };
    }

    try {
        const uri = vscode.Uri.file(filePath);
        const document = await vscode.workspace.openTextDocument(uri);
        await vscode.window.showTextDocument(document, {
            preview: false,
            preserveFocus: false
        });

        return {
            success: true,
            message: `Opened file: ${filePath}`
        };
    } catch (error) {
        return {
            success: false,
            error: `Failed to open file: ${error.message}`
        };
    }
}

/**
 * Handle HIGHLIGHT command
 * @param {object} params - Command parameters
 * @param {number} params.startLine - Start line (1-based)
 * @param {number} params.endLine - End line (1-based)
 */
async function handleHighlight(params) {
    const { startLine, endLine } = params;

    if (typeof startLine !== 'number' || typeof endLine !== 'number') {
        return {
            success: false,
            error: 'startLine and endLine are required numbers for HIGHLIGHT command'
        };
    }

    const editor = vscode.window.activeTextEditor;

    if (!editor) {
        return {
            success: false,
            error: 'No active text editor'
        };
    }

    try {
        // Convert 1-based line numbers to 0-based
        const startLineZeroBased = Math.max(0, startLine - 1);
        const endLineZeroBased = Math.max(0, endLine - 1);

        // Create the range for highlighting
        const startPos = new vscode.Position(startLineZeroBased, 0);
        const endPos = new vscode.Position(endLineZeroBased, editor.document.lineAt(endLineZeroBased).text.length);
        const range = new vscode.Range(startPos, endPos);

        // Apply the decoration
        if (highlightDecorationType) {
            editor.setDecorations(highlightDecorationType, [range]);
            currentDecoratedEditor = editor;
        }

        // Scroll to reveal the highlighted range in the center
        editor.revealRange(range, vscode.TextEditorRevealType.InCenter);

        return {
            success: true,
            message: `Highlighted lines ${startLine} to ${endLine}`
        };
    } catch (error) {
        return {
            success: false,
            error: `Failed to highlight: ${error.message}`
        };
    }
}

/**
 * Handle CLEAR command - removes all decorations
 */
function handleClear() {
    try {
        if (highlightDecorationType && currentDecoratedEditor) {
            currentDecoratedEditor.setDecorations(highlightDecorationType, []);
            currentDecoratedEditor = null;
        }

        // Also clear decorations from the active editor if different
        const activeEditor = vscode.window.activeTextEditor;
        if (highlightDecorationType && activeEditor) {
            activeEditor.setDecorations(highlightDecorationType, []);
        }

        return {
            success: true,
            message: 'Cleared all decorations'
        };
    } catch (error) {
        return {
            success: false,
            error: `Failed to clear decorations: ${error.message}`
        };
    }
}

function deactivate() {
    stopWebSocketServer();
    if (highlightDecorationType) {
        highlightDecorationType.dispose();
        highlightDecorationType = null;
    }
}

module.exports = {
    activate,
    deactivate
};
