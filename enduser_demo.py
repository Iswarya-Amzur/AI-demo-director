"""
AI Demo Director - End User Mode
Demonstrates running applications from an end-user perspective.

Features:
- Launch web applications in browser
- Navigate through UI with mouse/keyboard automation
- Explain features with AI voice narration
- Voice Q&A about application features
- Take screenshots to highlight UI elements

Requirements:
    pip install websocket-client pyttsx3 SpeechRecognition pyaudio openai pyautogui pillow
"""
import json
import time
import os
import subprocess
import threading
import queue
import webbrowser

# Core dependencies
import pyttsx3
import speech_recognition as sr

# Screen automation
try:
    import pyautogui
    pyautogui.FAILSAFE = True  # Move mouse to corner to abort
    pyautogui.PAUSE = 0.5  # Pause between actions
    AUTOMATION_AVAILABLE = True
except ImportError:
    AUTOMATION_AVAILABLE = False
    print("⚠️ pyautogui not installed. Run: pip install pyautogui")

# Screenshot/Image handling
try:
    from PIL import Image, ImageDraw
    PIL_AVAILABLE = True
except ImportError:
    PIL_AVAILABLE = False
    print("⚠️ Pillow not installed. Run: pip install pillow")

# OpenAI for intelligent responses
try:
    from openai import OpenAI
    OPENAI_AVAILABLE = True
except ImportError:
    OPENAI_AVAILABLE = False
    print("⚠️ OpenAI not installed. Run: pip install openai")


