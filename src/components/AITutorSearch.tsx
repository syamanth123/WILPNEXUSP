import { useState, useRef, useEffect, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Search,
  Loader2,
  AlertCircle,
  MessageCircle,
  BookOpen,
  Sparkles,
  TrendingUp,
  FileText,
  Copy,
  ArrowRight
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import MathMarkdown from "@/components/MathMarkdown";

interface DoubtResult {
  id: string;
  title: string;
  description: string;
  upvotes: number;
  created_at: string;
  type: 'doubt';
}

interface KBResult {
  id: string;
  content: string;
  metadata: any;
  type: 'kb';
}

interface SearchResults {
  doubts: DoubtResult[];
  kb: KBResult[];
}

interface AITutorSearchProps {
  subjectId?: number;
  autoSearch?: string;
}

const DEBOUNCE_DELAY = 500;

const AITutorSearch = ({ subjectId, autoSearch }: AITutorSearchProps) => {
  const { toast } = useToast();
  const [query, setQuery] = useState(autoSearch || "");
  const [results, setResults] = useState<SearchResults>({ doubts: [], kb: [] });
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  
  // AI Answer state
  const [aiAnswer, setAiAnswer] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout>();

  const performSearch = useCallback(async (q: string) => {
    if (!q || q.length < 3) {
      setResults({ doubts: [], kb: [] });
      return;
    }

    setIsSearching(true);
    setHasSearched(true);
    setAiAnswer(""); // Reset previous answer
    
    // Cancel previous AI generation if any
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    try {
      const res = await api<any>(`/ai/search?q=${encodeURIComponent(q)}`);
      // api returns body directly in newer version, handle both
      const searchData = res.data || res || { doubts: [], kb: [] };
      setResults(searchData);

      // Trigger AI Answer generation immediately with these results
      generateAIAnswer(q, searchData);
    } catch (err) {
      console.error("Search failed", err);
    } finally {
      setIsSearching(false);
    }
  }, []);

  const generateAIAnswer = async (q: string, context: SearchResults) => {
    if ((context.doubts.length === 0 && context.kb.length === 0)) return;

    setIsGenerating(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      // Use standard fetch for SSE
      const token = localStorage.getItem('token');
      const response = await fetch('/api/ai/tutor-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          messages: [{ role: 'user', content: q }],
          searchContext: context,
          subjectId
        }),
        signal: controller.signal
      });

      if (!response.ok) throw new Error("Failed to generate answer");
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') break;
            try {
              const parsed = JSON.parse(data);
              
              // Extract content - support both Gemini and OpenAI formats
              let content = '';
              
              // Gemini format (primary)
              const parts = parsed?.candidates?.[0]?.content?.parts;
              if (Array.isArray(parts)) {
                content = parts
                  .filter((p: any) => !p?.thought && p?.text)
                  .map((p: any) => p.text)
                  .join('');
              }
              
              // OpenAI format (fallback)
              if (!content) {
                content = 
                  parsed?.choices?.[0]?.delta?.content ??
                  parsed?.delta?.content ??
                  parsed?.content ??
                  '';
              }
              
              if (content) {
                setAiAnswer(prev => prev + content);
              }
            } catch (e) {
              // ignore json parse errors
            }
          }
        }
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.error("AI Generation failed", err);
      }
    } finally {
      setIsGenerating(false);
      abortControllerRef.current = null;
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setQuery(val);
    
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    
    debounceTimerRef.current = setTimeout(() => {
      performSearch(val);
    }, DEBOUNCE_DELAY);
  };

  return (
    <div className="flex flex-col h-full max-w-6xl mx-auto w-full gap-6">
      {/* Search Header */}
      <div className="relative z-10 sticky top-0 bg-background/95 backdrop-blur py-4 border-b">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <Input 
            value={query}
            onChange={handleInputChange}
            placeholder="Search doubts & course material..."
            className="pl-12 h-14 text-lg shadow-sm border-blue-200 focus:border-blue-500 transition-all"
          />
          {isSearching && (
            <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 animate-spin text-blue-500" />
          )}
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-8 min-h-0 pb-10">
        {/* Left Column: Results */}
        <div className="flex flex-col gap-6 overflow-y-auto pr-2">
          
          {/* AI Answer Card (Sticky Top) */}
          {(aiAnswer || isGenerating) && (
            <div className="bg-gradient-to-br from-indigo-50 to-blue-50 dark:from-indigo-950/30 dark:to-blue-950/30 border border-indigo-100 dark:border-indigo-900 rounded-xl p-6 shadow-sm ring-1 ring-indigo-200 dark:ring-indigo-900">
              <div className="flex items-center gap-2 mb-3 text-indigo-700 dark:text-indigo-300 font-bold border-b border-indigo-200/50 pb-2">
                <Sparkles className="w-5 h-5" />
                AI Summary
              </div>
              <div className="prose dark:prose-invert prose-sm max-w-none leading-relaxed">
                <MathMarkdown>{aiAnswer}</MathMarkdown>
              </div>
              {isGenerating && (
                <div className="flex items-center gap-2 mt-4 text-xs text-muted-foreground font-medium animate-pulse">
                  <span className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce"/>
                  Generating summary based on search results...
                </div>
              )}
            </div>
          )}

          {/* Fallback Empty State */}
          {!hasSearched && !query && (
            <div className="text-center py-20 text-muted-foreground">
              <Search className="w-16 h-16 mx-auto mb-6 opacity-20" />
              <h2 className="text-xl font-semibold mb-2 text-foreground">Type to search the Knowledge Base</h2>
              <p className="text-base max-w-md mx-auto">Finds relevant doubts and course material instantly to help you learn faster.</p>
            </div>
          )}

          {/* Doubts Section */}
          {results.doubts.length > 0 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2 mb-2">
                <MessageCircle className="w-4 h-4" />
                Community Doubts ({results.doubts.length})
              </h3>
              {results.doubts.map(d => (
                <div key={d.id} className="group p-5 rounded-xl border bg-card hover:bg-accent/50 hover:border-blue-300 transition-all cursor-pointer shadow-sm hover:shadow-md">
                  <h4 className="font-semibold text-foreground mb-2 group-hover:text-blue-600 transition-colors text-lg">
                    {d.title}
                  </h4>
                  <p className="text-sm text-foreground/70 line-clamp-2 mb-3 leading-relaxed">
                    {d.description}
                  </p>
                  <div className="flex items-center gap-4 text-xs text-muted-foreground font-medium">
                    <span className="flex items-center gap-1 bg-green-50 text-green-700 px-2 py-1 rounded-full dark:bg-green-900/30 dark:text-green-400">
                      <TrendingUp className="w-3 h-3" /> {d.upvotes || 0} upvotes
                    </span>
                    <span>{new Date(d.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Knowledge Base */}
        <div className="flex flex-col gap-6 overflow-y-auto pr-2 border-l pl-8 dark:border-slate-800">
          {results.kb.length > 0 ? (
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-700">
              <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2 mb-2">
                <BookOpen className="w-4 h-4" />
                Course Material ({results.kb.length})
              </h3>
              {results.kb.map((k, idx) => {
                 const meta = typeof k.metadata === 'string' ? JSON.parse(k.metadata) : k.metadata;
                 return (
                  <div key={k.id} className="p-5 rounded-xl border bg-slate-50 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition shadow-sm hover:shadow">
                    <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-200 dark:border-slate-800">
                      <Badge variant="outline" className="bg-white dark:bg-slate-800 text-xs font-semibold px-2 py-1">
                        <FileText className="w-3 h-3 mr-1" />
                        {meta?.filename || 'Document'}
                      </Badge>
                      {meta?.page && <span className="text-xs font-mono text-muted-foreground">Page {meta.page}</span>}
                    </div>
                    <p className="text-sm text-foreground/80 leading-relaxed font-serif italic">
                      "...{k.content.substring(0, 300)}..."
                    </p>
                    <div className="mt-3 flex justify-end">
                      <Button variant="ghost" size="sm" className="h-6 text-xs text-blue-600 hover:text-blue-700 p-0">
                        Read more <ArrowRight className="w-3 h-3 ml-1" />
                      </Button>
                    </div>
                  </div>
                 );
              })}
            </div>
          ) : hasSearched && results.doubts.length === 0 ? (
             <div className="flex flex-col items-center justify-center h-64 text-muted-foreground text-sm opacity-60">
                <AlertCircle className="w-8 h-8 mb-2 opacity-50" />
                <p>No results found in Knowledge Base.</p>
             </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default AITutorSearch;
