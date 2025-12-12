"""
Test script for AI Demo Director VS Code extension
Sends WebSocket commands to control VS Code
"""
import json
import time

# You'll need: pip install websocket-client
import websocket

def send_command(ws, command):
    """Send a command and print the response"""
    ws.send(json.dumps(command))
    response = json.loads(ws.recv())
    print(f"Response: {response}")
    return response

# Connect to the extension's WebSocket server
ws = websocket.create_connection("ws://localhost:54321")
print("Connected to AI Demo Director")

try:
    # Example 1: Open a file (use an actual file path from your system)
    send_command(ws, {
        "type": "OPEN_FILE",
        "filePath": "d:/AI-demo-director/extension.js"
    })
    time.sleep(1)
    
    # Example 2: Highlight lines 10-20
    send_command(ws, {
        "type": "HIGHLIGHT",
        "startLine": 10,
        "endLine": 20
    })
    time.sleep(2)
    
    # Example 3: Highlight a different section
    send_command(ws, {
        "type": "HIGHLIGHT",
        "startLine": 50,
        "endLine": 60
    })
    time.sleep(2)
    
    # Example 4: Clear all highlights
    send_command(ws, {
        "type": "CLEAR"
    })
    
finally:
    ws.close()
    print("Disconnected")
