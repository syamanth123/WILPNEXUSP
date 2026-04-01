import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Plus, Send, Loader2, ImageIcon, FileText, Video, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface AttachedFile {
  file: File;
  preview?: string;
  type: string;
}

interface ChatInputProps {
  inputMessage: string;
  setInputMessage: (v: string) => void;
  onSend: () => void | Promise<void>;
  isLoading: boolean;
  isUploading: boolean;
  attachedFiles: AttachedFile[];
  onFileSelect: (e: React.ChangeEvent<HTMLInputElement>, type: string) => void;
  onRemoveAttachment: (index: number) => void;
  dark?: boolean;
  maxLength?: number;
}

const getFileIcon = (type: string) => {
  switch (type) {
    case 'image': return <ImageIcon className="w-4 h-4" />;
    case 'document': return <FileText className="w-4 h-4" />;
    case 'video': return <Video className="w-4 h-4" />;
    default: return <FileText className="w-4 h-4" />;
  }
};

const ChatInput = ({
  inputMessage, setInputMessage, onSend, isLoading, isUploading,
  attachedFiles, onFileSelect, onRemoveAttachment, dark = false, maxLength = 4000,
}: ChatInputProps) => {
  const [isSendingLocal, setIsSendingLocal] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const isBusy = isLoading || isUploading || isSendingLocal;
  const canSend = !isBusy && (inputMessage.trim().length > 0 || attachedFiles.length > 0);
  const remainingChars = Math.max(0, maxLength - inputMessage.length);
  const hasLengthError = inputMessage.length > maxLength;

  const imageInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const submitLockRef = useRef(false);

  const handleSend = async () => {
    if (!canSend || hasLengthError || submitLockRef.current) return;

    submitLockRef.current = true;
    setIsSendingLocal(true);
    setSubmitError(null);

    try {
      await Promise.resolve(onSend());
    } catch {
      setSubmitError('Message could not be sent. Please try again.');
    } finally {
      setIsSendingLocal(false);
      window.setTimeout(() => {
        submitLockRef.current = false;
      }, 250);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto animate-fade-in">
      {/* Attached files */}
      {attachedFiles.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-3">
          {attachedFiles.map((attached, index) => (
            <div key={index} className={`relative flex items-center gap-2 rounded-lg px-3 py-2 ${dark ? 'bg-white/10 border border-white/10' : 'bg-card border border-border'}`}>
              {attached.preview ? (
                <img src={attached.preview} alt="" className="w-10 h-10 rounded object-cover" />
              ) : (
                getFileIcon(attached.type)
              )}
              <span className={`text-xs truncate max-w-[100px] ${dark ? 'text-white/80' : 'text-foreground'}`}>{attached.file.name}</span>
              <button
                onClick={() => onRemoveAttachment(index)}
                type="button"
                aria-label={`Remove attachment ${attached.file.name}`}
                className="w-5 h-5 bg-destructive text-destructive-foreground rounded-full flex items-center justify-center hover:bg-destructive/80"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Input bar */}
      <div className={cn(
        'rounded-2xl border px-2.5 py-2.5 shadow-[0_12px_30px_rgba(2,6,23,0.06)] transition-all duration-200',
        dark
          ? 'bg-white/8 border-white/10 backdrop-blur-sm'
          : 'bg-card border-border focus-within:border-sky-300/70',
      )}>
        <div className="flex items-end gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={cn('shrink-0 h-9 w-9 rounded-xl', dark ? 'text-white/60 hover:text-white hover:bg-white/10' : 'text-muted-foreground')}
              disabled={isBusy}
              aria-label="Attach files"
              type="button"
            >
              <Plus className="w-5 h-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            <DropdownMenuItem onClick={() => imageInputRef.current?.click()} className="cursor-pointer">
              <ImageIcon className="w-4 h-4 mr-2" /> Upload Image
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => docInputRef.current?.click()} className="cursor-pointer">
              <FileText className="w-4 h-4 mr-2" /> Upload Document
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => videoInputRef.current?.click()} className="cursor-pointer">
              <Video className="w-4 h-4 mr-2" /> Upload Video
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Textarea
          value={inputMessage}
          onChange={e => setInputMessage(e.target.value)}
          placeholder="Ask anything about your coursework"
          aria-label="Message input"
          aria-invalid={hasLengthError}
          maxLength={maxLength + 200}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
          className={cn(
            'flex-1 min-h-[44px] max-h-[180px] resize-none border-0 bg-transparent px-1 py-2 text-sm leading-6 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0',
            dark ? 'text-white placeholder:text-white/40' : 'text-foreground',
          )}
          disabled={isBusy}
        />

        <Button
          onClick={() => {
            void handleSend();
          }}
          size="icon"
          className="shrink-0 h-9 w-9 rounded-xl bg-primary hover:bg-primary/90"
          disabled={!canSend || hasLengthError}
          aria-label={isBusy ? 'Sending message' : 'Send message'}
          type="button"
        >
          {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </Button>
        </div>

        <div className="mt-1.5 flex items-center justify-between px-1 text-[11px]">
          <p className={cn('truncate', dark ? 'text-white/60' : 'text-muted-foreground')}>
            Enter to send • Shift+Enter for newline
          </p>
          <p className={cn(
            'tabular-nums',
            hasLengthError ? 'text-destructive' : (dark ? 'text-white/60' : 'text-muted-foreground'),
          )}>
            {remainingChars}
          </p>
        </div>

        {submitError && (
          <p className="mt-1 px-1 text-[11px] text-destructive" role="status" aria-live="polite">
            {submitError}
          </p>
        )}
      </div>

      {/* Hidden file inputs */}
      <input type="file" ref={imageInputRef} accept="image/*" multiple className="hidden" onChange={e => onFileSelect(e, 'image')} />
      <input type="file" ref={docInputRef} accept=".pdf,.doc,.docx,.txt,.csv,.xls,.xlsx" multiple className="hidden" onChange={e => onFileSelect(e, 'document')} />
      <input type="file" ref={videoInputRef} accept="video/*" multiple className="hidden" onChange={e => onFileSelect(e, 'video')} />
    </div>
  );
};

export default ChatInput;
