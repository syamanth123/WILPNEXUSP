import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Bot, X, Send, Sparkles, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import ReactMarkdown from 'react-markdown';
import { supabase } from '@/integrations/supabase/client';

interface AICopilotProps {
  role: 'student' | 'faculty' | 'admin' | 'ta';
  onNavigate?: (page: string) => void;
}

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface DoubtContext {
  id: string;
  title: string;
  subject: string;
  category: string;
  status: string;
  responseCount: number;
}

const AICopilot = ({ role, onNavigate }: AICopilotProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [doubtsContext, setDoubtsContext] = useState<DoubtContext[]>([]);

  const isFaculty = role === 'faculty' || role === 'admin' || role === 'ta';

  // Fetch doubts data for context when copilot opens
  useEffect(() => {
    if (isOpen && doubtsContext.length === 0) {
      fetchDoubtsContext();
    }
  }, [isOpen]);

  const fetchDoubtsContext = async () => {
    try {
      const { data, error } = await supabase
        .from('doubts')
        .select('id, title, subject, category, status, response_count')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;

      setDoubtsContext(data?.map(d => ({
        id: d.id,
        title: d.title,
        subject: d.subject,
        category: d.category,
        status: d.status,
        responseCount: d.response_count
      })) || []);
    } catch (error) {
      console.error('Error fetching doubts context:', error);
    }
  };

  const welcomeMessage = isFaculty
    ? "Ready to assist, Professor. I have access to all student doubts and can help you find, summarize, or draft responses."
    : "Hi! I can help you search existing doubts, find similar questions, or refine your doubt before posting.";

  const suggestedChips = isFaculty
    ? [
        { label: 'Pending Doubts Summary', prompt: 'Summarize all pending/unanswered doubts that need my attention' },
        { label: 'Draft Quick Reply', prompt: 'Help me draft a quick reply for the most recent unanswered doubt' },
        { label: 'Find Similar Questions', prompt: 'Are there any similar or duplicate questions I should address together?' },
      ]
    : [
        { label: 'Search similar doubts', prompt: 'Search for doubts similar to my topic and show me what\'s already been asked' },
        { label: 'Summarize topics', prompt: 'What topics have the most doubts? Show me a summary of common questions' },
        { label: 'Help me ask', prompt: 'I want to ask a question - help me format it properly and check if it\'s already been asked' },
      ];

  const buildSystemPrompt = () => {
    const doubtsSummary = doubtsContext.length > 0 
      ? `\n\nHere are the recent doubts in the system for context:\n${doubtsContext.map((d, i) => 
          `${i + 1}. [${d.status.toUpperCase()}] "${d.title}" - Subject: ${d.subject}, Category: ${d.category}, Responses: ${d.responseCount}`
        ).join('\n')}`
      : '';

    const stats = {
      total: doubtsContext.length,
      unanswered: doubtsContext.filter(d => d.status === 'unanswered').length,
      answered: doubtsContext.filter(d => d.status === 'answered').length,
      resolved: doubtsContext.filter(d => d.status === 'resolved').length,
    };

    const statsInfo = doubtsContext.length > 0 
      ? `\n\nCurrent Statistics: Total: ${stats.total}, Unanswered: ${stats.unanswered}, Answered: ${stats.answered}, Resolved: ${stats.resolved}`
      : '';

    if (isFaculty) {
      return `You are an AI Copilot for faculty members at BITS Pilani WILP program.

Your role is to:
- Help faculty quickly understand and respond to student doubts
- Summarize pending questions and identify priorities
- Draft response templates for common questions
- Find similar or duplicate questions that can be addressed together
- Provide insights on which topics need more attention
${statsInfo}${doubtsSummary}

When summarizing doubts, group them by subject and priority. Highlight unanswered doubts first.
When drafting replies, be clear, educational, and encouraging.
Use markdown formatting for better readability.`;
    } else {
      return `You are an AI Study Companion for WILP students at BITS Pilani.

Your role is to:
- Help students find existing answers to their questions
- Search through existing doubts to find similar questions
- Help students format their questions properly before posting
- Provide study tips and explain concepts
- Suggest related doubts they might find helpful
${statsInfo}${doubtsSummary}

When searching for similar doubts, show the most relevant matches.
When helping format questions, ensure they are clear and specific.
Use markdown formatting for better readability.`;
    }
  };

  const handleSendMessage = async (messageText: string) => {
    if (!messageText.trim()) return;

    const userMessage: Message = { role: 'user', content: messageText };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch(CHAT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({
          messages: [...messages, userMessage].map(m => ({
            role: m.role,
            content: m.content,
          })),
          systemPrompt: buildSystemPrompt(),
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to get response');
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No reader available');

      let assistantContent = '';
      const decoder = new TextDecoder();

      setMessages(prev => [...prev, { role: 'assistant', content: '' }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') continue;
            
            try {
              const parsed = JSON.parse(data);
              const content = parsed.choices?.[0]?.delta?.content || '';
              assistantContent += content;
              
              setMessages(prev => {
                const updated = [...prev];
                updated[updated.length - 1] = { role: 'assistant', content: assistantContent };
                return updated;
              });
            } catch {
              // Skip invalid JSON
            }
          }
        }
      }
    } catch (error) {
      console.error('Copilot error:', error);
      setMessages(prev => [...prev, { 
        role: 'assistant', 
        content: 'Sorry, I encountered an error. Please try again.' 
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleChipClick = (prompt: string) => {
    handleSendMessage(prompt);
  };

  return (
    <>
      {/* Floating Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full shadow-lg flex items-center justify-center transition-all duration-300 hover:scale-105",
          "bg-gradient-to-br from-primary to-primary/80 text-primary-foreground",
          isOpen && "rotate-180"
        )}
      >
        {isOpen ? <X className="w-6 h-6" /> : <Bot className="w-6 h-6" />}
      </button>

      {/* Copilot Panel */}
      {isOpen && (
        <Card className="fixed bottom-24 right-6 z-50 w-[380px] max-h-[500px] shadow-2xl border-primary/20 animate-scale-in overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-primary/10 to-primary/5 border-b border-border py-4 px-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-primary" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground text-sm">AI Copilot</h3>
                <p className="text-xs text-muted-foreground">
                  {isFaculty ? 'Faculty Assistant' : 'Study Buddy'} • {doubtsContext.length} doubts loaded
                </p>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0 flex flex-col h-[400px]">
            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 ? (
                <div className="space-y-4">
                  {/* Welcome Message */}
                  <div className="bg-primary/5 rounded-lg p-3">
                    <div className="flex items-start gap-2">
                      <Bot className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                      <p className="text-sm text-foreground">{welcomeMessage}</p>
                    </div>
                  </div>

                  {/* Suggested Chips */}
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground font-medium">Quick Actions:</p>
                    <div className="flex flex-wrap gap-2">
                      {suggestedChips.map((chip, index) => (
                        <Button
                          key={index}
                          variant="outline"
                          size="sm"
                          onClick={() => handleChipClick(chip.prompt)}
                          className="text-xs h-8 bg-background hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-colors"
                        >
                          {chip.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                messages.map((message, index) => (
                  <div
                    key={index}
                    className={cn(
                      "rounded-lg p-3 text-sm",
                      message.role === 'user'
                        ? "bg-primary text-primary-foreground ml-8"
                        : "bg-muted mr-8"
                    )}
                  >
                    {message.role === 'assistant' ? (
                      <div className="prose prose-sm dark:prose-invert max-w-none [&>p]:mb-2 [&>p:last-child]:mb-0">
                        <ReactMarkdown>{message.content || '...'}</ReactMarkdown>
                      </div>
                    ) : (
                      message.content
                    )}
                  </div>
                ))
              )}
              {isLoading && messages[messages.length - 1]?.role === 'user' && (
                <div className="bg-muted rounded-lg p-3 mr-8 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  <span className="text-sm text-muted-foreground">Thinking...</span>
                </div>
              )}
            </div>

            {/* Input Area */}
            <div className="border-t border-border p-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage(input);
                }}
                className="flex gap-2"
              >
                <Input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={isFaculty ? "Ask about doubts..." : "Search doubts or ask..."}
                  className="flex-1 h-9 text-sm"
                  disabled={isLoading}
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={!input.trim() || isLoading}
                  className="h-9 w-9 p-0"
                >
                  <Send className="w-4 h-4" />
                </Button>
              </form>
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
};

export default AICopilot;