class EndUserDemo:
    """Demonstrates applications from an end-user perspective"""
    
    def __init__(self, openai_api_key=None):
        # Speech recognition
        self.recognizer = sr.Recognizer()
        self.microphone = sr.Microphone()
        
        # TTS
        self.tts_lock = threading.Lock()
        
        # Interruption handling
        self.interrupt_queue = queue.Queue()
        self.is_listening = False
        self.stop_listening = False
        self.listener_thread = None
        
        # Demo state
        self.current_app = None
        self.current_screen = None
        self.current_feature = None
        self.demo_steps = []
        self.current_step_index = 0
        
        # Conversation history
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
        
        # Screen info
        if AUTOMATION_AVAILABLE:
            screen_size = pyautogui.size()
            print(f"📺 Screen size: {screen_size.width}x{screen_size.height}")
    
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
            if interruptible and not self.is_listening:
                self.start_interrupt_listener()
            
            engine = self.get_tts_engine()
            engine.say(text)
            engine.runAndWait()
            engine.stop()
        
        time.sleep(0.2)
        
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
        if self.listener_thread and self.listener_thread.is_alive():
            self.listener_thread.join(timeout=3)
        self.listener_thread = None
    
    def _listen_for_interrupts(self):
        """Background thread that listens for voice interrupts"""
        while not self.stop_listening:
            try:
                with self.microphone as source:
                    audio = self.recognizer.listen(source, timeout=2, phrase_time_limit=8)
                    try:
                        text = self.recognizer.recognize_google(audio)
                        if text and len(text) > 2:
                            print(f"\n🎤 User interrupted: {text}")
                            self.interrupt_queue.put(text)
                    except (sr.UnknownValueError, sr.RequestError):
                        pass
            except sr.WaitTimeoutError:
                pass
            except Exception:
                pass
    
    def check_for_interrupt(self):
        """Check if user interrupted and handle the question"""
        self.stop_interrupt_listener()
        time.sleep(0.2)
        
        try:
            while not self.interrupt_queue.empty():
                question = self.interrupt_queue.get_nowait()
                self.handle_user_question(question)
        except queue.Empty:
            pass
        
        self.start_interrupt_listener()
    
    def listen_for_question(self, prompt="I'm listening...", timeout=8):
        """Actively listen for a user question"""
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
            if was_listening:
                self.start_interrupt_listener()
    
    def handle_user_question(self, question):
        """Handle a user's voice question with context-aware response"""
        context = self._build_context()
        response = self.get_ai_response(question, context)
        
        self.speak(response, interruptible=False)
        self.speak("Any other questions?", interruptible=False)
        
        follow_up = self.listen_for_question(timeout=5)
        
        if follow_up:
            follow_lower = follow_up.lower()
            if any(word in follow_lower for word in ["no", "continue", "next", "go on", "proceed"]):
                self.speak("Great, let's continue.", interruptible=False)
            else:
                self.handle_user_question(follow_up)
        else:
            self.speak("Alright, continuing the demo.", interruptible=False)
    
    def _build_context(self):
        """Build context string about current demo state"""
        context = f"Application: {self.current_app or 'Unknown'}\n"
        if self.current_screen:
            context += f"Current screen/page: {self.current_screen}\n"
        if self.current_feature:
            context += f"Feature being demonstrated: {self.current_feature}\n"
        return context
    
    def get_ai_response(self, question, context=""):
        """Get AI response using OpenAI with context"""
        if not self.openai_client:
            return self._get_basic_response(question)
        
        try:
            system_message = """You are a helpful AI assistant demonstrating an application to end users.
You explain features in simple, non-technical terms.
Keep responses concise (2-3 sentences) since they will be spoken aloud.
Focus on what the user can DO with each feature, not how it works technically."""

            if context:
                system_message += f"\n\nCurrent context:\n{context}"
            
            messages = [{"role": "system", "content": system_message}]
            
            for entry in self.conversation_history[-3:]:
                messages.append({"role": "user", "content": entry["q"]})
                messages.append({"role": "assistant", "content": entry["a"]})
            
            messages.append({"role": "user", "content": question})
            
            response = self.openai_client.chat.completions.create(
                model="gpt-3.5-turbo",
                messages=messages,
                max_tokens=150,
                temperature=0.7
            )
            
            answer = response.choices[0].message.content
            self.conversation_history.append({"q": question, "a": answer})
            return answer
            
        except Exception as e:
            print(f"OpenAI error: {e}")
            return self._get_basic_response(question)
    
    def _get_basic_response(self, question):
        """Basic response when OpenAI is unavailable"""
        q = question.lower()
        
        if "what" in q and ("this" in q or "that" in q):
            return f"This is the {self.current_feature or 'current feature'} of {self.current_app or 'the application'}."
        if "how" in q:
            return "I'll show you how to use this feature step by step."
        if "why" in q:
            return "This feature helps you work more efficiently and save time."
        return "That's a great question. Let me continue showing you the features."
    
    # =========================================================================
    # Application Control Methods
    # =========================================================================
    
    def open_browser(self, url, narration=None):
        """Open a URL in the default browser"""
        self.current_app = url
        self.current_screen = "Home page"
        
        print(f"🌐 Opening: {url}")
        webbrowser.open(url)
        time.sleep(3)  # Wait for browser to open
        
        if narration:
            self.current_feature = narration
            self.speak(narration)
    
    def open_application(self, app_path, app_name=None, narration=None):
        """Open a desktop application"""
        self.current_app = app_name or app_path
        self.current_screen = "Main window"
        
        print(f"🚀 Opening: {app_path}")
        
        try:
            if os.name == 'nt':  # Windows
                os.startfile(app_path)
            else:  # macOS/Linux
                subprocess.Popen([app_path])
            time.sleep(3)
            
            if narration:
                self.current_feature = narration
                self.speak(narration)
                
        except Exception as e:
            print(f"❌ Error opening application: {e}")
            self.speak(f"Sorry, I couldn't open {app_name or 'the application'}.")
    
    def click(self, x, y, narration=None):
        """Click at specific screen coordinates"""
        if not AUTOMATION_AVAILABLE:
            print("⚠️ Screen automation not available")
            return
        
        print(f"🖱️ Clicking at ({x}, {y})")
        pyautogui.click(x, y)
        time.sleep(0.5)
        
        if narration:
            self.current_feature = narration
            self.speak(narration)
    
    def click_image(self, image_path, narration=None, confidence=0.8):
        """Click on an image/button found on screen"""
        if not AUTOMATION_AVAILABLE:
            print("⚠️ Screen automation not available")
            return False
        
        try:
            location = pyautogui.locateOnScreen(image_path, confidence=confidence)
            if location:
                center = pyautogui.center(location)
                print(f"🖱️ Found and clicking: {image_path}")
                pyautogui.click(center)
                time.sleep(0.5)
                
                if narration:
                    self.current_feature = narration
                    self.speak(narration)
                return True
            else:
                print(f"⚠️ Image not found: {image_path}")
                return False
        except Exception as e:
            print(f"❌ Error finding image: {e}")
            return False
    
    def type_text(self, text, narration=None):
        """Type text using keyboard"""
        if not AUTOMATION_AVAILABLE:
            print("⚠️ Screen automation not available")
            return
        
        print(f"⌨️ Typing: {text}")
        
        if narration:
            self.speak(narration, interruptible=False)
        
        pyautogui.typewrite(text, interval=0.05)
        time.sleep(0.3)
    
    def press_key(self, key, narration=None):
        """Press a keyboard key"""
        if not AUTOMATION_AVAILABLE:
            print("⚠️ Screen automation not available")
            return
        
        print(f"⌨️ Pressing: {key}")
        pyautogui.press(key)
        time.sleep(0.3)
        
        if narration:
            self.speak(narration)
    
    def hotkey(self, *keys, narration=None):
        """Press a keyboard shortcut"""
        if not AUTOMATION_AVAILABLE:
            print("⚠️ Screen automation not available")
            return
        
        print(f"⌨️ Hotkey: {'+'.join(keys)}")
        pyautogui.hotkey(*keys)
        time.sleep(0.3)
        
        if narration:
            self.speak(narration)
    
    def scroll(self, amount, narration=None):
        """Scroll the screen"""
        if not AUTOMATION_AVAILABLE:
            print("⚠️ Screen automation not available")
            return
        
        direction = "down" if amount < 0 else "up"
        print(f"📜 Scrolling {direction}")
        pyautogui.scroll(amount)
        time.sleep(0.5)
        
        if narration:
            self.speak(narration)
    
    def move_mouse(self, x, y, duration=0.5):
        """Move mouse to position (for visual guidance)"""
        if not AUTOMATION_AVAILABLE:
            print("⚠️ Screen automation not available")
            return
        
        print(f"🖱️ Moving to ({x}, {y})")
        pyautogui.moveTo(x, y, duration=duration)
    
    def highlight_area(self, x, y, width, height, narration=None):
        """Move mouse around an area to highlight it visually"""
        if not AUTOMATION_AVAILABLE:
            print("⚠️ Screen automation not available")
            if narration:
                self.speak(narration)
            return
        
        # Draw a rectangle with mouse movement to highlight
        print(f"✨ Highlighting area at ({x}, {y})")
        
        # Move around the area to draw attention
        pyautogui.moveTo(x, y, duration=0.2)
        pyautogui.moveTo(x + width, y, duration=0.2)
        pyautogui.moveTo(x + width, y + height, duration=0.2)
        pyautogui.moveTo(x, y + height, duration=0.2)
        pyautogui.moveTo(x, y, duration=0.2)
        
        # Return to center
        pyautogui.moveTo(x + width//2, y + height//2, duration=0.2)
        
        if narration:
            self.current_feature = narration
            self.speak(narration)
    
    def take_screenshot(self, filename=None, region=None):
        """Take a screenshot"""
        if not AUTOMATION_AVAILABLE:
            print("⚠️ Screen automation not available")
            return None
        
        filename = filename or f"screenshot_{int(time.time())}.png"
        
        if region:
            screenshot = pyautogui.screenshot(region=region)
        else:
            screenshot = pyautogui.screenshot()
        
        screenshot.save(filename)
        print(f"📸 Screenshot saved: {filename}")
        return filename
    
    def wait(self, seconds, narration=None):
        """Wait for specified seconds"""
        if narration:
            self.speak(narration)
        time.sleep(seconds)
    
    def set_screen(self, screen_name, narration=None):
        """Update current screen context"""
        self.current_screen = screen_name
        if narration:
            self.speak(narration)
    
    def pause_for_questions(self, prompt="Feel free to ask any questions about what you see."):
        """Pause and invite user questions"""
        self.speak(prompt, interruptible=False)
        
        question = self.listen_for_question(timeout=6)
        
        if question:
            q_lower = question.lower()
            if any(word in q_lower for word in ["no", "continue", "next", "go on"]):
                self.speak("Great, let's continue.", interruptible=False)
            else:
                self.handle_user_question(question)
    
    # =========================================================================
    # Demo Runner
    # =========================================================================
    
    def run_demo(self, demo_steps):
        """Run a demo from a list of step dictionaries"""
        self.demo_steps = demo_steps
        self.current_step_index = 0
        
        print("\n" + "="*60)
        print("🎬 End User Demo Starting")
        print("="*60)
        print("💡 You can interrupt anytime with a voice question!")
        print("⚠️ Move mouse to screen corner to abort (failsafe)")
        print("="*60 + "\n")
        
        self.start_interrupt_listener()
        
        try:
            for i, step in enumerate(demo_steps):
                self.current_step_index = i
                self.check_for_interrupt()
                
                action = step.get("action")
                
                if action == "speak":
                    self.current_feature = step.get("text", "")
                    self.speak(step.get("text", ""))
                
                elif action == "open_browser":
                    self.open_browser(
                        step.get("url"),
                        step.get("narration")
                    )
                
                elif action == "open_app":
                    self.open_application(
                        step.get("path"),
                        step.get("name"),
                        step.get("narration")
                    )
                
                elif action == "click":
                    self.click(
                        step.get("x"),
                        step.get("y"),
                        step.get("narration")
                    )
                
                elif action == "click_image":
                    self.click_image(
                        step.get("image"),
                        step.get("narration"),
                        step.get("confidence", 0.8)
                    )
                
                elif action == "type":
                    self.type_text(
                        step.get("text"),
                        step.get("narration")
                    )
                
                elif action == "press":
                    self.press_key(
                        step.get("key"),
                        step.get("narration")
                    )
                
                elif action == "hotkey":
                    self.hotkey(
                        *step.get("keys", []),
                        narration=step.get("narration")
                    )
                
                elif action == "scroll":
                    self.scroll(
                        step.get("amount", -3),
                        step.get("narration")
                    )
                
                elif action == "highlight":
                    self.highlight_area(
                        step.get("x"),
                        step.get("y"),
                        step.get("width"),
                        step.get("height"),
                        step.get("narration")
                    )
                
                elif action == "move":
                    self.move_mouse(
                        step.get("x"),
                        step.get("y"),
                        step.get("duration", 0.5)
                    )
                
                elif action == "screenshot":
                    self.take_screenshot(
                        step.get("filename"),
                        step.get("region")
                    )
                
                elif action == "wait":
                    self.wait(
                        step.get("seconds", 1),
                        step.get("narration")
                    )
                
                elif action == "set_screen":
                    self.set_screen(
                        step.get("name"),
                        step.get("narration")
                    )
                
                elif action == "pause":
                    self.pause_for_questions(step.get("prompt", "Any questions so far?"))
                
                time.sleep(0.3)
            
            self.check_for_interrupt()
            
        except pyautogui.FailSafeException:
            print("\n⚠️ Demo aborted by user (mouse moved to corner)")
            self.speak("Demo aborted.", interruptible=False)
        finally:
            self.stop_interrupt_listener()
        
        print("\n" + "="*60)
        print("✅ Demo Complete!")
        print("="*60 + "\n")


# =============================================================================
# Example Demo Scripts
# =============================================================================

def create_web_app_demo():
    """Example: Demonstrate a web application"""
    return [
        {
            "action": "speak",
            "text": "Welcome! I'll show you how to use this web application. Feel free to ask questions anytime!"
        },
        {
            "action": "open_browser",
            "url": "https://www.google.com",
            "narration": "Let's start by opening the application in your web browser."
        },
        {
            "action": "wait",
            "seconds": 2,
            "narration": "This is the main page. You can see the search bar in the center."
        },
        {
            "action": "highlight",
            "x": 400,
            "y": 300,
            "width": 500,
            "height": 50,
            "narration": "This is the search bar where you can type your queries."
        },
        {
            "action": "click",
            "x": 650,
            "y": 325,
            "narration": "Click here to start typing your search."
        },
        {
            "action": "type",
            "text": "weather today",
            "narration": "I'll type a search query to show you how it works."
        },
        {
            "action": "press",
            "key": "enter",
            "narration": "Press Enter to see the results."
        },
        {
            "action": "wait",
            "seconds": 2
        },
        {
            "action": "set_screen",
            "name": "Search Results",
            "narration": "Here are the search results. You can see relevant information displayed."
        },
        {
            "action": "pause",
            "prompt": "Do you have any questions about searching?"
        },
        {
            "action": "scroll",
            "amount": -3,
            "narration": "You can scroll down to see more results."
        },
        {
            "action": "speak",
            "text": "That concludes our quick tour. You now know how to search for information!"
        }
    ]


def create_notepad_demo():
    """Example: Demonstrate Windows Notepad"""
    return [
        {
            "action": "speak",
            "text": "Let me show you how to use Notepad, a simple text editor on Windows."
        },
        {
            "action": "open_app",
            "path": "notepad.exe",
            "name": "Notepad",
            "narration": "Opening Notepad. This is a basic text editor for writing notes and documents."
        },
        {
            "action": "wait",
            "seconds": 2
        },
        {
            "action": "type",
            "text": "Hello! This is a demo of Notepad.\n\nYou can write anything here.",
            "narration": "You can simply start typing to write your content."
        },
        {
            "action": "pause",
            "prompt": "Any questions about typing in Notepad?"
        },
        {
            "action": "hotkey",
            "keys": ["ctrl", "s"],
            "narration": "To save your work, press Control plus S. This opens the save dialog."
        },
        {
            "action": "wait",
            "seconds": 1
        },
        {
            "action": "press",
            "key": "escape",
            "narration": "For now, I'll cancel. But normally you would choose a location and filename."
        },
        {
            "action": "speak",
            "text": "That's the basics of Notepad! It's perfect for quick notes and simple text files."
        }
    ]


def create_calculator_demo():
    """Example: Demonstrate Windows Calculator"""
    return [
        {
            "action": "speak",
            "text": "I'll show you how to use the Calculator app on Windows."
        },
        {
            "action": "open_app",
            "path": "calc.exe",
            "name": "Calculator",
            "narration": "This is the Windows Calculator. You can use it for basic math and more."
        },
        {
            "action": "wait",
            "seconds": 2
        },
        {
            "action": "speak",
            "text": "You can click the buttons or use your keyboard to enter numbers."
        },
        {
            "action": "type",
            "text": "25+17",
            "narration": "Let me type a simple calculation: 25 plus 17."
        },
        {
            "action": "press",
            "key": "enter",
            "narration": "Press Enter to see the result."
        },
        {
            "action": "wait",
            "seconds": 1
        },
        {
            "action": "speak",
            "text": "The answer is 42. You can continue calculating or press C to clear."
        },
        {
            "action": "pause",
            "prompt": "Would you like to know about any other calculator features?"
        },
        {
            "action": "speak",
            "text": "That covers the basics of the Calculator app. It's great for quick math!"
        }
    ]


def create_custom_demo_template():
    """Template for creating custom demos"""
    return [
        # Introduction
        {
            "action": "speak",
            "text": "Welcome to [Your Application Name]. I'll walk you through the main features."
        },
        
        # Open the application
        {
            "action": "open_browser",  # or "open_app" for desktop apps
            "url": "https://your-app-url.com",
            "narration": "Let's open the application."
        },
        
        # Wait for app to load
        {"action": "wait", "seconds": 3},
        
        # Explain the main screen
        {
            "action": "set_screen",
            "name": "Dashboard",
            "narration": "This is the main dashboard where you can see all your information at a glance."
        },
        
        # Highlight important area
        {
            "action": "highlight",
            "x": 100, "y": 100, "width": 200, "height": 50,
            "narration": "This button lets you create new items."
        },
        
        # Click on something
        {
            "action": "click",
            "x": 150, "y": 125,
            "narration": "Let's click here to see what happens."
        },
        
        # Pause for questions
        {
            "action": "pause",
            "prompt": "Any questions about this feature?"
        },
        
        # Type something
        {
            "action": "type",
            "text": "Example text",
            "narration": "You can type your information here."
        },
        
        # Scroll
        {
            "action": "scroll",
            "amount": -3,
            "narration": "Scroll down to see more options."
        },
        
        # Conclusion
        {
            "action": "speak",
            "text": "That completes our tour! You're now ready to use the application."
        }
    ]


def run_end_user_demo(demo_type="web"):
    """Main entry point for end user demo"""
    demo = EndUserDemo()
    
    if demo_type == "web":
        demo_steps = create_web_app_demo()
    elif demo_type == "notepad":
        demo_steps = create_notepad_demo()
    elif demo_type == "calculator":
        demo_steps = create_calculator_demo()
    else:
        demo_steps = create_custom_demo_template()
    
    demo.run_demo(demo_steps)


if __name__ == "__main__":
    import sys
    
    print("\n" + "="*50)
    print("🎯 AI Demo Director - End User Mode")
    print("="*50)
    print("Choose a demo to run:")
    print("  1. Web Application Demo (Google Search)")
    print("  2. Notepad Demo")
    print("  3. Calculator Demo")
    print("="*50)
    
    if len(sys.argv) > 1:
        choice = sys.argv[1]
    else:
        choice = input("Enter choice (1/2/3): ").strip()
    
    if choice == "1" or choice == "web":
        run_end_user_demo("web")
    elif choice == "2" or choice == "notepad":
        run_end_user_demo("notepad")
    elif choice == "3" or choice == "calculator":
        run_end_user_demo("calculator")
    else:
        print("Running web demo by default...")
        run_end_user_demo("web")
