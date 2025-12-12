# AI Demo Director

A VS Code extension that acts as a **remote control receiver** for automated code demonstrations. Control VS Code from external Python scripts via WebSocket commands to open files, highlight code sections, and provide AI-powered voice narration.

Perfect for creating automated code walkthroughs, technical presentations, and educational demos.

---

## 📋 Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Command Reference](#command-reference)
- [Python Client API](#python-client-api)
- [Creating Custom Demos](#creating-custom-demos)
- [Troubleshooting](#troubleshooting)
- [Advanced Usage](#advanced-usage)

---

## ✨ Features

- **🔌 WebSocket Server**: Built-in WebSocket server on port 54321
- **📂 Remote File Opening**: Open any file in VS Code from Python scripts
- **🎨 Code Highlighting**: Apply yellow background highlighting to specific line ranges
- **📍 Auto Scrolling**: Automatically scroll to highlighted sections
- **🎤 Voice Narration**: Integrated text-to-speech for AI-powered explanations
- **⚡ Real-time Control**: Instant command execution and feedback

---

## 🏗️ Architecture

```
┌─────────────────────┐         WebSocket          ┌──────────────────┐
│   Python Script     │◄─────────────────────────►│  VS Code         │
│                     │      (Port 54321)          │  Extension       │
│  - Send Commands    │                            │                  │
│  - Voice Narration  │                            │  - Open Files    │
│  - Control Flow     │                            │  - Highlight     │
└─────────────────────┘                            │  - Scroll        │
                                                   └──────────────────┘
```

### Components

1. **VS Code Extension** (`extension.js`)
   - Starts WebSocket server on activation
   - Listens for commands from Python clients
   - Executes VS Code API commands
   - Returns success/error responses

2. **Python Client** (`demo_with_voice.py`)
   - Connects to WebSocket server
   - Sends JSON commands
   - Provides text-to-speech narration
   - Coordinates demo timing

---

## 🚀 Installation

### Prerequisites

- **VS Code**: Version 1.74.0 or higher
- **Node.js**: Version 14 or higher
- **Python**: Version 3.7 or higher

### Step 1: Install Extension Dependencies

```powershell
cd d:\AI-demo-director
npm install
```

This installs the `ws` WebSocket library.

### Step 2: Install Python Dependencies

```powershell
pip install websocket-client pyttsx3
```

- **websocket-client**: WebSocket client library
- **pyttsx3**: Text-to-speech engine

### Step 3: Launch the Extension

1. Open the `AI-demo-director` folder in VS Code
2. Press **F5** to start debugging
3. A new "Extension Development Host" window will open
4. The WebSocket server starts automatically on port **54321**

You should see a notification: *"AI Demo Director: WebSocket server started on port 54321"*

---

## 🎯 Quick Start

### 1. Start the Extension

Press **F5** in VS Code to launch the Extension Development Host.

### 2. Run the Demo Script

```powershell
python demo_with_voice.py
```

You'll hear AI voice narration while VS Code:
- Opens `extension.js`
- Highlights key code sections
- Scrolls automatically to each section

### 3. Expected Output

```
✅ Connected to AI Demo Director
🔊 Speaking: Welcome to the AI Demo Director code walkthrough.
Response: {'success': True, 'message': 'Opened file: d:/AI-demo-director/extension.js'}
🔊 Speaking: Let's explore the VS Code extension code.
...
```

---

## 📖 Command Reference

All commands are sent as JSON objects via WebSocket. Each command returns a response indicating success or failure.

### OPEN_FILE

Opens a file in VS Code.

**Request:**
```json
{
  "type": "OPEN_FILE",
  "filePath": "C:/path/to/file.js"
}
```

**Parameters:**
- `filePath` (string, required): Absolute path to the file

**Response:**
```json
{
  "success": true,
  "message": "Opened file: C:/path/to/file.js"
}
```

**Example:**
```python
send_command(ws, {
    "type": "OPEN_FILE",
    "filePath": "d:/projects/main.py"
})
```

---

### HIGHLIGHT

Applies yellow background highlighting to a range of lines and scrolls to show it.

**Request:**
```json
{
  "type": "HIGHLIGHT",
  "startLine": 10,
  "endLine": 25
}
```

**Parameters:**
- `startLine` (number, required): Starting line number (1-based)
- `endLine` (number, required): Ending line number (1-based, inclusive)

**Response:**
```json
{
  "success": true,
  "message": "Highlighted lines 10 to 25"
}
```

**Notes:**
- Line numbers are **1-based** (first line = 1)
- The highlight uses a semi-transparent yellow background: `rgba(255, 255, 0, 0.3)`
- Editor automatically scrolls to center the highlighted range
- Previous highlights are cleared when a new highlight is applied

**Example:**
```python
send_command(ws, {
    "type": "HIGHLIGHT",
    "startLine": 15,
    "endLine": 30
})
```

---

### CLEAR

Removes all highlighting decorations.

**Request:**
```json
{
  "type": "CLEAR"
}
```

**Parameters:** None

**Response:**
```json
{
  "success": true,
  "message": "Cleared all decorations"
}
```

**Example:**
```python
send_command(ws, {"type": "CLEAR"})
```

---

## 🐍 Python Client API

### Basic Connection

```python
import websocket
import json

# Connect to the extension
ws = websocket.create_connection("ws://localhost:54321")

# Send a command
ws.send(json.dumps({"type": "OPEN_FILE", "filePath": "C:/code/main.py"}))

# Get the response
response = json.loads(ws.recv())
print(response)

# Close connection
ws.close()
```

### Helper Functions

The `demo_with_voice.py` script includes these helper functions:

#### `send_command(ws, command)`

Sends a command and prints the response.

```python
def send_command(ws, command):
    ws.send(json.dumps(command))
    response = json.loads(ws.recv())
    print(f"Response: {response}")
    return response
```

#### `speak(text)`

Speaks the given text using text-to-speech.

```python
def speak(text):
    print(f"🔊 Speaking: {text}")
    engine = get_engine()
    engine.say(text)
    engine.runAndWait()
    engine.stop()
    time.sleep(0.3)
```

#### `open_file(ws, file_path, narration=None)`

Opens a file with optional voice narration.

```python
open_file(
    ws, 
    "d:/projects/app.js",
    "This is the main application file."
)
```

#### `highlight(ws, start_line, end_line, narration=None)`

Highlights lines with optional voice narration.

```python
highlight(
    ws, 
    10, 25,
    "This function handles user authentication."
)
```

#### `clear(ws, narration=None)`

Clears highlights with optional voice narration.

```python
clear(ws, "Let's move to the next section.")
```

---

## 🎬 Creating Custom Demos

### Example: Walkthrough Demo

```python
import websocket
import json
import time
import pyttsx3

# ... (include helper functions from demo_with_voice.py)

def my_custom_demo():
    ws = websocket.create_connection("ws://localhost:54321")
    
    try:
        speak("Welcome to our API documentation walkthrough.")
        
        # Show the main API file
        open_file(
            ws,
            "d:/project/api/routes.js",
            "This file defines all our API endpoints."
        )
        
        # Highlight the authentication middleware
        highlight(
            ws, 5, 12,
            "Here we define the authentication middleware that protects our routes."
        )
        time.sleep(3)
        
        # Show the database connection
        highlight(
            ws, 30, 45,
            "This section handles the database connection and error handling."
        )
        time.sleep(3)
        
        # Clear and move to next file
        clear(ws)
        
        open_file(
            ws,
            "d:/project/api/controllers.js",
            "Now let's look at the controller functions."
        )
        
        highlight(
            ws, 15, 40,
            "This is the user registration controller. It validates input and creates new user accounts."
        )
        time.sleep(3)
        
        clear(ws, "That completes our tour of the API structure.")
        
    finally:
        ws.close()

if __name__ == "__main__":
    my_custom_demo()
```

### Tips for Great Demos

1. **Timing**: Add `time.sleep()` between highlights to give viewers time to read
2. **Narration**: Keep voice explanations concise (2-3 sentences max)
3. **Context**: Always explain what you're showing before highlighting
4. **Flow**: Clear previous highlights before moving to new sections
5. **Speed**: Adjust `engine.setProperty('rate', 150)` for comfortable listening

---

## 🔧 Troubleshooting

### Extension Won't Start

**Problem:** Extension Development Host doesn't open when pressing F5

**Solutions:**
1. Verify `.vscode/launch.json` exists
2. Check that `extension.js` has no syntax errors
3. Try reloading VS Code window (Ctrl+Shift+P → "Developer: Reload Window")

---

### WebSocket Connection Failed

**Problem:** Python script shows connection error

```
ConnectionRefusedError: [WinError 10061] No connection could be made
```

**Solutions:**
1. Ensure the Extension Development Host is running (press F5 first)
2. Check the Debug Console for "WebSocket server started on port 54321"
3. Verify port 54321 is not blocked by firewall
4. Try restarting the extension

---

### Voice Not Working

**Problem:** AI voice only speaks first message or doesn't speak at all

**Solutions:**

1. **Check Audio**: Ensure system volume is not muted
2. **Reinstall pyttsx3**:
   ```powershell
   pip uninstall pyttsx3
   pip install pyttsx3
   ```
3. **Test TTS separately**:
   ```python
   import pyttsx3
   engine = pyttsx3.init()
   engine.say("Testing voice")
   engine.runAndWait()
   ```
4. **Try different voice**:
   ```python
   voices = engine.getProperty('voices')
   engine.setProperty('voice', voices[0].id)  # Try index 0, 1, 2...
   ```

---

### File Not Opening

**Problem:** `OPEN_FILE` command fails

**Solutions:**
1. Use **absolute paths**: `"d:/projects/file.js"` not `"file.js"`
2. Use forward slashes (`/`) or escaped backslashes (`\\`)
3. Verify file exists: `os.path.exists(file_path)`
4. Check file permissions

---

### Highlight Not Visible

**Problem:** Yellow highlight doesn't appear

**Solutions:**
1. Ensure a file is open in the editor
2. Check line numbers are valid (1-based, within file length)
3. Try clearing first: `send_command(ws, {"type": "CLEAR"})`
4. Verify the active editor is visible (not minimized)

---

### Port Already in Use

**Problem:** WebSocket server fails to start

```
Error: listen EADDRINUSE: address already in use :::54321
```

**Solutions:**
1. Close any other instances of the Extension Development Host
2. Find and kill the process using port 54321:
   ```powershell
   netstat -ano | findstr :54321
   taskkill /PID <PID> /F
   ```
3. Change the port in `extension.js` line 48 and your Python scripts

---

## 🔬 Advanced Usage

### Custom Highlight Colors

Modify `extension.js` line 19 to change the highlight style:

```javascript
highlightDecorationType = vscode.window.createTextEditorDecorationType({
    backgroundColor: 'rgba(0, 255, 0, 0.3)',  // Green instead of yellow
    border: '2px solid blue',                  // Add border
    isWholeLine: true
});
```

### Multiple Simultaneous Highlights

Currently, only one highlight is active at a time. To support multiple highlights, modify the extension to store multiple decoration types.

### Voice Customization

Adjust voice properties in `demo_with_voice.py`:

```python
def get_engine():
    engine = pyttsx3.init()
    
    # Speed (words per minute)
    engine.setProperty('rate', 150)     # Default: 200
    
    # Volume (0.0 to 1.0)
    engine.setProperty('volume', 0.9)
    
    # Voice selection
    voices = engine.getProperty('voices')
    engine.setProperty('voice', voices[1].id)  # Try different voices
    
    return engine
```

List available voices:

```python
import pyttsx3
engine = pyttsx3.init()
voices = engine.getProperty('voices')
for i, voice in enumerate(voices):
    print(f"{i}: {voice.name} - {voice.languages}")
```

### Alternative TTS (Windows only)

For better quality on Windows, use `win32com`:

```python
import win32com.client

def speak(text):
    speaker = win32com.client.Dispatch("SAPI.SpVoice")
    speaker.Speak(text)
```

Install: `pip install pywin32`

### Remote Control Over Network

To control VS Code on a different machine:

1. **Extension** (`extension.js` line 48):
   ```javascript
   wss = new WebSocketServer({ 
       host: '0.0.0.0',  // Listen on all interfaces
       port: 54321 
   });
   ```

2. **Python client**:
   ```python
   ws = websocket.create_connection("ws://192.168.1.100:54321")
   ```

⚠️ **Security Warning**: This exposes VS Code control to the network. Use only on trusted networks.

---

## 📁 Project Structure

```
AI-demo-director/
├── .vscode/
│   └── launch.json          # VS Code debug configuration
├── extension.js             # Main extension code
├── package.json             # Extension manifest & dependencies
├── demo_with_voice.py       # Demo script with voice narration
├── test_client.py           # Basic test client (no voice)
└── README.md                # This file
```

---

## 🎓 Use Cases

- **Code Walkthroughs**: Automated tours of codebases
- **Technical Presentations**: Live demos without manual navigation
- **Educational Videos**: Record screen while script navigates
- **Documentation**: Interactive code examples
- **Onboarding**: Automated tours for new team members
- **Code Reviews**: Highlight specific sections during review sessions

---

## 🛠️ Development

### Debugging the Extension

1. Open the Extension Development Host (F5)
2. View logs: **Help → Toggle Developer Tools → Console**
3. Check Debug Console in main VS Code window

### Testing Commands Manually

Use the basic test client without voice:

```powershell
python test_client.py
```

Edit the commands in `test_client.py` to test specific scenarios.

---

## 📝 Command Response Format

All commands return a JSON response:

**Success:**
```json
{
  "success": true,
  "message": "Descriptive success message"
}
```

**Error:**
```json
{
  "success": false,
  "error": "Error description"
}
```

---

## 🤝 Contributing

To extend this extension:

1. Add new command handlers in `handleCommand()` function
2. Implement the handler function (e.g., `handleNewCommand()`)
3. Update this README with the new command documentation
4. Test thoroughly in Extension Development Host

---

## 📄 License

This project is provided as-is for demonstration and educational purposes.

---

## 🔗 Resources

- [VS Code Extension API](https://code.visualstudio.com/api)
- [WebSocket Protocol](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket)
- [pyttsx3 Documentation](https://pyttsx3.readthedocs.io/)
- [websocket-client Documentation](https://websocket-client.readthedocs.io/)

---

## 📧 Support

For issues or questions:

1. Check the [Troubleshooting](#troubleshooting) section
2. Review the [Command Reference](#command-reference)
3. Examine the Debug Console output
4. Test with the basic `test_client.py` (no voice) to isolate issues

---

**Happy Demoing! 🎉**
