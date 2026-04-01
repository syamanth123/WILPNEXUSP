import { useState, useEffect, useCallback } from 'react';

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessageData[];
  createdAt: string;
  updatedAt: string;
  folderId: string | null;
}

export interface ChatFolder {
  id: string;
  name: string;
  createdAt: string;
}

export interface ChatMessageData {
  id: string;
  text: string;
  sender: 'user' | 'ai';
  timestamp: string;
  attachments?: { name: string; type: string; preview?: string; url?: string }[];
}

const SESSIONS_KEY = 'ai-tutor-sessions';
const FOLDERS_KEY = 'ai-tutor-folders';

const loadFromStorage = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

export const useChatHistory = () => {
  const [sessions, setSessions] = useState<ChatSession[]>(() => loadFromStorage(SESSIONS_KEY, []));
  const [folders, setFolders] = useState<ChatFolder[]>(() => loadFromStorage(FOLDERS_KEY, []));
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
  }, [sessions]);

  useEffect(() => {
    localStorage.setItem(FOLDERS_KEY, JSON.stringify(folders));
  }, [folders]);

  const activeSession = sessions.find(s => s.id === activeSessionId) || null;

  const createSession = useCallback(() => {
    const session: ChatSession = {
      id: `session-${Date.now()}`,
      title: 'New Chat',
      messages: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      folderId: null,
    };
    setSessions(prev => [session, ...prev]);
    setActiveSessionId(session.id);
    return session;
  }, []);

  const updateSessionMessages = useCallback((sessionId: string, messages: ChatMessageData[]) => {
    setSessions(prev => prev.map(s => {
      if (s.id !== sessionId) return s;
      // Auto-title from first user message
      const firstUser = messages.find(m => m.sender === 'user');
      const title = s.title === 'New Chat' && firstUser
        ? firstUser.text.slice(0, 50) + (firstUser.text.length > 50 ? '...' : '')
        : s.title;
      return { ...s, messages, title, updatedAt: new Date().toISOString() };
    }));
  }, []);

  const renameSession = useCallback((sessionId: string, title: string) => {
    setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, title } : s));
  }, []);

  const deleteSession = useCallback((sessionId: string) => {
    setSessions(prev => prev.filter(s => s.id !== sessionId));
    if (activeSessionId === sessionId) setActiveSessionId(null);
  }, [activeSessionId]);

  const moveToFolder = useCallback((sessionId: string, folderId: string | null) => {
    setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, folderId } : s));
  }, []);

  const createFolder = useCallback((name: string) => {
    const folder: ChatFolder = { id: `folder-${Date.now()}`, name, createdAt: new Date().toISOString() };
    setFolders(prev => [...prev, folder]);
    return folder;
  }, []);

  const renameFolder = useCallback((folderId: string, name: string) => {
    setFolders(prev => prev.map(f => f.id === folderId ? { ...f, name } : f));
  }, []);

  const deleteFolder = useCallback((folderId: string) => {
    setFolders(prev => prev.filter(f => f.id !== folderId));
    setSessions(prev => prev.map(s => s.folderId === folderId ? { ...s, folderId: null } : s));
  }, []);

  const historyItems = sessions.filter(s => !s.folderId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return {
    sessions, folders, activeSession, activeSessionId,
    setActiveSessionId, createSession, updateSessionMessages,
    renameSession, deleteSession, moveToFolder,
    createFolder, renameFolder, deleteFolder, historyItems,
  };
};
