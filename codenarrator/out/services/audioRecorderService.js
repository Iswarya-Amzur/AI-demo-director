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
exports.AudioRecorderService = void 0;
const vscode = __importStar(require("vscode"));
const http = __importStar(require("http"));
/**
 * Audio Recorder Service
 * Opens a local web server with a recording page that has full microphone access
 */
class AudioRecorderService {
    constructor() {
        this.server = null;
        this.port = 0;
        this.onAudioRecorded = null;
        this.serverStarted = false;
    }
    /**
     * Start recording by opening a browser window with mic access
     */
    async startRecording(onComplete) {
        this.onAudioRecorded = onComplete;
        // Start local server if not running
        if (!this.serverStarted) {
            await this.startServer();
        }
        // Open the recording page in the default browser
        const recordingUrl = `http://localhost:${this.port}`;
        await vscode.env.openExternal(vscode.Uri.parse(recordingUrl));
    }
    /**
     * Start a local HTTP server to serve the recording page
     */
    async startServer() {
        return new Promise((resolve, reject) => {
            this.server = http.createServer((req, res) => {
                if (req.method === 'GET' && req.url === '/') {
                    // Serve the recording HTML page
                    res.writeHead(200, { 'Content-Type': 'text/html' });
                    res.end(this.getRecordingPageHtml());
                }
                else if (req.method === 'POST' && req.url === '/audio') {
                    // Receive recorded audio
                    let body = '';
                    req.on('data', chunk => body += chunk);
                    req.on('end', () => {
                        try {
                            const data = JSON.parse(body);
                            if (this.onAudioRecorded && data.audio && data.mimeType) {
                                this.onAudioRecorded(data.audio, data.mimeType);
                            }
                            res.writeHead(200, { 'Content-Type': 'application/json' });
                            res.end(JSON.stringify({ success: true }));
                        }
                        catch (e) {
                            res.writeHead(400);
                            res.end('Invalid data');
                        }
                    });
                }
                else if (req.method === 'POST' && req.url === '/cancel') {
                    res.writeHead(200);
                    res.end('OK');
                }
                else {
                    res.writeHead(404);
                    res.end('Not found');
                }
            });
            // Find an available port
            this.server.listen(0, '127.0.0.1', () => {
                const address = this.server.address();
                if (address && typeof address === 'object') {
                    this.port = address.port;
                    this.serverStarted = true;
                    console.log(`[AudioRecorder] Server running on port ${this.port}`);
                    resolve();
                }
                else {
                    reject(new Error('Failed to get server port'));
                }
            });
            this.server.on('error', (err) => {
                console.error('[AudioRecorder] Server error:', err);
                reject(err);
            });
        });
    }
    /**
     * Generate the HTML page for recording
     */
    getRecordingPageHtml() {
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>CodeNarrator - Voice Recording</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
            color: white;
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding: 20px;
        }
        .container {
            text-align: center;
            max-width: 400px;
        }
        h1 {
            font-size: 1.5em;
            margin-bottom: 10px;
            color: #4fc3f7;
        }
        p {
            color: #b0b0b0;
            margin-bottom: 30px;
        }
        .mic-button {
            width: 120px;
            height: 120px;
            border-radius: 50%;
            border: none;
            background: linear-gradient(145deg, #4CAF50, #45a049);
            color: white;
            font-size: 3em;
            cursor: pointer;
            transition: all 0.3s ease;
            box-shadow: 0 8px 25px rgba(76, 175, 80, 0.4);
        }
        .mic-button:hover {
            transform: scale(1.05);
        }
        .mic-button.recording {
            background: linear-gradient(145deg, #f44336, #d32f2f);
            box-shadow: 0 8px 25px rgba(244, 67, 54, 0.4);
            animation: pulse 1s infinite;
        }
        .mic-button:disabled {
            background: #666;
            cursor: not-allowed;
            box-shadow: none;
        }
        @keyframes pulse {
            0% { transform: scale(1); }
            50% { transform: scale(1.08); }
            100% { transform: scale(1); }
        }
        .status {
            margin-top: 30px;
            font-size: 1.1em;
            min-height: 30px;
        }
        .status.recording {
            color: #f44336;
        }
        .status.processing {
            color: #ffeb3b;
        }
        .status.success {
            color: #4CAF50;
        }
        .timer {
            font-size: 2em;
            font-family: monospace;
            margin-top: 15px;
            color: #4fc3f7;
        }
        .instructions {
            margin-top: 30px;
            padding: 15px;
            background: rgba(255,255,255,0.1);
            border-radius: 8px;
            font-size: 0.9em;
            line-height: 1.6;
        }
        .cancel-btn {
            margin-top: 20px;
            padding: 10px 30px;
            background: transparent;
            border: 1px solid #666;
            color: #999;
            border-radius: 20px;
            cursor: pointer;
            transition: all 0.2s;
        }
        .cancel-btn:hover {
            border-color: #f44336;
            color: #f44336;
        }
        .visualizer {
            width: 200px;
            height: 60px;
            margin: 20px auto;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
        }
        .visualizer-bar {
            width: 6px;
            height: 10px;
            background: #4fc3f7;
            border-radius: 3px;
            transition: height 0.1s;
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>🎙️ CodeNarrator Voice Input</h1>
        <p>Click the microphone to start recording your question</p>
        
        <button id="micBtn" class="mic-button" onclick="toggleRecording()">🎤</button>
        
        <div class="visualizer" id="visualizer" style="display: none;">
            ${Array(20).fill('<div class="visualizer-bar"></div>').join('')}
        </div>
        
        <div id="timer" class="timer" style="display: none;">00:00</div>
        
        <div id="status" class="status">Ready to record</div>
        
        <div class="instructions">
            <strong>Instructions:</strong><br>
            1. Click the microphone button<br>
            2. Speak your question clearly<br>
            3. Click again to stop and send<br>
            4. This window will close automatically
        </div>
        
        <button class="cancel-btn" onclick="cancelAndClose()">Cancel</button>
    </div>

    <script>
        let mediaRecorder = null;
        let audioChunks = [];
        let isRecording = false;
        let startTime = 0;
        let timerInterval = null;
        let audioContext = null;
        let analyser = null;

        async function toggleRecording() {
            if (isRecording) {
                stopRecording();
            } else {
                await startRecording();
            }
        }

        async function startRecording() {
            const micBtn = document.getElementById('micBtn');
            const status = document.getElementById('status');
            const timer = document.getElementById('timer');
            const visualizer = document.getElementById('visualizer');

            try {
                status.textContent = 'Requesting microphone access...';
                
                const stream = await navigator.mediaDevices.getUserMedia({ 
                    audio: {
                        channelCount: 1,
                        sampleRate: 16000,
                        echoCancellation: true,
                        noiseSuppression: true
                    }
                });

                // Setup audio visualization
                audioContext = new AudioContext();
                analyser = audioContext.createAnalyser();
                const source = audioContext.createMediaStreamSource(stream);
                source.connect(analyser);
                analyser.fftSize = 64;
                visualizer.style.display = 'flex';
                visualizeAudio();

                // Create MediaRecorder
                const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') 
                    ? 'audio/webm;codecs=opus' 
                    : 'audio/webm';
                
                mediaRecorder = new MediaRecorder(stream, { mimeType });
                audioChunks = [];

                mediaRecorder.ondataavailable = (event) => {
                    if (event.data.size > 0) {
                        audioChunks.push(event.data);
                    }
                };

                mediaRecorder.onstop = async () => {
                    status.textContent = 'Processing...';
                    status.className = 'status processing';
                    
                    // Stop visualization
                    visualizer.style.display = 'none';
                    if (audioContext) {
                        audioContext.close();
                    }

                    // Convert to base64
                    const audioBlob = new Blob(audioChunks, { type: mimeType });
                    const reader = new FileReader();
                    
                    reader.onloadend = async () => {
                        const base64Audio = reader.result.split(',')[1];
                        
                        // Send to VS Code extension
                        try {
                            const response = await fetch('/audio', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    audio: base64Audio,
                                    mimeType: mimeType
                                })
                            });
                            
                            if (response.ok) {
                                status.textContent = 'Sent! You can close this window.';
                                status.className = 'status success';
                                
                                // Auto-close after a short delay
                                setTimeout(() => window.close(), 1500);
                            } else {
                                status.textContent = 'Failed to send. Please try again.';
                            }
                        } catch (e) {
                            status.textContent = 'Error: ' + e.message;
                        }
                    };
                    
                    reader.readAsDataURL(audioBlob);
                    
                    // Stop all tracks
                    stream.getTracks().forEach(track => track.stop());
                };

                // Start recording
                mediaRecorder.start(100);
                isRecording = true;
                micBtn.classList.add('recording');
                micBtn.textContent = '⏹️';
                status.textContent = 'Recording... Click to stop';
                status.className = 'status recording';
                
                // Start timer
                startTime = Date.now();
                timer.style.display = 'block';
                timerInterval = setInterval(updateTimer, 100);

            } catch (error) {
                console.error('Recording error:', error);
                status.textContent = 'Microphone access denied. Please allow and try again.';
                status.className = 'status';
            }
        }

