import React, { useState, useEffect, useRef } from 'react';
import { 
  MessageSquare, Sparkles, Send, Trash2, Plus, 
  Settings, HelpCircle, Save, Loader2, AlertCircle, 
  CheckCircle, User, Star, ArrowRight, RefreshCw, BadgeHelp
} from 'lucide-react';
const db = null;
import { 
  collection, query, orderBy, onSnapshot, doc, getDocs, setDoc, deleteDoc, updateDoc
} from '../lib/firestoreMock';
import {
  fetchAiSettings,
  saveAiSettings,
  fetchAiKnowledgeBase,
  saveAiKnowledgeBase,
  deleteAiKnowledgeBase,
  createChatMessage,
  saveChatSession,
  ChatSession,
  ChatMessage,
  AiBehaviorSettings,
  AiTrainingFaq,
  safeFormatTime
} from '../lib/db';

export const LiveChatAdminSection: React.FC<{ isDarkMode: boolean }> = ({ isDarkMode }) => {
  // Real-time collections states
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [selectedSessId, setSelectedSessId] = useState<string>('');
  const [currentMessages, setCurrentMessages] = useState<ChatMessage[]>([]);
  const [replyText, setReplyText] = useState('');

  // AI guidelines editor states
  const [aiSettings, setAiSettings] = useState<AiBehaviorSettings>({
    systemInstructions: '',
    isAiActive: true
  });
  const [isAiSaving, setIsAiSaving] = useState(false);
  const [aiSuccessMsg, setAiSuccessMsg] = useState('');

  // QA training states
  const [faqs, setFaqs] = useState<AiTrainingFaq[]>([]);
  const [newQuestion, setNewQuestion] = useState('');
  const [newAnswer, setNewAnswer] = useState('');
  const [isFaqSaving, setIsFaqSaving] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // A. Listen to all chat sessions in real-time
  useEffect(() => {
    const q = query(collection(db, 'chat_sessions'), orderBy('updatedAt', 'desc'));
    const unsubSessions = onSnapshot(q, (snapshot) => {
      const list: ChatSession[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as ChatSession);
      });
      setSessions(list);
      // Auto-select first session if none selected
      if (list.length > 0 && !selectedSessId) {
        setSelectedSessId(list[0].id);
      }
    });

    return () => unsubSessions();
  }, [selectedSessId]);

  // B. Listen to selected session's messages in real-time
  useEffect(() => {
    if (!selectedSessId) return;

    const msgColl = collection(db, 'chat_sessions', selectedSessId, 'messages');
    const q = query(msgColl, orderBy('timestamp', 'asc'));
    const unsubMessages = onSnapshot(q, (snapshot) => {
      const list: ChatMessage[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as ChatMessage);
      });
      setCurrentMessages(list);
    });

    return () => unsubMessages();
  }, [selectedSessId]);

  // C. Load AI instructions and FAQs
  const loadAiAcademyData = async () => {
    try {
      const settings = await fetchAiSettings();
      setAiSettings(settings);

      const items = await fetchAiKnowledgeBase();
      setFaqs(items);
    } catch (err) {
      console.warn("AI training data read warning:", err);
    }
  };

  useEffect(() => {
    loadAiAcademyData();
  }, []);

  const messagesContainerRef = useRef<HTMLDivElement>(null);

  // D. Scroll active chat console internally without scrolling window
  useEffect(() => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  }, [currentMessages]);

  // E. Direct Handlers
  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !selectedSessId) return;

    const sendingMsg = replyText.trim();
    setReplyText('');

    // Save message from 'agent' in the visitor session feed
    await createChatMessage(selectedSessId, 'agent', 'TonyGists Support', sendingMsg);
    
    // Auto-update session mode as 'agent' so customer gets manual human takeover notification
    await updateDoc(doc(db, 'chat_sessions', selectedSessId), {
      mode: 'agent',
      status: 'active'
    });
  };

  const handleSaveAiSettings = async () => {
    setIsAiSaving(true);
    setAiSuccessMsg('');
    try {
      await saveAiSettings(aiSettings);
      setAiSuccessMsg('AI Core instructions synchronized successfully!');
      setTimeout(() => setAiSuccessMsg(''), 4000);
    } catch (err) {
      alert("Error saving AI parameters");
    } finally {
      setIsAiSaving(false);
    }
  };

  const handleCreateFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestion.trim() || !newAnswer.trim()) return;

    setIsFaqSaving(true);
    try {
      await saveAiKnowledgeBase({
        question: newQuestion.trim(),
        answer: newAnswer.trim()
      });
      setNewQuestion('');
      setNewAnswer('');
      // Reload FAQ grid
      const items = await fetchAiKnowledgeBase();
      setFaqs(items);
    } catch (err) {
      alert("Error adding fact");
    } finally {
      setIsFaqSaving(false);
    }
  };

  const handleDeleteFaq = async (id: string) => {
    if (!confirm("Are you sure you want to delete this AI knowledge vector?")) return;
    try {
      await deleteAiKnowledgeBase(id);
      setFaqs(prev => prev.filter(f => f.id !== id));
    } catch (err) {
      alert("Delete transaction refused.");
    }
  };

  const handleToggleActiveSessionMode = async (sess: ChatSession) => {
    const nextMode = sess.mode === 'ai' ? 'agent' : 'ai';
    await updateDoc(doc(db, 'chat_sessions', sess.id), {
      mode: nextMode
    });
    // Write system context log
    await createChatMessage(
      sess.id, 
      'ai', 
      'System', 
      `Support moderator toggled session state manually to ${nextMode.toUpperCase()} mode.`
    );
  };

  const activeSessionDetails = sessions.find(s => s.id === selectedSessId);

  return (
    <div className="space-y-10 text-left font-sans text-xs">
      
      {/* Upper Headers Banner */}
      <div className="border-b border-slate-800 pb-4">
        <h3 className="text-white text-base font-display font-medium flex items-center space-x-2">
          <MessageSquare className="w-5 h-5 text-rose-500" />
          <span>Live Chat Console & AI Academy</span>
        </h3>
        <p className="text-slate-400 mt-1">
          Monitor active browser chat widgets, reply to customers instantly, and teach the AI Assistant how to service specific inquires.
        </p>
      </div>

      {/* Grid: 1. LIVE CHATS MONITOR AREA */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        
        {/* Left Column: Sessions List */}
        <div className="bg-slate-950 border border-slate-850 rounded-2xl p-4 space-y-4">
          <h4 className="font-display font-bold text-xs uppercase tracking-wider text-slate-400 border-b border-slate-850 pb-2 flex items-center justify-between">
            <span>Conversations ({sessions.length})</span>
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping"></span>
          </h4>

          {sessions.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              No support sessions active yet.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[400px] overflow-y-auto">
              {sessions.map((sess) => {
                const isSelected = sess.id === selectedSessId;
                const isUnread = sess.status === 'unread_agent';
                return (
                  <button
                    key={sess.id}
                    onClick={() => setSelectedSessId(sess.id)}
                    className={`w-full p-3.5 rounded-xl text-left border transition-all flex items-start justify-between cursor-pointer ${
                      isSelected 
                        ? 'bg-rose-950/20 border-rose-500/40 text-rose-50' 
                        : isDarkMode 
                          ? 'bg-slate-900 border-slate-800 hover:bg-slate-850 text-slate-300' 
                          : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="space-y-1 max-w-[70%]">
                      <p className="font-bold text-xs truncate flex items-center space-x-1.5">
                        <User className="w-3.5 h-3.5 text-slate-500" />
                        <span>{sess.userName}</span>
                      </p>
                      <p className="text-[10px] text-slate-400 truncate font-mono">{sess.userEmail}</p>
                      <p className="text-[9px] uppercase font-mono tracking-widest text-slate-500">
                        Mode: <span className="font-bold text-rose-400">{sess.mode}</span>
                      </p>
                    </div>

                    <div className="text-right flex flex-col justify-between items-end space-y-2">
                      <span className="text-[9px] font-mono text-slate-500">
                        {safeFormatTime(sess.updatedAt, 'Active')}
                      </span>
                      {isUnread && (
                        <span className="bg-rose-600 animate-pulse text-white text-[8px] font-bold px-1.5 py-0.5 rounded font-mono uppercase">
                          UNREAD
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Console View */}
        <div className="lg:col-span-2 bg-slate-950 border border-slate-850 rounded-2xl overflow-hidden flex flex-col h-[470px]">
          {activeSessionDetails ? (
            <div className="flex-1 flex flex-col justify-between overflow-hidden">
              {/* Box Header */}
              <div className="p-4 bg-slate-900 border-b border-slate-850 flex items-center justify-between">
                <div>
                  <h4 className="font-semibold text-sm text-white">{activeSessionDetails.userName}</h4>
                  <p className="text-[10px] text-slate-400 font-mono tracking-wide">{activeSessionDetails.userEmail}</p>
                </div>

                <button
                  onClick={() => handleToggleActiveSessionMode(activeSessionDetails)}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg border border-slate-700 font-mono text-[9px] font-bold transition-all uppercase"
                >
                  Force mode: {activeSessionDetails.mode === 'ai' ? 'TAKE OVER (AGENT)' : 'PASS TO AI'}
                </button>
              </div>

              {/* Message scroll log */}
              <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 space-y-3.5">
                {currentMessages.map((msg, index) => {
                  const isUser = msg.sender === 'user';
                  const isAi = msg.sender === 'ai';
                  return (
                    <div 
                      key={index}
                      className={`flex flex-col max-w-[80%] ${isUser ? 'mr-auto items-start' : 'ml-auto items-end'}`}
                    >
                      <span className="text-[9px] uppercase font-mono tracking-widest text-slate-500 mb-0.5 px-1">
                        {isAi ? 'Tonygists AI' : isUser ? activeSessionDetails.userName : 'You (Support)'}
                      </span>
                      <div className={`p-3 rounded-xl text-xs leading-relaxed ${
                        isUser 
                          ? 'bg-slate-900 border border-slate-800 text-slate-100 rounded-tl-none' 
                          : 'bg-rose-600 text-white rounded-tr-none shadow'
                      }`}>
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Console input form */}
              <form onSubmit={handleSendReply} className="p-4 border-t border-slate-850 bg-slate-900/40 flex items-center space-x-2">
                <input 
                  type="text" 
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Send manual support answer as Staff...`}
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-xl py-2.5 px-4 text-xs focus:outline-none focus:border-rose-500 text-slate-200"
                />
                <button 
                  type="submit" 
                  disabled={!replyText.trim()}
                  className="bg-rose-600 hover:bg-rose-700 text-white p-2.5 rounded-xl cursor-pointer disabled:opacity-40 transition-colors"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>

            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-center items-center text-slate-500 p-8 space-y-2">
              <Sparkles className="w-8 h-8 text-slate-700 animate-pulse" />
              <p>Select an ongoing live support session from the list to reply.</p>
            </div>
          )}
        </div>

      </div>

      {/* Grid: 2. AI ACADEMY SCHOOL: SYSTEM PROMPTS AND KNOWLEDGE MATCHINGS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start pt-6 border-t border-slate-850">
        
        {/* Left Column: Rules & Persona Form */}
        <div className="bg-slate-950 border border-slate-850 rounded-2xl p-5 space-y-4">
          <h4 className="font-display font-bold text-xs uppercase tracking-wider text-slate-400 border-b border-slate-850 pb-2 flex items-center space-x-1.5">
            <Settings className="w-4 h-4 text-rose-500" />
            <span>AI Brain Rules & Persona</span>
          </h4>

          <div className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <label className="text-slate-500 block">General AI Instructions Guideline</label>
              <textarea 
                value={aiSettings.systemInstructions}
                onChange={(e) => setAiSettings({ ...aiSettings, systemInstructions: e.target.value })}
                rows={12}
                placeholder="Teach the chatbot how to represent your services (e.g. quote custom script pricing, set business tone, provide refund regulations...)"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs font-mono leading-relaxed text-slate-200 placeholder-slate-700 focus:outline-none focus:border-rose-500"
              />
            </div>

            <button 
              onClick={handleSaveAiSettings}
              disabled={isAiSaving}
              className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold py-3.5 rounded-xl cursor-pointer shadow-md shadow-rose-900/10 transition-transform active:scale-98 flex items-center justify-center space-x-1.5"
            >
              {isAiSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Commit AI Persona Instructions</span>
            </button>

            {aiSuccessMsg && (
              <p className="text-emerald-400 text-center font-mono font-bold text-[10px] animate-pulse flex items-center justify-center space-x-1">
                <CheckCircle className="w-3.5 h-3.5" />
                <span>{aiSuccessMsg}</span>
              </p>
            )}
          </div>
        </div>

        {/* Right Column: Q&A Facts list and Builder */}
        <div className="lg:col-span-2 bg-slate-950 border border-slate-850 rounded-2xl p-5 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-slate-850 pb-3 gap-2">
            <h4 className="font-display font-bold text-xs uppercase tracking-wider text-slate-400 flex items-center space-x-1.5">
              <BadgeHelp className="w-4.5 h-4.5 text-rose-500" />
              <span>Knowledge Base & Match Vectors ({faqs.length})</span>
            </h4>
          </div>

          {/* Form to submit fact */}
          <form onSubmit={handleCreateFaq} className="p-4 bg-slate-900 border border-slate-850 rounded-xl space-y-3">
            <p className="font-mono text-[9px] uppercase tracking-widest text-slate-500">Add new Knowledge FAQ Fact:</p>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input 
                type="text" 
                value={newQuestion}
                onChange={(e) => setNewQuestion(e.target.value)}
                placeholder="User question (e.g. How much is CBT standard script?)"
                required
                className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
              />
              <input 
                type="text" 
                value={newAnswer}
                onChange={(e) => setNewAnswer(e.target.value)}
                placeholder="AI response (e.g. TonyGists standard school test software script costs ₦45,000)"
                required
                className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
              />
            </div>

            <button 
              type="submit" 
              disabled={isFaqSaving}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg cursor-pointer flex items-center space-x-1 hover:scale-[1.02] active:scale-95 transition-all text-[11px]"
            >
              <Plus className="w-4 h-4" />
              <span>{isFaqSaving ? 'Injecting Fact...' : 'Inject QA Fact Vector'}</span>
            </button>
          </form>

          {/* Table display list */}
          <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-2">
            {faqs.length === 0 ? (
              <p className="text-slate-500 text-center py-10">
                Knowledge vectors database empty. Add facts above to train the Gemini agent!
              </p>
            ) : (
              faqs.map((faq) => (
                <div key={faq.id} className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-850 hover:border-slate-800 transition-colors flex items-start justify-between gap-4">
                  <div className="space-y-1 flex-1">
                    <p className="font-semibold text-white">Q: {faq.question}</p>
                    <p className="text-slate-400 text-[11px] leading-relaxed">A: {faq.answer}</p>
                  </div>
                  <button 
                    onClick={() => handleDeleteFaq(faq.id)}
                    className="text-slate-500 hover:text-rose-500 p-1 rounded hover:bg-rose-500/10 transition-colors"
                    title="Delete knowledge fact"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

        </div>

      </div>

    </div>
  );
};
