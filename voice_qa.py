"""
AI Demo Director - Interactive Voice Q&A
Users can ask questions vocally and receive AI voice responses.

Features:
- Speech-to-text: Captures user's voice questions
- AI Processing: Sends questions to OpenAI for intelligent responses
- Text-to-speech: Speaks the AI's response
- VS Code Integration: Can highlight code while explaining

Requirements:
    pip install websocket-client pyttsx3 SpeechRecognition pyaudio openai
    
Note: PyAudio may require additional installation on Windows:
    pip install pipwin
    pipwin install pyaudio
"""
import json
import time
import os
import threading

# Core dependencies
import websocket
import pyttsx3
import speech_recognition as sr

# Optional: OpenAI for intelligent responses
try:
    from openai import OpenAI
    OPENAI_AVAILABLE = True
except ImportError:
    OPENAI_AVAILABLE = False
    print("⚠️ OpenAI not installed. Using basic responses. Run: pip install openai")


class VoiceAssistant:
    """Interactive voice assistant for code demos"""
    
    def __init__(self, openai_api_key=None):
        # Speech recognition setup
        self.recognizer = sr.Recognizer()
        self.microphone = sr.Microphone()
        
        # Adjust for ambient noise on startup
        print("🎤 Calibrating microphone...")
        with self.microphone as source:
            self.recognizer.adjust_for_ambient_noise(source, duration=1)
        print("✅ Microphone ready!")
        
        # OpenAI setup (optional)
        self.openai_client = None
        if OPENAI_AVAILABLE and openai_api_key:
            self.openai_client = OpenAI(api_key=openai_api_key)
            print("✅ OpenAI connected!")
        elif OPENAI_AVAILABLE and os.getenv("OPENAI_API_KEY"):
            self.openai_client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
            print("✅ OpenAI connected via environment variable!")
        else:
            print("⚠️ OpenAI not configured. Set OPENAI_API_KEY environment variable for AI responses.")
        
        # VS Code WebSocket connection (optional)
        self.ws = None
        
        # Conversation history for context
        self.conversation_history = []
        
        # Code context (for answering questions about highlighted code)
        self.current_file = None
        self.current_code_context = None
    
    def connect_to_vscode(self, port=54321):
        """Connect to VS Code extension WebSocket server"""
        try:
            self.ws = websocket.create_connection(f"ws://localhost:{port}")
            print("✅ Connected to VS Code extension!")
            return True
        except Exception as e:
            print(f"⚠️ Could not connect to VS Code: {e}")
            print("   Run VS Code extension first (F5) for code navigation features.")
            return False
    
    def disconnect_from_vscode(self):
        """Disconnect from VS Code"""
        if self.ws:
            self.ws.close()
            self.ws = None
    
    def send_vscode_command(self, command):
        """Send command to VS Code extension"""
        if not self.ws:
            return None
        try:
            self.ws.send(json.dumps(command))
            response = json.loads(self.ws.recv())
            return response
        except Exception as e:
            print(f"VS Code command error: {e}")
            return None
    
    def get_tts_engine(self):
        """Create a fresh TTS engine instance"""
        engine = pyttsx3.init()
        engine.setProperty('rate', 150)
        engine.setProperty('volume', 1.0)
        return engine
    
    def speak(self, text):
        """Speak text using text-to-speech"""
        print(f"🔊 AI: {text}")
        engine = self.get_tts_engine()
        engine.say(text)
        engine.runAndWait()
        engine.stop()
        time.sleep(0.2)
    
    def listen(self, timeout=5, phrase_time_limit=10):
        """Listen for voice input and convert to text"""
        print("🎤 Listening...")
        
        with self.microphone as source:
            try:
                audio = self.recognizer.listen(
                    source, 
                    timeout=timeout,
                    phrase_time_limit=phrase_time_limit
                )
                
                # Use Google Speech Recognition (free, no API key needed)
                text = self.recognizer.recognize_google(audio)
                print(f"👤 You said: {text}")
                return text
                
            except sr.WaitTimeoutError:
                print("⏰ No speech detected (timeout)")
                return None
            except sr.UnknownValueError:
                print("❓ Could not understand audio")
                return None
            except sr.RequestError as e:
                print(f"❌ Speech recognition error: {e}")
                return None
    
    def get_ai_response(self, question):
        """Get AI response using OpenAI"""
        if not self.openai_client:
            return self.get_basic_response(question)
        
        try:
            # Build context message
            system_message = """You are a helpful AI coding assistant. 
You are helping users understand code through voice interaction.
Keep your responses concise and suitable for text-to-speech (2-4 sentences).
Avoid using code blocks or special formatting since responses will be spoken aloud."""
            
            # Add code context if available
            if self.current_code_context:
                system_message += f"\n\nCurrent code context:\nFile: {self.current_file}\n```\n{self.current_code_context}\n```"
            
            # Add conversation history
            messages = [{"role": "system", "content": system_message}]
            
            for entry in self.conversation_history[-5:]:  # Keep last 5 exchanges
                messages.append({"role": "user", "content": entry["question"]})
                messages.append({"role": "assistant", "content": entry["answer"]})
            
            messages.append({"role": "user", "content": question})
            
            # Call OpenAI API
            response = self.openai_client.chat.completions.create(
                model="gpt-3.5-turbo",
                messages=messages,
                max_tokens=150,
                temperature=0.7
            )
            
            answer = response.choices[0].message.content
            
            # Save to history
            self.conversation_history.append({
                "question": question,
                "answer": answer
            })
            
            return answer
            
        except Exception as e:
            print(f"OpenAI error: {e}")
            return self.get_basic_response(question)
    
    def get_basic_response(self, question):
        """Basic response when OpenAI is not available"""
        question_lower = question.lower()
        
        if "hello" in question_lower or "hi" in question_lower:
            return "Hello! I'm your AI coding assistant. Ask me anything about the code."
        
        elif "what" in question_lower and "file" in question_lower:
            if self.current_file:
                return f"We're currently looking at {self.current_file}"
            return "No file is currently open. Ask me to open a file first."
        
        elif "explain" in question_lower or "what does" in question_lower:
            return "I'd be happy to explain this code. For detailed explanations, please configure your OpenAI API key."
        
        elif "highlight" in question_lower:
            return "I can highlight code sections. Tell me which lines to highlight, for example, 'highlight lines 10 to 20'."
        
        elif "open" in question_lower:
            return "To open a file, please specify the file path."
        
        elif "thank" in question_lower:
            return "You're welcome! Let me know if you have more questions."
        
        elif "bye" in question_lower or "exit" in question_lower or "quit" in question_lower:
            return "Goodbye! Happy coding!"
        
        else:
            return "I heard your question. For intelligent responses, please configure your OpenAI API key. You can set the OPENAI_API_KEY environment variable."
    
    def process_command(self, text):
        """Process voice commands for VS Code actions"""
        text_lower = text.lower()
        
        # Open file command
        if "open" in text_lower and "file" in text_lower:
            # Extract file path if mentioned
            self.speak("Which file would you like me to open?")
            file_path = self.listen()
            if file_path:
                result = self.send_vscode_command({
                    "type": "OPEN_FILE",
                    "filePath": file_path
                })
                if result and result.get("success"):
                    self.current_file = file_path
                    self.speak(f"Opened {file_path}")
                else:
                    self.speak("Sorry, I couldn't open that file. Please check the path.")
            return True
        
        # Highlight command
        elif "highlight" in text_lower:
            # Try to extract line numbers
            import re
            numbers = re.findall(r'\d+', text)
            if len(numbers) >= 2:
                start_line = int(numbers[0])
                end_line = int(numbers[1])
                result = self.send_vscode_command({
                    "type": "HIGHLIGHT",
                    "startLine": start_line,
                    "endLine": end_line
                })
                if result and result.get("success"):
                    self.speak(f"Highlighted lines {start_line} to {end_line}")
                return True
            else:
                self.speak("Please specify which lines to highlight. For example, highlight lines 10 to 20.")
                return True
        
        # Clear command
        elif "clear" in text_lower and ("highlight" in text_lower or "decoration" in text_lower):
            result = self.send_vscode_command({"type": "CLEAR"})
            if result and result.get("success"):
                self.speak("Cleared all highlights")
            return True
        
        return False  # Not a VS Code command
    
    def run_interactive_session(self):
        """Run an interactive voice Q&A session"""
        print("\n" + "="*50)
        print("🎙️  AI Demo Director - Voice Q&A Mode")
        print("="*50)
        print("Speak your questions or commands!")
        print("Say 'exit' or 'quit' to end the session.")
        print("="*50 + "\n")
        
        self.speak("Hello! I'm your AI coding assistant. Ask me anything or give me a command.")
        
        while True:
            # Listen for user input
            user_input = self.listen(timeout=10, phrase_time_limit=15)
            
            if not user_input:
                continue
            
            # Check for exit commands
            if any(word in user_input.lower() for word in ["exit", "quit", "goodbye", "stop"]):
                self.speak("Goodbye! Happy coding!")
                break
            
            # Check if it's a VS Code command
            if self.ws and self.process_command(user_input):
                continue
            
            # Get AI response for questions
            response = self.get_ai_response(user_input)
            self.speak(response)
        
        # Cleanup
        self.disconnect_from_vscode()
        print("\n👋 Session ended.")


def run_demo_with_qa():
    """Run a demo that allows voice Q&A during the presentation"""
    
    assistant = VoiceAssistant()
    
    # Try to connect to VS Code
    assistant.connect_to_vscode()
    
    # Start interactive session
    assistant.run_interactive_session()


def test_speech_recognition():
    """Test speech recognition without AI"""
    print("🎤 Testing speech recognition...")
    print("Say something (you have 5 seconds):\n")
    
    recognizer = sr.Recognizer()
    microphone = sr.Microphone()
    
    with microphone as source:
        recognizer.adjust_for_ambient_noise(source, duration=1)
        print("Listening...")
        try:
            audio = recognizer.listen(source, timeout=5, phrase_time_limit=10)
            text = recognizer.recognize_google(audio)
            print(f"\n✅ You said: {text}")
        except sr.WaitTimeoutError:
            print("❌ Timeout - no speech detected")
        except sr.UnknownValueError:
            print("❌ Could not understand audio")
        except Exception as e:
            print(f"❌ Error: {e}")


if __name__ == "__main__":
    import sys
    
    if len(sys.argv) > 1 and sys.argv[1] == "--test":
        test_speech_recognition()
    else:
        run_demo_with_qa()