        function stopRecording() {
            if (mediaRecorder && mediaRecorder.state !== 'inactive') {
                mediaRecorder.stop();
            }
            
            isRecording = false;
            const micBtn = document.getElementById('micBtn');
            micBtn.classList.remove('recording');
            micBtn.textContent = '🎤';
            micBtn.disabled = true;
            
            clearInterval(timerInterval);
        }

        function updateTimer() {
            const elapsed = Math.floor((Date.now() - startTime) / 1000);
            const mins = Math.floor(elapsed / 60).toString().padStart(2, '0');
            const secs = (elapsed % 60).toString().padStart(2, '0');
            document.getElementById('timer').textContent = mins + ':' + secs;
        }

        function visualizeAudio() {
            if (!analyser || !isRecording) return;
            
            const bars = document.querySelectorAll('.visualizer-bar');
            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            analyser.getByteFrequencyData(dataArray);
            
            bars.forEach((bar, i) => {
                const value = dataArray[i] || 0;
                const height = Math.max(10, (value / 255) * 50);
                bar.style.height = height + 'px';
            });
            
            requestAnimationFrame(visualizeAudio);
        }

        function cancelAndClose() {
            fetch('/cancel', { method: 'POST' }).catch(() => {});
            window.close();
        }

        // Handle page close
        window.addEventListener('beforeunload', () => {
            if (mediaRecorder && mediaRecorder.state !== 'inactive') {
                mediaRecorder.stop();
            }
        });
    </script>
</body>
</html>`;
    }
    /**
     * Stop the server
     */
    dispose() {
        if (this.server) {
            this.server.close();
            this.server = null;
            this.serverStarted = false;
        }
    }
}
exports.AudioRecorderService = AudioRecorderService;
//# sourceMappingURL=audioRecorderService.js.map