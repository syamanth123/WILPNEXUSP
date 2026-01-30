import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Bot, X, Send, Sparkles, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import ReactMarkdown from 'react-markdown';

interface AICopilotProps {
  role: 'student' | 'faculty' | 'admin' | 'ta';
  onNavigate?: (page: string) => void;
}

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const AICopilot = ({ role, onNavigate }: AICopilotProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const isFaculty = role === 'faculty' || role === 'admin' || role === 'ta';

  const welcomeMessage = isFaculty
    ? "Ready to assist, Professor. You have urgent items."
    : "Hi! I can help you find answers or refine your doubt text.";

  const suggestedChips = isFaculty
    ? [
        { label: 'Draft Quick Reply', prompt: 'Help me draft a quick reply for a student doubt about database normalization' },
        { label: 'Summarize Thread', prompt: 'Summarize the key points from a discussion thread about SQL joins' },
        { label: 'Find Course Reference', prompt: 'Find relevant course materials about data structures and algorithms' },
      ]
    : [
        { label: 'Search similar doubts', prompt: 'Help me search for similar doubts about recursion in programming' },
        { label: 'Explain this topic', prompt: 'Can you explain the concept of polymorphism in object-oriented programming?' },
        { label: 'Format my question', prompt: 'Help me format my question better: I dont understand why my code gives error when I try to use inheritance' },
      ];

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
                  {isFaculty ? 'Faculty Assistant' : 'Study Buddy'}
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
                  placeholder={isFaculty ? "Ask me anything..." : "Type your question..."}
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
