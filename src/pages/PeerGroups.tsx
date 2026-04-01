import { useState } from 'react';
import { motion } from 'framer-motion';
import { pageVariants, pageTransition } from '@/lib/design-system/animations';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Users, MessageCircle, Plus, TrendingUp, Send, LogOut, Crown, UserPlus, Loader2, ArrowLeft } from 'lucide-react';
import { useStudyGroups, type StudyGroup, type GroupMessage } from '@/hooks/useStudyGroups';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/hooks/use-toast';

interface PeerGroupsProps {
  onNavigate: (page: string) => void;
  workspace?: string | null;
}

const PeerGroups = ({ onNavigate, workspace }: PeerGroupsProps) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const { groups, myGroups, createdGroups, loading, refresh, createGroup, joinGroup, leaveGroup, sendMessage, getGroupDetail } =
    useStudyGroups(workspace || undefined);

  const isFaculty = user?.role === 'faculty';
  const isStudent = user?.role === 'student';

  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newGroup, setNewGroup] = useState({ name: '', description: '', subject: '', topics: '' });
  const [creating, setCreating] = useState(false);

  // Group detail / chat view
  const [activeGroup, setActiveGroup] = useState<StudyGroup | null>(null);
  const [chatMessages, setChatMessages] = useState<GroupMessage[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);

  const primaryGroups = isFaculty ? createdGroups : myGroups;
  const myGroupIds = new Set(primaryGroups.map((g) => g.id));
  const suggestedGroups = groups.filter((g) => !myGroupIds.has(g.id));

  const handleCreateGroup = async () => {
    if (!newGroup.name.trim()) return;
    if (!isStudent && !isFaculty) {
      toast({ title: 'Not allowed', description: 'Only students and faculty can create study groups.', variant: 'destructive' });
      return;
    }
    setCreating(true);
    try {
      await createGroup({
        name: newGroup.name.trim(),
        description: newGroup.description.trim(),
        subject: newGroup.subject.trim(),
        workspace: workspace || 'mathematics',
        topics: newGroup.topics.split(',').map((t) => t.trim()).filter(Boolean),
      });
      toast({ title: '🎉 Group created!', description: `${newGroup.name} is ready.` });
      setNewGroup({ name: '', description: '', subject: '', topics: '' });
      setShowCreateDialog(false);
    } catch (err: any) {
      toast({ title: 'Error', description: err?.message || 'Failed to create group', variant: 'destructive' });
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (groupId: string) => {
    if (isFaculty) {
      toast({
        title: 'Join blocked',
        description: 'Faculty can create groups but cannot join groups.',
        variant: 'destructive',
      });
      return;
    }
    try {
      await joinGroup(groupId);
      toast({ title: 'Joined!', description: 'Welcome to the group.' });
    } catch (err: any) {
      toast({ title: 'Error', description: err?.message || 'Failed to join', variant: 'destructive' });
    }
  };

  const handleLeave = async (groupId: string) => {
    if (isFaculty) {
      toast({ title: 'Leave blocked', description: 'Faculty are not group members.', variant: 'destructive' });
      return;
    }
    try {
      await leaveGroup(groupId);
      toast({ title: 'Left group' });
      if (activeGroup?.id === groupId) setActiveGroup(null);
    } catch (err: any) {
      toast({ title: 'Error', description: err?.message || 'Failed to leave', variant: 'destructive' });
    }
  };

  const openGroupChat = async (group: StudyGroup) => {
    try {
      const detail = await getGroupDetail(group.id);
      setActiveGroup(detail);
      setChatMessages(detail.recent_messages || []);
    } catch {
      toast({ title: 'Error', description: 'Could not load group', variant: 'destructive' });
    }
  };

  const handleSendMessage = async () => {
    if (!messageInput.trim() || !activeGroup) return;
    setSendingMessage(true);
    try {
      const msg = await sendMessage(activeGroup.id, messageInput.trim());
      setChatMessages((prev) => [...prev, msg]);
      setMessageInput('');
    } catch (err: any) {
      toast({ title: 'Error', description: err?.message || 'Failed to send', variant: 'destructive' });
    } finally {
      setSendingMessage(false);
    }
  };

  // ────── GROUP CHAT VIEW ──────
  if (activeGroup) {
    const canMessage = isStudent && !!activeGroup.my_role;

    return (
      <div className="min-h-screen bg-gradient-to-br from-background via-accent/5 to-secondary/10">
        <div className="max-w-4xl mx-auto p-6">
          <div className="flex items-center gap-4 mb-6">
            <Button variant="ghost" onClick={() => setActiveGroup(null)}>← Back</Button>
            <div className="flex-1">
              <h1 className="text-2xl font-bold">{activeGroup.name}</h1>
              <p className="text-sm text-muted-foreground">
                {activeGroup.member_count} members · {activeGroup.subject}
              </p>
            </div>
            {!isFaculty && activeGroup.my_role !== 'owner' && (
              <Button variant="outline" size="sm" onClick={() => handleLeave(activeGroup.id)}>
                <LogOut className="w-4 h-4 mr-1" /> Leave
              </Button>
            )}
          </div>

          {/* Members */}
          <Card className="mb-4">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Members</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {(activeGroup.members || []).map((m) => (
                  <Badge key={m.email} variant={m.role === 'owner' ? 'default' : 'secondary'} className="flex items-center gap-1">
                    {m.role === 'owner' && <Crown className="w-3 h-3" />}
                    {m.name || m.email}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Chat */}
          <Card className="mb-4">
            <CardContent className="p-4">
              <div className="h-[400px] overflow-y-auto space-y-3 mb-4">
                {chatMessages.length === 0 && (
                  <p className="text-center text-muted-foreground py-10">No messages yet. Start the conversation!</p>
                )}
                {chatMessages.map((msg) => {
                  const isMe = msg.sender_email === user?.email;
                  return (
                    <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[75%] rounded-2xl px-4 py-2 ${isMe ? 'bg-primary text-white' : 'bg-muted'}`}>
                        {!isMe && <p className="text-xs font-medium mb-0.5 opacity-70">{msg.sender_name || msg.sender_email}</p>}
                        <p className="text-sm">{msg.content}</p>
                        <p className="text-[10px] opacity-50 mt-1">
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
              {canMessage ? (
                <div className="flex gap-2">
                  <Input
                    placeholder="Type a message..."
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
                    className="flex-1"
                  />
                  <Button onClick={handleSendMessage} disabled={sendingMessage || !messageInput.trim()}>
                    {sendingMessage ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </Button>
                </div>
              ) : (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
                  {isFaculty
                    ? 'Faculty can create groups, but cannot join or post messages.'
                    : 'Join this group first to post messages.'}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // ────── GROUP LIST VIEW ──────
  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={pageTransition} className="min-h-screen bg-gradient-to-br from-background via-accent/5 to-secondary/10">
      <div className="max-w-6xl mx-auto p-6">

        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-200/40">
                <Users className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-foreground">Peer Study Groups</h1>
                <p className="text-muted-foreground">Connect, collaborate, and learn together</p>
              </div>
            </div>
            <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
              <DialogTrigger asChild>
                <Button className="bg-primary hover:bg-primary/90" disabled={!isStudent && !isFaculty}>
                  <Plus className="w-4 h-4 mr-2" />
                  {isFaculty ? 'Create Faculty Group' : 'Create Group'}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{isFaculty ? 'Create a Faculty-Led Study Group' : 'Create a Study Group'}</DialogTitle>
                  <DialogDescription>
                    {isFaculty
                      ? 'Faculty-created groups are visible to students, but faculty cannot join as members.'
                      : 'Student groups are student-exclusive and visible only to students.'}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 pt-2">
                  <Input placeholder="Group Name" value={newGroup.name} onChange={(e) => setNewGroup((g) => ({ ...g, name: e.target.value }))} />
                  <Textarea placeholder="Description (optional)" value={newGroup.description} onChange={(e) => setNewGroup((g) => ({ ...g, description: e.target.value }))} rows={3} />
                  <Input placeholder="Subject (e.g., Mathematics)" value={newGroup.subject} onChange={(e) => setNewGroup((g) => ({ ...g, subject: e.target.value }))} />
                  <Input placeholder="Topics (comma-separated)" value={newGroup.topics} onChange={(e) => setNewGroup((g) => ({ ...g, topics: e.target.value }))} />
                  <Button onClick={handleCreateGroup} disabled={creating || !newGroup.name.trim()} className="w-full">
                    {creating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
                    {isFaculty ? 'Create Faculty Group' : 'Create Group'}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Stats */}
        <div className="perspective-container grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <Card className="card-3d stat-glow">
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <Users className="w-5 h-5 text-primary" />
                <div>
                  <p className="text-2xl font-bold text-foreground">{primaryGroups.length}</p>
                  <p className="text-sm text-muted-foreground">{isFaculty ? 'Groups Created' : 'Groups Joined'}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="card-3d stat-glow">
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <MessageCircle className="w-5 h-5 text-accent" />
                <div>
                  <p className="text-2xl font-bold text-foreground">{groups.length}</p>
                  <p className="text-sm text-muted-foreground">Total Groups</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="card-3d stat-glow">
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <TrendingUp className="w-5 h-5 text-secondary" />
                <div>
                  <p className="text-2xl font-bold text-foreground">
                    {groups.reduce((sum, g) => sum + (g.member_count || 0), 0)}
                  </p>
                  <p className="text-sm text-muted-foreground">Total Members</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {loading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        )}

        {/* My Groups */}
        {primaryGroups.length > 0 && (
          <div className="mb-8">
            <h2 className="text-xl font-semibold text-foreground mb-4">
              {isFaculty ? 'Groups Created by You' : 'My Study Groups'}
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {primaryGroups.map((group) => (
                <Card key={group.id} className="hover:shadow-lg transition-shadow">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="min-w-0 flex-1 mr-2">
                        <CardTitle className="text-lg truncate">{group.name}</CardTitle>
                        <Badge variant="secondary" className="mt-1">{group.subject || group.workspace}</Badge>
                        <Badge variant="outline" className="mt-1 ml-2 capitalize">
                          {group.visibility_scope === 'faculty_created' ? 'Faculty-Created' : 'Student-Exclusive'}
                        </Badge>
                        {group.my_role === 'owner' && (
                          <Badge className="mt-1 ml-2 bg-amber-100 text-amber-800">
                            <Crown className="w-3 h-3 mr-1" /> Owner
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center space-x-1 text-sm text-muted-foreground">
                        <Users className="w-4 h-4" />
                        <span>{group.member_count}</span>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-2">{group.description}</p>
                    {group.topics?.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-3">
                        {group.topics.map((topic) => (
                          <Badge key={topic} variant="outline" className="text-xs">{topic}</Badge>
                        ))}
                      </div>
                    )}
                    <div className="flex space-x-2">
                      <Button size="sm" className="flex-1" onClick={() => openGroupChat(group)}>
                        <MessageCircle className="w-4 h-4 mr-2" /> Open Chat
                      </Button>
                      {!isFaculty && group.my_role !== 'owner' && (
                        <Button size="sm" variant="outline" onClick={() => handleLeave(group.id)}>
                          <LogOut className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Suggested Groups */}
        {suggestedGroups.length > 0 && (
          <div>
            <h2 className="text-xl font-semibold text-foreground mb-4">
              {isFaculty ? 'Other Visible Groups' : 'Suggested for You'}
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {suggestedGroups.map((group) => (
                <Card key={group.id} className="hover:shadow-lg transition-shadow">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="min-w-0 flex-1 mr-2">
                        <CardTitle className="text-lg truncate">{group.name}</CardTitle>
                        <Badge variant="secondary" className="mt-1">{group.subject || group.workspace}</Badge>
                        <Badge variant="outline" className="mt-1 ml-2 capitalize">
                          {group.visibility_scope === 'faculty_created' ? 'Faculty-Created' : 'Student-Exclusive'}
                        </Badge>
                      </div>
                      <div className="flex items-center space-x-1 text-sm text-muted-foreground">
                        <Users className="w-4 h-4" />
                        <span>{group.member_count}</span>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-2">{group.description}</p>
                    {group.topics?.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-4">
                        {group.topics.map((topic) => (
                          <Badge key={topic} variant="outline" className="text-xs">{topic}</Badge>
                        ))}
                      </div>
                    )}
                    {isFaculty ? (
                      <Button size="sm" variant="outline" className="w-full" onClick={() => openGroupChat(group)}>
                        <MessageCircle className="w-4 h-4 mr-2" /> View Group
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        onClick={() => handleJoin(group.id)}
                        disabled={!group.can_join}
                      >
                        <UserPlus className="w-4 h-4 mr-2" /> Join Group
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {!loading && groups.length === 0 && (
          <div className="text-center py-16">
            <Users className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-medium">No study groups available</h3>
            <p className="text-muted-foreground mb-4">
              {isFaculty ? 'Create a faculty-led group for students.' : 'Be the first student to create one!'}
            </p>
            <Button onClick={() => setShowCreateDialog(true)}>
              <Plus className="w-4 h-4 mr-2" /> Create Group
            </Button>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default PeerGroups;