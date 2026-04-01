import { useState, useEffect, useRef } from 'react';
import { api } from '@/lib/api';

export interface CommunityMessage {
  id: string;
  doubt_id: string;
  sender_name: string;
  sender_avatar: string;
  sender_avatar_url: string | null;
  sender_role: string;
  content: string;
  reply_to_id: string | null;
  created_at: string;
  reply_to?: CommunityMessage | null;
}

export const useCollaborativeChat = (doubtId: string) => {
  const [messages, setMessages] = useState<CommunityMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const pollRef = useRef<ReturnType<typeof setInterval>>();

  const fetchMessages = async () => {
    try {
      setLoading(true);
      const data = await api<any[]>(`/community-messages/${doubtId}`);

      const msgMap = new Map<string, CommunityMessage>();
      const resolved = (data || []).map((m: any) => {
        const msg: CommunityMessage = { ...m, reply_to: null };
        msgMap.set(msg.id, msg);
        return msg;
      });
      resolved.forEach(msg => {
        if (msg.reply_to_id && msgMap.has(msg.reply_to_id)) {
          msg.reply_to = msgMap.get(msg.reply_to_id)!;
        }
      });

      setMessages(resolved);
    } catch (err) {
      console.error('Error fetching community messages:', err);
    } finally {
      setLoading(false);
    }
  };

  const sendMessage = async (msg: {
    sender_name: string;
    sender_avatar: string;
    sender_avatar_url: string | null;
    sender_role: string;
    content: string;
    reply_to_id?: string | null;
  }) => {
    await api(`/community-messages/${doubtId}`, {
      method: 'POST',
      body: JSON.stringify(msg),
    });
    await fetchMessages();
  };

  useEffect(() => {
    fetchMessages();
    // Poll every 5s instead of Supabase realtime
    pollRef.current = setInterval(fetchMessages, 5000);
    return () => clearInterval(pollRef.current);
  }, [doubtId]);

  return { messages, loading, sendMessage, refetch: fetchMessages };
};
