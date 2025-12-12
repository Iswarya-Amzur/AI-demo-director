"""
AI Demo Director - Interactive Demo with Voice Q&A
Combines scripted demos with real-time voice interruptions.

The AI explains code step-by-step, and users can interrupt
anytime with voice questions. After answering, the demo continues.

Features:
- Scripted demo walkthrough with voice narration
- Real-time voice interruption detection
- Context-aware AI responses (knows what code is being shown)
- Automatic demo continuation after Q&A

Requirements:
    pip install websocket-client pyttsx3 SpeechRecognition pyaudio openai
"""
import json
import time
import os
import threading
import queue

# Core dependencies
import websocket
import pyttsx3
import speech_recognition as sr

# OpenAI for intelligent responses
try:
    from openai import OpenAI
    OPENAI_AVAILABLE = True
except ImportError:
    OPENAI_AVAILABLE = False
    print("⚠️ OpenAI not installed. Run: pip install openai")


class InteractiveDemo:
    """Interactive demo with voice Q&A support"""
    
    def __init__(self, openai_api_key=None):
        # WebSocket connection to VS Code
        self.ws = None
        
        # Speech recognition
        self.recognizer = sr.Recognizer()
        self.microphone = sr.Microphone()
        
        # TTS engine
        self.tts_lock = threading.Lock()
        
        # Interruption handling
        self.interrupt_queue = queue.Queue()
        self.is_speaking = False
        self.is_listening = False
        self.stop_listening = False
        self.listener_thread = None
        
        # Demo state
        self.current_file = None
        self.current_lines = None
        self.current_explanation = None
        self.demo_paused = False
        self.demo_steps = []
        self.current_step_index = 0
        
        # Conversation history for context
        self.conversation_history = []
        
        # OpenAI setup
        self.openai_client = None
        api_key = openai_api_key or os.getenv("OPENAI_API_KEY")
        if OPENAI_AVAILABLE and api_key:
            self.openai_client = OpenAI(api_key=api_key)
            print("✅ OpenAI connected!")
        else:
            print("⚠️ OpenAI not configured. Set OPENAI_API_KEY for AI responses.")
        
        # Calibrate microphone
        print("🎤 Calibrating microphone...")
        with self.microphone as source:
            self.recognizer.adjust_for_ambient_noise(source, duration=1)
        print("✅ Microphone ready!")
    
    def connect_to_vscode(self, port=54321):
        """Connect to VS Code extension"""
        try:
            self.ws = websocket.create_connection(f"ws://localhost:{port}")
            print("✅ Connected to VS Code!")
            return True
        except Exception as e:
            print(f"❌ Could not connect to VS Code: {e}")
            print("   Make sure to run the extension first (F5)")
            return False
    
    def disconnect(self):
        """Clean up connections"""
        self.stop_listening = True
        if self.listener_thread:
            self.listener_thread.join(timeout=2)
        if self.ws:
            self.ws.close()
    
    def send_command(self, command):
        """Send command to VS Code"""
        if not self.ws:
            return None
        try:
            self.ws.send(json.dumps(command))
            return json.loads(self.ws.recv())
        except Exception as e:
            print(f"VS Code error: {e}")
            return None
    
    def get_tts_engine(self):
        """Create fresh TTS engine"""
        engine = pyttsx3.init()
        engine.setProperty('rate', 150)
        engine.setProperty('volume', 1.0)
        return engine
    
    def speak(self, text, interruptible=True):
        """Speak text with optional interrupt capability"""
        print(f"🔊 AI: {text}")
        
        with self.tts_lock:
            self.is_speaking = True
            
            # Start listening for interrupts while speaking
            if interruptible and not self.is_listening:
                self.start_interrupt_listener()
            
            engine = self.get_tts_engine()
            engine.say(text)
            engine.runAndWait()
            engine.stop()
            
            self.is_speaking = False
        
        time.sleep(0.2)
        
        # Check for interrupts after speaking
        if interruptible:
            self.check_for_interrupt()
    
    def start_interrupt_listener(self):
        """Start background thread listening for voice interrupts"""
        if self.is_listening:
            return
        
        self.is_listening = True
        self.stop_listening = False
        self.listener_thread = threading.Thread(target=self._listen_for_interrupts, daemon=True)
        self.listener_thread.start()
    
    def stop_interrupt_listener(self):
        """Stop the interrupt listener"""
        if not self.is_listening:
            return
        self.stop_listening = True
        self.is_listening = False
        # Wait for thread to finish
        if self.listener_thread and self.listener_thread.is_alive():
            self.listener_thread.join(timeout=3)
        self.listener_thread = None
    
    def _listen_for_interrupts(self):
        """Background thread that listens for voice interrupts"""
        while not self.stop_listening:
            try:
                with self.microphone as source:
                    # Short timeout to check for stop signal frequently
                    audio = self.recognizer.listen(source, timeout=2, phrase_time_limit=8)
                    
                    # Try to recognize what was said
                    try:
                        text = self.recognizer.recognize_google(audio)
                        if text and len(text) > 2:  # Ignore very short sounds
                            print(f"\n🎤 User interrupted: {text}")
                            self.interrupt_queue.put(text)
                    except sr.UnknownValueError:
                        pass  # Could not understand - ignore
                    except sr.RequestError:
                        pass  # API error - ignore
                        
            except sr.WaitTimeoutError:
                pass  # No speech detected - continue listening
            except Exception:
                pass  # Other errors - continue
    
    def check_for_interrupt(self):
        """Check if user interrupted and handle the question"""
        # Stop background listener before handling to avoid microphone conflicts
        self.stop_interrupt_listener()
        time.sleep(0.2)  # Give time for listener to stop
        
        try:
            while not self.interrupt_queue.empty():
                question = self.interrupt_queue.get_nowait()
                self.handle_user_question(question)
        except queue.Empty:
            pass
        
        # Restart listener after handling
        self.start_interrupt_listener()
    
    def listen_for_question(self, prompt="I'm listening...", timeout=8):
        """Actively listen for a user question"""
        # Ensure background listener is stopped
        was_listening = self.is_listening
        if was_listening:
            self.stop_interrupt_listener()
            time.sleep(0.3)
        
        print(f"🎤 {prompt}")
        
        try:
            with self.microphone as source:
                try:
                    audio = self.recognizer.listen(source, timeout=timeout, phrase_time_limit=15)
                    text = self.recognizer.recognize_google(audio)
                    print(f"👤 You: {text}")
                    return text
                except sr.WaitTimeoutError:
                    print("⏰ No question detected")
                    return None
                except sr.UnknownValueError:
                    print("❓ Could not understand")
                    return None
                except Exception as e:
                    print(f"❌ Error: {e}")
                    return None
        finally:
            # Restart background listener if it was running
            if was_listening:
                self.start_interrupt_listener()
    
    def handle_user_question(self, question):
        """Handle a user's voice question with context-aware response"""
        self.demo_paused = True
        
        # Build context about what's currently being shown
        context = self._build_context()
        
        # Get AI response
        response = self.get_ai_response(question, context)
        
        # Speak the answer (non-interruptible to avoid recursion)
        self.speak(response, interruptible=False)
        
        # Ask if they have more questions
        self.speak("Do you have any other questions about this section?", interruptible=False)
        
        # Listen for follow-up
        follow_up = self.listen_for_question(timeout=5)
        
        if follow_up:
            # Check if they want to continue
            follow_lower = follow_up.lower()
            if any(word in follow_lower for word in ["no", "continue", "next", "go on", "proceed", "that's all", "i'm good"]):
                self.speak("Great, let's continue with the demo.", interruptible=False)
            else:
                # Answer the follow-up question
                self.handle_user_question(follow_up)
        else:
            self.speak("Alright, let's continue.", interruptible=False)
        
        self.demo_paused = False
    
    def _build_context(self):
        """Build context string about current demo state"""
        context = ""
        
        if self.current_file:
            context += f"Currently viewing file: {self.current_file}\n"
        
        if self.current_lines:
            context += f"Highlighted lines: {self.current_lines[0]} to {self.current_lines[1]}\n"
        
        if self.current_explanation:
            context += f"Last explanation given: {self.current_explanation}\n"
        
        # Add recent demo steps for context
        if self.demo_steps and self.current_step_index > 0:
            recent_steps = self.demo_steps[max(0, self.current_step_index-3):self.current_step_index]
            context += "Recent sections covered:\n"
            for step in recent_steps:
                if 'narration' in step:
                    context += f"- {step.get('narration', '')[:100]}...\n"
        
        return context
    
    def get_ai_response(self, question, context=""):
        """Get AI response using OpenAI with context"""
        if not self.openai_client:
            return self._get_basic_response(question)
        
        try:
            system_message = """You are a helpful AI assistant explaining code during a live demo.
A user has interrupted to ask a question about the code being shown.
Keep your response concise (2-4 sentences) since it will be spoken aloud.
Use the context provided to give relevant, specific answers.
Avoid code blocks or special formatting - speak naturally."""

            if context:
                system_message += f"\n\nCurrent demo context:\n{context}"
            
            messages = [{"role": "system", "content": system_message}]
            
            # Add conversation history
            for entry in self.conversation_history[-3:]:
                messages.append({"role": "user", "content": entry["q"]})
                messages.append({"role": "assistant", "content": entry["a"]})
            
            messages.append({"role": "user", "content": question})
            
            response = self.openai_client.chat.completions.create(
                model="gpt-3.5-turbo",
                messages=messages,
                max_tokens=200,
                temperature=0.7
            )
            
            answer = response.choices[0].message.content
            
            # Save to history
            self.conversation_history.append({"q": question, "a": answer})
            
            return answer
            
        except Exception as e:
            print(f"OpenAI error: {e}")
            return self._get_basic_response(question)
    
    def _get_basic_response(self, question):
        """Basic response when OpenAI is unavailable"""
        q = question.lower()
        
        if "what" in q and ("this" in q or "that" in q):
            if self.current_explanation:
                return f"I was just explaining: {self.current_explanation}"
            return "This is part of the code we're currently reviewing."
        
        if "why" in q:
            return "That's a great question about the reasoning behind this code. This pattern is commonly used for better code organization and maintainability."
        
        if "how" in q:
            return "This works by following a specific pattern. I'll explain more as we go through the code."
        
        return "That's an interesting question. Let me continue explaining and that should become clearer."
    
    # =========================================================================
    # Demo Step Methods
    # =========================================================================
    
    def open_file(self, file_path, narration=None):
        """Open a file with optional narration"""
        self.current_file = file_path
        self.current_lines = None
        
        result = self.send_command({
            "type": "OPEN_FILE",
            "filePath": file_path
        })
        
        time.sleep(0.5)
        
        if narration:
            self.current_explanation = narration
            self.speak(narration)
    
    def highlight(self, start_line, end_line, narration=None):
        """Highlight lines with optional narration"""
        self.current_lines = (start_line, end_line)
        
        result = self.send_command({
            "type": "HIGHLIGHT",
            "startLine": start_line,
            "endLine": end_line
        })
        
        time.sleep(0.3)
        
        if narration:
            self.current_explanation = narration
            self.speak(narration)
    
    def clear(self, narration=None):
        """Clear highlights with optional narration"""
        self.current_lines = None
        self.send_command({"type": "CLEAR"})
        
        if narration:
            self.current_explanation = narration
            self.speak(narration)
    
    def pause_for_questions(self, prompt="Feel free to ask any questions about what we just covered."):
        """Pause the demo and actively invite questions"""
        self.speak(prompt, interruptible=False)
        
        question = self.listen_for_question(timeout=6)
        
        if question:
            q_lower = question.lower()
            if any(word in q_lower for word in ["no", "continue", "next", "go on", "i'm good", "let's go"]):
                self.speak("Great, let's move on.", interruptible=False)
            else:
                self.handle_user_question(question)
    
    def run_demo(self, demo_steps):
        """Run a demo from a list of step dictionaries"""
        self.demo_steps = demo_steps
        self.current_step_index = 0
        
        print("\n" + "="*60)
        print("🎬 Interactive Demo Starting")
        print("="*60)
        print("💡 You can interrupt anytime with a voice question!")
        print("="*60 + "\n")
        
        # Start background listener
        self.start_interrupt_listener()
        
        try:
            for i, step in enumerate(demo_steps):
                self.current_step_index = i
                
                # Check for pending interrupts before each step
                self.check_for_interrupt()
                
                action = step.get("action")
                
                if action == "speak":
                    self.current_explanation = step.get("text", "")
                    self.speak(step.get("text", ""))
                
                elif action == "open_file":
                    self.open_file(
                        step.get("filePath"),
                        step.get("narration")
                    )
                
                elif action == "highlight":
                    self.highlight(
                        step.get("startLine"),
                        step.get("endLine"),
                        step.get("narration")
                    )
                
                elif action == "clear":
                    self.clear(step.get("narration"))
                
                elif action == "pause":
                    self.pause_for_questions(step.get("prompt", "Any questions so far?"))
                
                elif action == "wait":
                    time.sleep(step.get("seconds", 1))
                
                # Small pause between steps
                time.sleep(0.3)
            
            # End of demo
            self.check_for_interrupt()
            
        finally:
            self.stop_interrupt_listener()
        
        print("\n" + "="*60)
        print("✅ Demo Complete!")
        print("="*60 + "\n")


