import React, { useState, useEffect, useRef } from 'react';
import { 
  MessageSquare, X, Minus, Send, Sparkles, User, Mail, 
  ArrowRight, ToggleLeft, ToggleRight, 
  Loader2, BadgeHelp
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  auth
} from '../lib/firebase';
import { 
  saveChatSession, 
  createChatMessage, 
  fetchAiSettings, 
  fetchAiKnowledgeBase,
  ChatSession,
  ChatMessage
} from '../lib/db';
import { fetchAiWithRateLimitProtection } from '../lib/aiClient';
import { safeStorageGet, safeStorageSet } from '../lib/readerActivityStorage';
import { collection, query, orderBy, onSnapshot, doc } from '../lib/firestoreMock';
const db = null;

interface LiveChatWidgetProps {
  isDarkMode: boolean;
  user: any;
  isAdmin: boolean;
}

export const LiveChatWidget: React.FC<LiveChatWidgetProps> = ({ isDarkMode, user, isAdmin }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [sessionId, setSessionId] = useState<string>('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [isIntroduced, setIsIntroduced] = useState(false);
  const [session, setSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [mode, setMode] = useState<'ai' | 'agent'>('agent');
  const [activeFaqs, setActiveFaqs] = useState<any[]>([]);

  const chatEndRef = useRef<HTMLDivElement>(null);

  // A. Initialize or Retrieve Session ID from cross-browser safe storage
  useEffect(() => {
    let localSessId = safeStorageGet('tonygists_chat_sess_id');
    if (!localSessId) {
      localSessId = 'sess_' + Math.random().toString(36).substring(2, 11);
      safeStorageSet('tonygists_chat_sess_id', localSessId);
    }
    setSessionId(localSessId);

    // Load suggested FAQs as quick actions
    const loadFaqs = async () => {
      try {
        const faqs = await fetchAiKnowledgeBase();
        setActiveFaqs(faqs.slice(0, 3));
      } catch (err) {
        // Safe fallback
      }
    };
    loadFaqs();

    // Listen for external open triggers
    const handleExternalOpen = () => setIsOpen(true);
    window.addEventListener('open-tonygists-chat', handleExternalOpen);
    return () => window.removeEventListener('open-tonygists-chat', handleExternalOpen);
  }, []);

  // Update name, email, and isIntroduced when authed user changes
  useEffect(() => {
    if (user) {
      setName(user.displayName || user.email?.split('@')[0] || 'Member Client');
      setEmail(user.email || '');
      setIsIntroduced(true);
    } else {
      const savedName = safeStorageGet('tonygists_chat_user_name');
      const savedEmail = safeStorageGet('tonygists_chat_user_email');
      if (savedName && savedEmail) {
        setName(savedName);
        setEmail(savedEmail);
        setIsIntroduced(true);
      } else {
        const hasPrevIntro = savedEmail !== null;
        if (!hasPrevIntro) {
          setName('');
          setEmail('');
          setIsIntroduced(false);
        }
      }
    }
  }, [user]);

  // B. Real-time Session details and Messages synchronizations (Only when chat is actively open)
  useEffect(() => {
    if (!sessionId || !isOpen) return;

    // Real-time listen to parent session state
    const sessionDocRef = doc(db, 'chat_sessions', sessionId);
    const unsubSession = onSnapshot(sessionDocRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data() as ChatSession;
        setSession(data);
        setMode(data.mode || 'agent');
      }
    }, () => {
      // Ignore Firestore read error
    });

    // Real-time listen to messages subcollection
    const msgCollRef = collection(db, 'chat_sessions', sessionId, 'messages');
    const q = query(msgCollRef, orderBy('timestamp', 'asc'));
    const unsubMessages = onSnapshot(q, (snapshot) => {
      const list: ChatMessage[] = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as ChatMessage);
      });
      setMessages(list);
    }, () => {
      // Ignore Firestore read error
    });

    return () => {
      unsubSession();
      unsubMessages();
    };
  }, [sessionId, isOpen]);

  // Ensure initial welcome message exists if empty and introduced
  useEffect(() => {
    if (isIntroduced && sessionId && messages.length === 0 && !isAiTyping && isOpen) {
      const ensureWelcomeMessage = async () => {
        try {
          await saveChatSession(sessionId, {
            id: sessionId,
            userId: user?.uid || sessionId,
            userName: name || 'Guest Client',
            userEmail: email || '',
            status: 'active',
            mode: mode
          });

          await createChatMessage(
            sessionId,
            'ai',
            'Tonygists AI',
            `Hello ${name || 'there'}! Welcome to TonyGists Media & Tech Hub Support. How may we assist you today with our online portals, CBT packages, custom programming, or advertising slots?`
          );
        } catch (e) {
          console.warn("Auto-welcome message creation bypass:", e);
        }
      };
      ensureWelcomeMessage();
    }
  }, [isIntroduced, sessionId, messages.length, isOpen, name, email, user]);

  const chatBodyRef = useRef<HTMLDivElement>(null);

  // C. Auto-scroll chat body internally (never scroll main window)
  useEffect(() => {
    if (!isOpen) return;

    const scrollToLatest = () => {
      const el = chatBodyRef.current;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    };

    const rafId = requestAnimationFrame(scrollToLatest);
    const timerId = setTimeout(scrollToLatest, 280);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
    };
  }, [messages, isAiTyping, isOpen, isIntroduced]);

  // D. Handlers
  const handleIntroduceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;

    safeStorageSet('tonygists_chat_user_name', name);
    safeStorageSet('tonygists_chat_user_email', email);
    setIsIntroduced(true);

    // Create session doc in Firestore
    await saveChatSession(sessionId, {
      id: sessionId,
      userId: user?.uid || auth.currentUser?.uid || sessionId,
      userName: name,
      userEmail: email,
      status: 'active',
      mode: 'ai'
    });

    // Dispatch welcome message
    await createChatMessage(
      sessionId, 
      'ai', 
      'Tonygists AI', 
      `Hello ${name}! Welcome to TonyGists Media & Tech Hub Support. How may we assist you today with our portals, CBT packages, custom programming, or advertising slots?`
    );

    // Send dispatch notification to email
    try {
      await fetch('/api/chat/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          name,
          email,
          subject: `✨ New live chat session started by ${name}`,
          message: `${name} has just launched a live support session on the TonyGists Hub website. Keep this console logged or check Super Admin panel to respond.`
        })
      });
    } catch (err) {
      console.warn("Email forward bypass:");
    }
  };

  const toggleSessionMode = async () => {
    const nextMode = mode === 'ai' ? 'agent' : 'ai';
    setMode(nextMode);
    if (sessionId) {
      await saveChatSession(sessionId, { mode: nextMode });
      
      // Notify action
      await createChatMessage(
        sessionId,
        'ai',
        'Tonygists AI',
        nextMode === 'agent' 
          ? "System update: Switched connection to Support Agent Mode. Please hold on; our managers have been alerted to reply. You can also drop your message and we'll reply by email if we're briefly away."
          : "System update: Re-engaged our automated Tonygists AI. Ask any question!"
      );

      // Trigger server alert if they requested agent
      if (nextMode === 'agent') {
        try {
          await fetch('/api/chat/send-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sessionId,
              name,
              email,
              subject: `🚨 Live Chat Escalation: Support Agent Requested!`,
              message: `${name} (<${email}>) is currently online and requested a human support agent to reply. Please open your Dashboard and enter active chat.`
            })
          });
        } catch (e) {
          console.warn(e);
        }
      }
    }
  };

  const handleSendMessage = async (textToSend: string) => {
    const text = textToSend.trim();
    if (!text || !sessionId) return;

    setInputText('');

    // Ensure session doc is created
    if (!session) {
      await saveChatSession(sessionId, {
        id: sessionId,
        userId: user?.uid || auth.currentUser?.uid || sessionId,
        userName: name || 'Guest Client',
        userEmail: email || '',
        status: 'unread_agent',
        mode: mode
      });
    }

    // Write message to DB
    await createChatMessage(sessionId, 'user', name || 'Guest Client', text);

    // If Mode is AI, trigger response call
    if (mode === 'ai') {
      setIsAiTyping(true);
      try {
        const aiBehavior = await fetchAiSettings();
        const kbFaqs = await fetchAiKnowledgeBase();

        const data = await fetchAiWithRateLimitProtection({
          endpoint: '/api/chat/ai-respond',
          payload: {
            message: text,
            history: messages.slice(-8), // send last 8 messages for memory
            trainingInstructions: aiBehavior.systemInstructions,
            faqs: kbFaqs
          }
        });

        // Brief simulated delay for natural interaction
        setTimeout(async () => {
          if (data.response) {
            await createChatMessage(sessionId, 'ai', 'Tonygists AI', data.response);
          } else {
            await createChatMessage(sessionId, 'ai', 'Tonygists AI', "Thank you. Our managers are reviewing this inquiry and will reply at the earliest.");
          }
          setIsAiTyping(false);
        }, 1000);

      } catch (err: any) {
        console.error("AI Responder fetch error:", err);
        const errorMsg = err?.message || "The service is temporarily busy. Please wait a few moments and try again.";
        
        await createChatMessage(sessionId, 'ai', 'Tonygists AI', errorMsg);
        setIsAiTyping(false);
      }
    } else {
      // In support mode but dropping a message offline, send alert
      try {
        await fetch('/api/chat/send-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId,
            name,
            email,
            subject: `💬 Live Support Message Left Offline: ${name}`,
            message: `Current support message left in chat:\n"${text}"\n\nOpen TonyGists Client Dashboard or Super Admin suite to respond directly.`
          })
        });
      } catch (e) {
        console.warn(e);
      }
    }
  };

  const handleSendFaq = (faqQuestion: string) => {
    handleSendMessage(faqQuestion);
  };

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 font-sans">
      
      {/* 1. Floating Launch Circle Bubble Button */}
      <motion.button
        type="button"
        id="tonygists-support-chat-trigger"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={isOpen ? 'Close support chat' : 'Open support chat'}
        title={isOpen ? 'Close support chat' : 'Open TonyGists Live Support Chat'}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className="w-12 h-12 sm:w-14 sm:h-14 bg-rose-600 hover:bg-rose-700 text-white rounded-full flex items-center justify-center shadow-[0_10px_30px_rgba(225,29,72,0.4)] border border-rose-500/30 cursor-pointer relative"
      >
        {isOpen ? <X className="w-5 h-5 sm:w-6 sm:h-6" /> : <MessageSquare className="w-5 h-5 sm:w-6 sm:h-6" />}
        
        {/* Pulse online beacon dot */}
        <span className="absolute top-0.5 right-0.5 sm:top-1 sm:right-1 w-3 h-3 sm:w-3.5 sm:h-3.5 bg-emerald-500 rounded-full border-2 border-white dark:border-slate-950 animate-ping"></span>
        <span className="absolute top-0.5 right-0.5 sm:top-1 sm:right-1 w-3 h-3 sm:w-3.5 sm:h-3.5 bg-emerald-500 rounded-full border-2 border-white dark:border-slate-950"></span>
      </motion.button>

      {/* 2. Expanding Chat Box Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            id="tonygists-support-chat-window"
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.94 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute bottom-[3.75rem] sm:bottom-[4.5rem] right-0 w-[calc(100vw-2rem)] sm:w-[400px] max-w-[400px] max-h-[calc(100vh-10rem)] h-[min(540px,calc(100dvh-10rem))] rounded-3xl overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.25)] border flex flex-col ${
              isDarkMode 
                ? 'bg-slate-950/95 border-slate-800 backdrop-blur-xl text-slate-100' 
                : 'bg-white/95 border-slate-200/80 backdrop-blur-xl text-slate-800'
            }`}
          >
            {/* Fixed Header section */}
            <div className="shrink-0 bg-gradient-to-r from-rose-600 via-rose-700 to-amber-700 text-white px-4 py-3.5 sm:p-5 flex items-center justify-between gap-2 shadow-md">
              <div className="flex items-center space-x-3 text-left min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center font-bold font-mono tracking-widest text-white shrink-0">
                  TG
                </div>
                <div className="min-w-0">
                  <h4 className="font-display font-bold text-sm tracking-wide truncate">TonyGists Support Hub</h4>
                  <div className="flex items-center space-x-2 mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
                    <span className="text-[10px] text-rose-50/80 font-mono tracking-wider truncate">Agents & AI Active</span>
                  </div>
                </div>
              </div>
              
              {/* Minimize & Close Buttons */}
              <div className="flex items-center gap-1 shrink-0">
                <button 
                  type="button"
                  onClick={() => setIsOpen(false)} 
                  className="text-white/80 hover:text-white p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
                  title="Minimize support chat"
                  aria-label="Minimize support chat"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button 
                  type="button"
                  onClick={() => setIsOpen(false)} 
                  className="text-white/80 hover:text-white p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
                  title="Close support chat"
                  aria-label="Close support chat"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* A. If not yet introduced: Prompt Name & Email */}
            {!isIntroduced ? (
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 flex flex-col justify-center space-y-5 text-center">
                <div className="space-y-2">
                  <div className="w-12 h-12 bg-rose-500/10 border border-rose-500/20 text-rose-500 rounded-2xl flex items-center justify-center mx-auto mb-2">
                    <Sparkles className="w-6 h-6 animate-pulse" />
                  </div>
                  <h5 className="font-display font-semibold text-base">Introduce yourself to start</h5>
                  <p className="text-xs text-slate-500 leading-relaxed px-4">
                    Providing your contact details helps us update you on service pricing and direct solutions tickets.
                  </p>
                </div>

                <form onSubmit={handleIntroduceSubmit} className="space-y-4">
                  <div className="relative text-left">
                    <User className="absolute left-3.5 top-3 w-4.5 h-4.5 text-slate-500" />
                    <input 
                      type="text" 
                      placeholder="Your full name" 
                      value={name} 
                      onChange={(e) => setName(e.target.value)}
                      required
                      className={`w-full text-xs rounded-xl py-3 pl-10 pr-4 focus:outline-none border focus:border-rose-500 transition-colors ${
                        isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    />
                  </div>

                  <div className="relative text-left">
                    <Mail className="absolute left-3.5 top-3 w-4.5 h-4.5 text-slate-500" />
                    <input 
                      type="email" 
                      placeholder="Your email address" 
                      value={email} 
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className={`w-full text-xs rounded-xl py-3 pl-10 pr-4 focus:outline-none border focus:border-rose-500 transition-colors ${
                        isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    />
                  </div>

                  <button 
                    type="submit" 
                    className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs py-3.5 rounded-xl cursor-pointer shadow-lg shadow-rose-900/10 transition-transform active:scale-98 flex items-center justify-center space-x-1.5"
                  >
                    <span>Connect Live Support</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            ) : (
              // B. Active Chat Layout
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                
                {/* Fixed Control bar: Show/Toggle Mode */}
                <div className={`shrink-0 px-3.5 sm:px-4 py-2 flex items-center justify-between gap-2 border-b text-[10px] uppercase font-mono tracking-wider ${
                  isDarkMode ? 'bg-slate-900/40 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}>
                  <div className="flex items-center space-x-1 min-w-0">
                    <span className="shrink-0">Active mode:</span>
                    <span className={`font-bold ml-1 truncate ${mode === 'ai' ? 'text-rose-500' : 'text-amber-500 animate-pulse'}`}>
                      {mode === 'ai' ? 'Tonygists AI' : 'Human Support Agent'}
                    </span>
                  </div>

                  <button 
                    type="button"
                    onClick={toggleSessionMode}
                    className="shrink-0 flex items-center space-x-1 border border-slate-500/20 px-2 py-0.5 rounded-md hover:bg-slate-500/10 transition-colors cursor-pointer"
                    title="Click to toggle chat mode"
                  >
                    <span>Toggle Agent</span>
                    {mode === 'ai' ? <ToggleLeft className="w-4 h-4 text-slate-400" /> : <ToggleRight className="w-4 h-4 text-amber-500" />}
                  </button>
                </div>

                {/* Independently Scrollable Conversation Area */}
                <div
                  ref={chatBodyRef}
                  className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 sm:px-4 py-4 space-y-4 text-left"
                >
                  {messages.map((msg, idx) => {
                    const isUser = msg.sender === 'user';
                    return (
                      <div 
                        key={msg.id || idx} 
                        className={`flex flex-col max-w-[85%] min-w-0 ${isUser ? 'ml-auto items-end' : 'mr-auto items-start'}`}
                      >
                        {/* Sender Label */}
                        <span className="text-[9px] uppercase font-mono tracking-widest text-slate-500 mb-1 px-1 max-w-full truncate">
                          {isUser ? 'You' : msg.senderName}
                        </span>
                        
                        {/* Message box */}
                        <div className={`max-w-full min-w-0 p-3 sm:p-3.5 rounded-2xl text-xs leading-relaxed ${
                          isUser 
                            ? 'bg-rose-600 text-white rounded-br-none shadow-md shadow-rose-900/10' 
                            : isDarkMode 
                              ? 'bg-slate-900 border border-slate-800 text-slate-100 rounded-bl-none' 
                              : 'bg-slate-100 border border-slate-200/50 text-slate-900 rounded-bl-none'
                        }`}>
                          <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] m-0">{msg.text}</p>
                        </div>
                      </div>
                    );
                  })}
                  
                  {isAiTyping && (
                    <div className="flex flex-col max-w-[85%] min-w-0 mr-auto items-start">
                      <span className="text-[9px] uppercase font-mono tracking-widest text-rose-500 mb-1 px-1 animate-pulse">
                        Tonygists AI Thinking
                      </span>
                      <div className={`p-3.5 sm:p-4 rounded-2xl text-xs rounded-bl-none flex items-center space-x-2 ${
                        isDarkMode ? 'bg-slate-900 border border-slate-800' : 'bg-slate-100 border border-slate-200/50'
                      }`}>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500 shrink-0" />
                        <span className="text-slate-500">Synthesizing reply...</span>
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} className="h-px w-full shrink-0" />
                </div>

                {/* Suggestions Quick pills */}
                {messages.length < 3 && activeFaqs.length > 0 && (
                  <div className="shrink-0 px-3.5 sm:px-4 py-2 overflow-x-auto whitespace-nowrap scrollbar-none flex items-center space-x-2 border-t border-slate-100 dark:border-slate-900">
                    {activeFaqs.map((faq) => (
                      <button
                        type="button"
                        key={faq.id}
                        onClick={() => handleSendFaq(faq.question)}
                        className={`inline-flex items-center space-x-1 text-[10px] px-2.5 py-1.5 rounded-full border hover:border-rose-500 hover:text-rose-500 transition-colors cursor-pointer flex-shrink-0 ${
                          isDarkMode 
                            ? 'bg-slate-900/60 border-slate-800 text-slate-400' 
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        <BadgeHelp className="w-3 h-3 text-rose-500" />
                        <span>{faq.question}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Fixed Bottom Input action form */}
                <div className={`shrink-0 p-3 sm:p-4 border-t ${isDarkMode ? 'border-slate-800 bg-slate-950' : 'border-slate-200/80 bg-slate-50'}`}>
                  <form 
                    onSubmit={(e) => { e.preventDefault(); handleSendMessage(inputText); }}
                    className="flex items-center gap-2"
                  >
                    <input 
                      type="text" 
                      placeholder={mode === 'ai' ? (isAiTyping ? 'Tonygists AI is thinking...' : 'Ask Tonygists AI anything...') : 'Drop support message...'}
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      disabled={isAiTyping}
                      className={`flex-1 min-w-0 text-xs rounded-xl py-2.5 sm:py-3 px-3.5 sm:px-4 focus:outline-none border focus:border-rose-500 transition-colors ${
                        isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                      } ${isAiTyping ? 'opacity-60 cursor-not-allowed' : ''}`}
                    />
                    <button 
                      type="submit" 
                      aria-label="Send message"
                      disabled={!inputText.trim() || isAiTyping}
                      className={`shrink-0 p-2.5 sm:p-3 rounded-xl transition-all cursor-pointer ${
                        inputText.trim() && !isAiTyping
                          ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-900/10' 
                          : 'bg-slate-500/20 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {isAiTyping ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    </button>
                  </form>
                </div>

              </div>
            )}

          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
};
