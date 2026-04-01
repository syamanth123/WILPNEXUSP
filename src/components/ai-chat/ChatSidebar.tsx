import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  MessageSquare, FolderOpen, Plus, MoreHorizontal, Pencil, Trash2,
  FolderPlus, ChevronRight, ChevronDown, FolderInput,
} from 'lucide-react';
import { ChatSession, ChatFolder } from '@/hooks/useChatHistory';
import { cn } from '@/lib/utils';

interface ChatSidebarProps {
  historyItems: ChatSession[];
  folders: ChatFolder[];
  sessions: ChatSession[];
  activeSessionId: string | null;
  onSelectSession: (id: string) => void;
  onNewChat: () => void;
  onRenameSession: (id: string, name: string) => void;
  onDeleteSession: (id: string) => void;
  onMoveToFolder: (sessionId: string, folderId: string | null) => void;
  onCreateFolder: (name: string) => void;
  onRenameFolder: (id: string, name: string) => void;
  onDeleteFolder: (id: string) => void;
}

const ChatSidebar = ({
  historyItems, folders, sessions, activeSessionId,
  onSelectSession, onNewChat, onRenameSession, onDeleteSession,
  onMoveToFolder, onCreateFolder, onRenameFolder, onDeleteFolder,
}: ChatSidebarProps) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const startRename = (id: string, current: string) => {
    setEditingId(id);
    setEditValue(current);
  };

  const commitRename = (id: string, isFolder = false) => {
    if (editValue.trim()) {
      isFolder ? onRenameFolder(id, editValue.trim()) : onRenameSession(id, editValue.trim());
    }
    setEditingId(null);
  };

  const toggleFolder = (id: string) => {
    setExpandedFolders(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleCreateFolder = () => {
    if (newFolderName.trim()) {
      onCreateFolder(newFolderName.trim());
      setNewFolderName('');
      setCreatingFolder(false);
    }
  };

  const SessionItem = ({ session }: { session: ChatSession }) => (
    <div
      className={cn(
        'group flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-all duration-200 text-sm',
        activeSessionId === session.id
          ? 'bg-primary/10 text-primary'
          : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
      )}
      onClick={() => onSelectSession(session.id)}
    >
      <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-60" />
      {editingId === session.id ? (
        <Input
          value={editValue}
          onChange={e => setEditValue(e.target.value)}
          onBlur={() => commitRename(session.id)}
          onKeyDown={e => e.key === 'Enter' && commitRename(session.id)}
          className="h-6 text-xs px-1"
          autoFocus
          onClick={e => e.stopPropagation()}
        />
      ) : (
        <span className="truncate flex-1">{session.title}</span>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild onClick={e => e.stopPropagation()}>
          <button className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded hover:bg-muted">
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onClick={(e) => { e.stopPropagation(); startRename(session.id, session.title); }}>
            <Pencil className="w-3.5 h-3.5 mr-2" /> Rename
          </DropdownMenuItem>
          {folders.length > 0 && (
            <>
              {folders.map(f => (
                <DropdownMenuItem key={f.id} onClick={(e) => { e.stopPropagation(); onMoveToFolder(session.id, f.id); }}>
                  <FolderInput className="w-3.5 h-3.5 mr-2" /> Move to {f.name}
                </DropdownMenuItem>
              ))}
            </>
          )}
          {session.folderId && (
            <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onMoveToFolder(session.id, null); }}>
              <FolderInput className="w-3.5 h-3.5 mr-2" /> Remove from folder
            </DropdownMenuItem>
          )}
          <DropdownMenuItem className="text-destructive" onClick={(e) => { e.stopPropagation(); onDeleteSession(session.id); }}>
            <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  return (
    <div className="w-64 border-r border-border bg-card/50 flex flex-col h-full animate-fade-in">
      {/* New Chat Button */}
      <div className="p-3 border-b border-border">
        <Button onClick={onNewChat} variant="outline" className="w-full justify-start gap-2 text-sm" size="sm">
          <Plus className="w-4 h-4" /> New Chat
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-3 space-y-4">
          {/* History Section */}
          <div>
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-1">History</h3>
            <div className="space-y-0.5">
              {historyItems.length === 0 && (
                <p className="text-xs text-muted-foreground/60 px-3 py-2">No chats yet</p>
              )}
              {historyItems.map(s => <SessionItem key={s.id} session={s} />)}
            </div>
          </div>

          {/* Folders Section */}
          <div>
            <div className="flex items-center justify-between mb-2 px-1">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Folders</h3>
              <button
                onClick={() => setCreatingFolder(true)}
                className="p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
            </div>

            {creatingFolder && (
              <div className="flex gap-1 px-1 mb-2">
                <Input
                  value={newFolderName}
                  onChange={e => setNewFolderName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleCreateFolder()}
                  placeholder="Folder name"
                  className="h-7 text-xs"
                  autoFocus
                />
                <Button size="sm" className="h-7 px-2 text-xs" onClick={handleCreateFolder}>Add</Button>
              </div>
            )}

            <div className="space-y-0.5">
              {folders.length === 0 && !creatingFolder && (
                <p className="text-xs text-muted-foreground/60 px-3 py-2">No folders yet</p>
              )}
              {folders.map(folder => {
                const folderSessions = sessions.filter(s => s.folderId === folder.id);
                const isExpanded = expandedFolders.has(folder.id);
                return (
                  <div key={folder.id}>
                    <div className="group flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer text-sm text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-all duration-200"
                      onClick={() => toggleFolder(folder.id)}
                    >
                      {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      <FolderOpen className="w-3.5 h-3.5 opacity-60" />
                      {editingId === folder.id ? (
                        <Input
                          value={editValue}
                          onChange={e => setEditValue(e.target.value)}
                          onBlur={() => commitRename(folder.id, true)}
                          onKeyDown={e => e.key === 'Enter' && commitRename(folder.id, true)}
                          className="h-6 text-xs px-1"
                          autoFocus
                          onClick={e => e.stopPropagation()}
                        />
                      ) : (
                        <span className="truncate flex-1">{folder.name}</span>
                      )}
                      <span className="text-xs opacity-50">{folderSessions.length}</span>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild onClick={e => e.stopPropagation()}>
                          <button className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded hover:bg-muted">
                            <MoreHorizontal className="w-3.5 h-3.5" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-36">
                          <DropdownMenuItem onClick={(e) => { e.stopPropagation(); startRename(folder.id, folder.name); }}>
                            <Pencil className="w-3.5 h-3.5 mr-2" /> Rename
                          </DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive" onClick={(e) => { e.stopPropagation(); onDeleteFolder(folder.id); }}>
                            <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    {isExpanded && folderSessions.length > 0 && (
                      <div className="ml-4 space-y-0.5 animate-fade-in">
                        {folderSessions.map(s => <SessionItem key={s.id} session={s} />)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </ScrollArea>
    </div>
  );
};

export default ChatSidebar;
