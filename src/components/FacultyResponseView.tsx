import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { 
  ArrowLeft, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
  Send,
  ShieldCheck,
  ThumbsUp,
  Pin,
  Users,
  Edit3,
  Loader2
} from "lucide-react";
import { Doubt, currentUser } from "@/data/mockData";
import { useToast } from "@/hooks/use-toast";
import { useDoubts } from "@/hooks/useDoubts";
import { useResponses, toMockResponseFormat } from "@/hooks/useResponses";
import { useFacultyActivities } from "@/hooks/useFacultyActivities";
import { useNotifications } from "@/hooks/useNotifications";
import DoubtSummary from "@/components/DoubtSummary";
import GenerativeAISummary from "@/components/GenerativeAISummary";

interface FacultyResponseViewProps {
  doubt: Doubt;
  onBack: () => void;
}

const FacultyResponseView = ({ doubt, onBack }: FacultyResponseViewProps) => {
  const { toast } = useToast();
  const { updateDoubt } = useDoubts();
  const { responses, loading: responsesLoading, addResponse, updateResponse, verifyResponse } = useResponses(doubt.id);
  const { addActivity } = useFacultyActivities();
  const { addNotification } = useNotifications('student'); // Notifications will be sent to students
  
  const mockFormatResponses = responses.map(toMockResponseFormat);
  
  const [newResponse, setNewResponse] = useState("");
  const [editingResponseId, setEditingResponseId] = useState<string | null>(null);
  const [isResolved, setIsResolved] = useState(doubt.status === 'resolved');
  const [collaborativeAnswer, setCollaborativeAnswer] = useState(doubt.collaborativeAnswer || null);
  const [isEditingCollab, setIsEditingCollab] = useState(false);
  const [collabEditText, setCollabEditText] = useState(collaborativeAnswer?.content || '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Update resolved state when doubt status changes
  useEffect(() => {
    setIsResolved(doubt.status === 'resolved');
  }, [doubt.status]);

  const handleVerify = async (responseId: string) => {
    try {
      await verifyResponse(responseId);
      await addActivity('verified', doubt.title, doubt.id);
      toast({
        title: "Answer Verified",
        description: "This response has been marked as faculty-verified.",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to verify response. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleSubmitResponse = async () => {
    if (!newResponse.trim()) return;
    
    setIsSubmitting(true);
    
    try {
      // If editing an existing response
      if (editingResponseId) {
        await updateResponse(editingResponseId, { content: newResponse });
        setNewResponse("");
        setEditingResponseId(null);
        toast({
          title: "Response Updated",
          description: "Your answer has been saved.",
        });
        return;
      }
      
      // Add new response
      await addResponse({
        doubt_id: doubt.id,
        content: newResponse,
        responder_name: currentUser.name,
        responder_job_title: currentUser.jobTitle || 'Faculty',
        responder_industry: currentUser.industry || 'Education',
        responder_type: 'teacher',
        responder_avatar: currentUser.avatar,
      });
      
      // Update doubt status to 'answered' if it was unanswered
      if (doubt.status === 'unanswered') {
        await updateDoubt(doubt.id, { status: 'answered' });
      }
      
      // Log activity
      await addActivity('answered', doubt.title, doubt.id);
      
      // Notify student
      await addNotification({
        title: 'New Faculty Response',
        message: `Faculty responded to your doubt: "${doubt.title}"`,
        type: 'response',
        user_id: '00000000-0000-0000-0000-000000000002', // Mock student ID
        user_role: 'student',
        related_doubt_id: doubt.id,
      });
      
      setNewResponse("");
      toast({
        title: "Response Submitted",
        description: "Your answer has been posted.",
      });
    } catch (error) {
      console.error('Error submitting response:', error);
      toast({
        title: "Error",
        description: "Failed to submit response. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarkResolved = async () => {
    try {
      await updateDoubt(doubt.id, { status: 'resolved' });
      setIsResolved(true);
      
      // Log activity
      await addActivity('resolved', doubt.title, doubt.id);
      
      // Notify student
      await addNotification({
        title: 'Doubt Resolved',
        message: `Your doubt "${doubt.title}" has been marked as resolved.`,
        type: 'resolved',
        user_id: '00000000-0000-0000-0000-000000000002', // Mock student ID
        user_role: 'student',
        related_doubt_id: doubt.id,
      });
      
      toast({
        title: "Doubt Resolved",
        description: "This doubt has been marked as resolved.",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to mark as resolved. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleRequestMoreInfo = async () => {
    try {
      // Notify student
      await addNotification({
        title: 'More Information Requested',
        message: `Faculty needs more information on your doubt: "${doubt.title}"`,
        type: 'info_request',
        user_id: '00000000-0000-0000-0000-000000000002', // Mock student ID
        user_role: 'student',
        related_doubt_id: doubt.id,
      });
      
      await addActivity('requested_info', doubt.title, doubt.id);
      
      toast({
        title: "Info Requested",
        description: "A notification has been sent to the student for clarification.",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to send request. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handlePinAnswer = async (responseId: string) => {
    // For now, just show toast - could add a 'pinned' field to responses table
    toast({
      title: "Answer Pinned",
      description: "This response has been pinned as the best answer.",
    });
  };

  const handleSaveCollabAnswer = async () => {
    if (!collabEditText.trim()) return;
    
    try {
      await updateDoubt(doubt.id, {
        collaborative_answer_content: collabEditText,
        collaborative_answer_updated_by: currentUser.name,
        collaborative_answer_updated_at: new Date().toISOString(),
      });
      
      setCollaborativeAnswer({
        content: collabEditText,
        lastUpdatedBy: currentUser.name,
        lastUpdatedAt: 'Just now',
      });
      setIsEditingCollab(false);
      
      toast({
        title: "Collaborative Answer Updated",
        description: "Your contribution has been saved.",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to save answer. Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-border bg-card">
        <Button variant="ghost" onClick={onBack} className="mb-4">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Queue
        </Button>
        
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30">
                {doubt.subject}
              </Badge>
              <Badge variant="outline">{doubt.category}</Badge>
              {isResolved && (
                <Badge className="bg-success text-success-foreground">
                  <CheckCircle2 className="w-3 h-3 mr-1" />
                  Resolved
                </Badge>
              )}
            </div>
            <h2 className="text-xl font-bold text-foreground mb-2">{doubt.title}</h2>
            <p className="text-muted-foreground">{doubt.description}</p>
          </div>
        </div>
        
        {/* Collaborative Community Answer */}
        <Card className="mt-4 bg-gradient-to-br from-primary/5 to-accent/10 border-primary/20">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Users className="w-5 h-5 text-primary" />
                <h3 className="text-lg font-semibold text-foreground">Collaborative Community Answer</h3>
                {collaborativeAnswer && (
                  <Badge className="bg-green-500 text-white hover:bg-green-600">
                    <CheckCircle2 className="w-3 h-3 mr-1" />
                    Verified by Faculty
                  </Badge>
                )}
              </div>
              {/* Edit/Save button - Faculty only */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setCollabEditText(collaborativeAnswer?.content || '');
                  setIsEditingCollab(!isEditingCollab);
                }}
                className="flex items-center space-x-1"
              >
                <Edit3 className="w-4 h-4" />
                <span>{isEditingCollab ? 'Cancel' : 'Edit Answer'}</span>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {isEditingCollab ? (
              <div className="space-y-3">
                <Textarea
                  value={collabEditText}
                  onChange={(e) => setCollabEditText(e.target.value)}
                  placeholder="Contribute to the community answer..."
                  className="min-h-[120px] bg-background"
                />
                <div className="flex justify-end">
                  <Button onClick={handleSaveCollabAnswer} size="sm">
                    Save Contribution
                  </Button>
                </div>
              </div>
            ) : collaborativeAnswer ? (
              <div>
                <p className="text-foreground mb-3">{collaborativeAnswer.content}</p>
                <p className="text-xs text-muted-foreground mb-3">
                  Last updated by {collaborativeAnswer.lastUpdatedBy} • {collaborativeAnswer.lastUpdatedAt}
                </p>
                <GenerativeAISummary
                  title={doubt.title}
                  description={doubt.description}
                  subject={doubt.subject}
                  category={doubt.category}
                  doubtId={doubt.id}
                  responses={mockFormatResponses.map(r => r.content)}
                />
              </div>
            ) : (
              <div>
                <p className="text-muted-foreground italic mb-2">
                  Be the first to summarize the solution...
                </p>
                <GenerativeAISummary
                  title={doubt.title}
                  description={doubt.description}
                  subject={doubt.subject}
                  category={doubt.category}
                  doubtId={doubt.id}
                  responses={mockFormatResponses.map(r => r.content)}
                />
              </div>
            )}
          </CardContent>
        </Card>
        
        <div className="flex items-center gap-4 mt-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <Avatar className="w-6 h-6">
              <AvatarFallback className={`text-xs ${doubt.isAnonymous ? 'bg-muted' : 'bg-primary text-primary-foreground'}`}>
                {doubt.isAnonymous ? 'WP' : doubt.studentAvatar}
              </AvatarFallback>
            </Avatar>
            <span>{doubt.isAnonymous ? 'Working Professional' : doubt.studentName}</span>
            {!doubt.isAnonymous && doubt.studentJobTitle && (
              <span>• {doubt.studentJobTitle}</span>
            )}
            {!doubt.isAnonymous && doubt.semester && (
              <span>• {doubt.semester}</span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Clock className="w-4 h-4" />
            <span>{doubt.timestamp}</span>
          </div>
        </div>
      </div>

      {/* Responses Section */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {responsesLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : mockFormatResponses.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <AlertCircle className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p>No responses yet. Be the first to help!</p>
          </div>
        ) : (
          mockFormatResponses.map((response) => (
            <Card 
              key={response.id}
              className={`${response.isFacultyVerified ? 'border-l-4 border-l-success' : ''}`}
            >
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <Avatar>
                      <AvatarFallback className={
                        response.responderType === 'teacher' 
                          ? 'bg-primary text-primary-foreground' 
                          : 'bg-muted'
                      }>
                        {response.responderAvatar}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">
                          {response.responderName}
                        </span>
                        {response.responderType === 'teacher' && (
                          <Badge variant="outline" className="text-xs bg-primary/10 text-primary">
                            Faculty
                          </Badge>
                        )}
                        {response.isFacultyVerified && (
                          <Badge className="bg-success text-success-foreground text-xs">
                            <ShieldCheck className="w-3 h-3 mr-1" />
                            Verified
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {response.responderJobTitle} • {response.timestamp}
                      </p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    {/* Edit Answer Button - only for faculty responses */}
                    {response.responderType === 'teacher' && (
                      <Button 
                        size="sm" 
                        variant={editingResponseId === response.id ? "default" : "outline"}
                        onClick={() => {
                          if (editingResponseId === response.id) {
                            setNewResponse("");
                            setEditingResponseId(null);
                          } else {
                            setNewResponse(response.content);
                            setEditingResponseId(response.id);
                          }
                        }}
                        className={editingResponseId === response.id 
                          ? "bg-primary text-primary-foreground" 
                          : "text-primary border-primary hover:bg-primary hover:text-primary-foreground"
                        }
                      >
                        <Edit3 className="w-4 h-4 mr-1" />
                        {editingResponseId === response.id ? 'Cancel Edit' : 'Edit Answer'}
                      </Button>
                    )}
                    {/* Pin Answer Button */}
                    <Button 
                      size="sm" 
                      variant="outline"
                      onClick={() => handlePinAnswer(response.id)}
                      className="text-primary border-primary hover:bg-primary hover:text-primary-foreground"
                    >
                      <Pin className="w-4 h-4 mr-1" />
                      Pin
                    </Button>
                    {/* Verify Button - only for non-verified peer responses */}
                    {response.responderType === 'peer' && !response.isFacultyVerified && (
                      <Button 
                        size="sm" 
                        variant="outline"
                        onClick={() => handleVerify(response.id)}
                        className="text-success border-success hover:bg-success hover:text-success-foreground"
                      >
                        <ShieldCheck className="w-4 h-4 mr-1" />
                        Verify
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-foreground">{response.content}</p>
                <div className="flex items-center gap-4 mt-3 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <ThumbsUp className="w-4 h-4" />
                    {response.helpfulCount} found helpful
                  </span>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Response Input */}
      <div className="p-4 border-t border-border bg-card">
        <Textarea
          placeholder="Write your response..."
          value={newResponse}
          onChange={(e) => setNewResponse(e.target.value)}
          className="mb-3 min-h-[100px]"
        />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button onClick={handleSubmitResponse} disabled={!newResponse.trim() || isSubmitting}>
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Send className="w-4 h-4 mr-2" />
              )}
              {editingResponseId ? 'Save Changes' : 'Submit Response'}
            </Button>
            {editingResponseId && (
              <Button 
                variant="outline" 
                onClick={() => {
                  setNewResponse("");
                  setEditingResponseId(null);
                }}
              >
                Cancel
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Floating Action Bar */}
      <div className="fixed bottom-20 left-1/2 -translate-x-1/2 bg-card border border-border rounded-full shadow-xl px-6 py-3 flex items-center gap-4 z-40">
        <Button 
          onClick={handleMarkResolved}
          disabled={isResolved}
          className="bg-success hover:bg-success/90 text-success-foreground"
        >
          <CheckCircle2 className="w-4 h-4 mr-2" />
          Mark Resolved
        </Button>
        <Button 
          variant="outline"
          onClick={handleRequestMoreInfo}
          className="border-warning text-warning hover:bg-warning hover:text-warning-foreground"
        >
          <AlertCircle className="w-4 h-4 mr-2" />
          Request More Info
        </Button>
      </div>
    </div>
  );
};

export default FacultyResponseView;