# =============================================================================
# Example Demo Script
# =============================================================================

def create_extension_demo():
    """Create demo steps for the extension.js file"""
    return [
        {
            "action": "speak",
            "text": "Welcome to the AI Demo Director walkthrough. I'll explain how this VS Code extension works. Feel free to interrupt me anytime with questions!"
        },
        {
            "action": "open_file",
            "filePath": "d:/AI-demo-director/extension.js",
            "narration": "Let's start by opening the main extension file."
        },
        {
            "action": "highlight",
            "startLine": 1,
            "endLine": 10,
            "narration": "At the top, we import the VS Code API and the WebSocket server library. We also declare some global variables to track our WebSocket server and decorations."
        },
        {
            "action": "highlight",
            "startLine": 14,
            "endLine": 24,
            "narration": "This is the activate function, which VS Code calls when our extension starts. It creates the yellow highlight decoration style and starts the WebSocket server."
        },
        {
            "action": "pause",
            "prompt": "Do you have any questions about the activation process?"
        },
        {
            "action": "highlight",
            "startLine": 47,
            "endLine": 65,
            "narration": "Here we create the WebSocket server on port 54321. When a client connects, we listen for messages and process them as commands."
        },
        {
            "action": "highlight",
            "startLine": 100,
            "endLine": 120,
            "narration": "The handleCommand function is the brain of our extension. It receives JSON commands and routes them to the appropriate handler based on the command type."
        },
        {
            "action": "pause",
            "prompt": "Any questions about how commands are processed?"
        },
        {
            "action": "highlight",
            "startLine": 122,
            "endLine": 145,
            "narration": "The handleOpenFile function takes a file path, creates a VS Code URI, opens the document, and displays it in the editor."
        },
        {
            "action": "highlight",
            "startLine": 148,
            "endLine": 180,
            "narration": "The handleHighlight function is where the magic happens. It takes start and end line numbers, creates a range, applies our yellow decoration, and scrolls the editor to show the highlighted code."
        },
        {
            "action": "highlight",
            "startLine": 185,
            "endLine": 205,
            "narration": "Finally, handleClear removes all decorations from the editor, cleaning up any highlights we've applied."
        },
        {
            "action": "clear",
            "narration": "That completes our tour of the extension code."
        },
        {
            "action": "pause",
            "prompt": "Do you have any final questions before we wrap up?"
        },
        {
            "action": "speak",
            "text": "Thank you for joining this interactive walkthrough! You can now create your own demos using this extension."
        }
    ]


def run_interactive_demo():
    """Main entry point for interactive demo"""
    demo = InteractiveDemo()
    
    if not demo.connect_to_vscode():
        print("❌ Cannot run demo without VS Code connection.")
        print("   Please start the extension first (F5 in VS Code)")
        return
    
    try:
        # Run the example demo
        demo_steps = create_extension_demo()
        demo.run_demo(demo_steps)
        
    finally:
        demo.disconnect()


if __name__ == "__main__":
    run_interactive_demo()
