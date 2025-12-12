"""
AI Demo Director - Demo Script with Voice Narration
Sends WebSocket commands to VS Code while an AI voice explains the code
"""
import json
import time

# pip install websocket-client pyttsx3
import websocket
import pyttsx3

def get_engine():
    """Create a fresh TTS engine instance"""
    engine = pyttsx3.init()
    engine.setProperty('rate', 150)  # Speed of speech (words per minute)
    engine.setProperty('volume', 1.0)  # Volume (0.0 to 1.0)
    return engine

def send_command(ws, command):
    """Send a command and print the response"""
    ws.send(json.dumps(command))
    response = json.loads(ws.recv())
    print(f"Response: {response}")
    return response

def speak(text):
    """Speak the given text using text-to-speech"""
    print(f"🔊 Speaking: {text}")
    # Create fresh engine each time to avoid pyttsx3 freezing issue
    engine = get_engine()
    engine.say(text)
    engine.runAndWait()
    engine.stop()
    time.sleep(0.3)  # Small pause between utterances

def open_file(ws, file_path, narration=None):
    """Open a file and optionally narrate"""
    send_command(ws, {"type": "OPEN_FILE", "filePath": file_path})
    if narration:
        speak(narration)
    time.sleep(0.5)

def highlight(ws, start_line, end_line, narration=None):
    """Highlight lines and optionally narrate"""
    send_command(ws, {"type": "HIGHLIGHT", "startLine": start_line, "endLine": end_line})
    if narration:
        speak(narration)
    time.sleep(0.5)

def clear(ws, narration=None):
    """Clear highlights and optionally narrate"""
    send_command(ws, {"type": "CLEAR"})
    if narration:
        speak(narration)

# ============================================================
# DEMO SCRIPT - Customize this section for your demo!
# ============================================================

def run_demo():
    """Main demo script with voice narration"""
    
    # Connect to VS Code extension
    ws = websocket.create_connection("ws://localhost:54321")
    print("✅ Connected to AI Demo Director")
    
    try:
        speak("Welcome to the AI Demo Director code walkthrough.")
        time.sleep(0.5)
        
        # Open the extension file
        open_file(
            ws, 
            "d:/AI-demo-director/extension.js",
            "Let's explore the VS Code extension code."
        )
        
        # Highlight the activation function
        highlight(
            ws, 
            14, 24,
            "Here is the activate function. This is called when the extension starts. It creates the yellow highlight decoration and starts the WebSocket server."
        )
        
        # Highlight WebSocket server creation
        highlight(
            ws, 
            47, 55,
            "The WebSocket server is created here, listening on port 54321. This allows external scripts to send commands to VS Code."
        )
        
        # Highlight command handling
        highlight(
            ws, 
            100, 120,
            "This is the command handler. It processes three types of commands: Open File, Highlight, and Clear."
        )
        
        # Highlight the highlight function
        highlight(
            ws, 
            148, 175,
            "The highlight function creates a yellow background decoration on the specified line range and scrolls the editor to reveal it."
        )
        
        # Clear and wrap up
        clear(ws)
        speak("That concludes our code walkthrough. Thank you for watching!")
        
    finally:
        ws.close()
        print("👋 Disconnected")

if __name__ == "__main__":
    run_demo()
