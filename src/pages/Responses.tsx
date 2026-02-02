import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, ThumbsUp, CheckCircle2, MessageCircle, Send, Bot, Award, ShieldCheck, Edit3, Users, Loader2 } from 'lucide-react';
import { Doubt, Response as MockResponse, currentUser } from '@/data/mockData';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import GenerativeAISummary from '@/components/GenerativeAISummary';
import { useResponses, toMockResponseFormat } from '@/hooks/useResponses';
import { useDoubts } from '@/hooks/useDoubts';

interface ResponsesProps {
  doubt: Doubt | null;
  onNavigate: (page: string) => void;
}

const Responses = ({ doubt, onNavigate }: ResponsesProps) => {
  const [newResponse, setNewResponse] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [collaborativeAnswer, setCollaborativeAnswer] = useState(doubt?.collaborativeAnswer || null);
  const [isEditingCollab, setIsEditingCollab] = useState(false);
  const [collabEditText, setCollabEditText] = useState(collaborativeAnswer?.content || '');
  const { toast } = useToast();
  
  // Use real-time responses from database
  const { responses: dbResponses, loading: responsesLoading, addResponse, toggleHelpful, verifyResponse, updateResponse } = useResponses(doubt?.id);
  const { updateDoubt } = useDoubts();
  
  // Convert to mock format for compatibility
  const responses = dbResponses.map(toMockResponseFormat);

  if (!doubt) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground mb-4">No doubt selected</p>
          <Button onClick={() => onNavigate('home')}>
            Go to Home
          </Button>
        </div>
      </div>
    );
  }

  const handleHelpful = async (responseId: string) => {
    const response = dbResponses.find(r => r.id === responseId);
    if (response) {
      await toggleHelpful(responseId, response.helpful_count, response.is_helpful_clicked);
    }
  };

  const handleLike = async (responseId: string) => {
    const response = dbResponses.find(r => r.id === responseId);
    if (response) {
      const newLikes = response.is_liked ? response.likes - 1 : response.likes + 1;
      await updateResponse(responseId, { likes: newLikes, is_liked: !response.is_liked });
    }
  };

  const handleVerify = async (responseId: string) => {
    await verifyResponse(responseId);
    toast({
      title: "Response Verified",
      description: "You have verified this response as faculty.",
    });
  };

  const handleMarkResolved = async (responseId: string) => {
    const response = dbResponses.find(r => r.id === responseId);
    if (response) {
      await updateResponse(responseId, { is_resolved: !response.is_resolved });
      toast({
        title: "Response marked as resolved",
        description: "This response has been marked as the solution to your doubt.",
      });
    }
  };

  const handleSubmitResponse = async () => {
    if (!newResponse.trim()) return;

    setIsSubmitting(true);
    try {
      await addResponse({
        doubt_id: doubt.id,
        content: newResponse,
        responder_name: currentUser.name,
        responder_job_title: currentUser.jobTitle,
        responder_industry: currentUser.industry,
        responder_type: currentUser.role === 'faculty' ? 'teacher' : 'peer',
        responder_avatar: currentUser.avatar,
      });

      // Update doubt status to 'answered' if it was unanswered
      if (doubt.status === 'unanswered') {
        await updateDoubt(doubt.id, { status: 'answered' });
      }

      setNewResponse('');
      
      toast({
        title: "Response submitted",
        description: "Your response has been added to help solve this doubt.",
      });
    } catch (error) {
      console.error('Error submitting response:', error);
      toast({
        title: "Error submitting response",
        description: "Please try again later.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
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
      console.error('Error saving collaborative answer:', error);
      toast({
        title: "Error saving answer",
        description: "Please try again later.",
        variant: "destructive",
      });
    }
  };

  const isFacultyResponder = (type: string) => {
    return type === 'teacher' || type === 'faculty';
  };

  const getAvatarClass = (type: string) => {
    if (isFacultyResponder(type)) {
      return 'bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-300';
    }
    if (type === 'ai') {
      return 'bg-primary text-primary-foreground';
    }
    return 'bg-secondary text-secondary-foreground';
  };

  const canVerify = currentUser.role === 'faculty' || currentUser.role === 'admin';

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto p-6">
        {/* Header */}
        <div className="flex items-center space-x-4 mb-6">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onNavigate('home')}
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Home
          </Button>
        </div>

        {/* Original Doubt */}
        <Card className="mb-6 bg-card border-border">
          <CardHeader>
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-3">
                <Avatar className="w-10 h-10">
                  <AvatarFallback className={cn(
                    doubt.isAnonymous ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground"
                  )}>
                    {doubt.isAnonymous ? 'WP' : doubt.studentAvatar}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <div className="flex items-center flex-wrap gap-x-1">
                    <p className="font-medium text-foreground">
                      {doubt.isAnonymous ? 'Working Professional' : doubt.studentName}
                    </p>
                    {!doubt.isAnonymous && doubt.studentJobTitle && (
                      <span className="text-sm text-muted-foreground">
                        • {doubt.studentJobTitle}
                      </span>
                    )}
                    {!doubt.isAnonymous && doubt.semester && (
                      <span className="text-sm text-muted-foreground">
                        • {doubt.semester}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">{doubt.timestamp}</p>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <Badge variant="outline">{doubt.subject}</Badge>
                <Badge variant="outline">{doubt.category}</Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <h1 className="text-xl font-bold text-foreground mb-3">{doubt.title}</h1>
            <p className="text-foreground mb-4">{doubt.description}</p>
            {doubt.imageUrl && (
              <img 
                src={doubt.imageUrl} 
                alt="Doubt attachment" 
                className="w-full max-w-md h-48 object-cover rounded-lg border border-border"
              />
            )}
          </CardContent>
        </Card>

        {/* Collaborative Community Answer - Zone A */}
        <Card className="mb-6 bg-gradient-to-br from-primary/5 to-accent/10 border-primary/20">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Users className="w-5 h-5 text-primary" />
                <h2 className="text-lg font-semibold text-foreground">Collaborative Community Answer</h2>
                {collaborativeAnswer && (
                  <Badge className="bg-green-500 text-white hover:bg-green-600">
                    <CheckCircle2 className="w-3 h-3 mr-1" />
                    Verified by Faculty
                  </Badge>
                )}
              </div>
              {/* Contribute/Edit button - visible to all */}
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
                <span>{isEditingCollab ? 'Cancel' : 'Contribute/Edit'}</span>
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
                <p className="text-xs text-muted-foreground">
                  Last updated by {collaborativeAnswer.lastUpdatedBy} • {collaborativeAnswer.lastUpdatedAt}
                </p>
                {/* Generative AI Summary */}
                <GenerativeAISummary
                  title={doubt.title}
                  description={doubt.description}
                  subject={doubt.subject}
                  category={doubt.category}
                  responses={responses.map(r => r.content)}
                />
              </div>
            ) : (
              <div>
                <p className="text-muted-foreground italic mb-2">
                  Be the first to summarize the solution...
                </p>
                {/* Generative AI Summary - even when no collaborative answer yet */}
                <GenerativeAISummary
                  title={doubt.title}
                  description={doubt.description}
                  subject={doubt.subject}
                  category={doubt.category}
                  responses={responses.map(r => r.content)}
                />
              </div>
            )}
          </CardContent>
        </Card>

        {/* Responses Section */}
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center">
            <MessageCircle className="w-5 h-5 mr-2" />
            Responses ({responses.length})
          </h2>

          <div className="space-y-4">
            {/* Faculty Responses - Pinned at top */}
            {responses
              .filter(r => isFacultyResponder(r.responderType))
              .map((response) => {
                const isTopAnswer = response.helpfulCount >= 5;
                
                return (
                  <Card 
                    key={response.id} 
                    className="border-l-4 border-l-yellow-400 bg-yellow-50 dark:bg-yellow-950/20 border-yellow-200 dark:border-yellow-800 transition-all relative"
                  >
                    {/* Resolved Badge - Top Right */}
                    {response.isResolved && (
                      <div className="absolute top-3 right-3">
                        <Badge className="bg-success text-success-foreground">
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          Resolved
                        </Badge>
                      </div>
                    )}
                    
                    <CardHeader className="pb-3">
                      <div className="flex items-start">
                        <div className="flex items-center space-x-3">
                          <Avatar className="w-8 h-8">
                            <AvatarFallback className={cn(
                              "text-xs",
                              getAvatarClass(response.responderType)
                            )}>
                              {response.responderAvatar}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="flex items-center flex-wrap gap-x-2 gap-y-1">
                              <div className="flex items-center gap-x-1">
                                <p className="font-medium text-foreground">{response.responderName}</p>
                                <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-400" />
                                <span className="text-xs text-muted-foreground">
                                  • {response.responderJobTitle}
                                </span>
                              </div>
                              {isTopAnswer && (
                                <Badge className="bg-amber-500 text-white hover:bg-amber-600 text-[10px] px-2 py-0.5 h-5">
                                  <Award className="w-2.5 h-2.5 mr-1" />
                                  Top Answer
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground">{response.timestamp}</p>
                          </div>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <p className="text-foreground mb-4">{response.content}</p>
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleHelpful(response.id)}
                            className={cn(
                              "flex items-center space-x-1",
                              response.isHelpfulClicked && "text-amber-600 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30"
                            )}
                          >
                            <ThumbsUp className={cn(
                              "w-4 h-4",
                              response.isHelpfulClicked && "fill-current"
                            )} />
                            <span>Helpful ({response.helpfulCount})</span>
                          </Button>
                          
                          {response.responderName !== currentUser.name && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleMarkResolved(response.id)}
                              className={cn(
                                "flex items-center space-x-1",
                                response.isResolved && "text-success"
                              )}
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>{response.isResolved ? 'Resolved' : 'Mark as Resolved'}</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}

            {/* Student Responses - Sorted by Most Helpful */}
            {responses
              .filter(r => !isFacultyResponder(r.responderType))
              .sort((a, b) => b.helpfulCount - a.helpfulCount)
              .map((response) => {
                const isTopAnswer = response.helpfulCount >= 5;
                
                return (
                  <Card 
                    key={response.id} 
                    className={cn(
                      "border-border transition-all relative",
                      isTopAnswer && "bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800"
                    )}
                  >
                    {/* Resolved Badge - Top Right */}
                    {response.isResolved && (
                      <div className="absolute top-3 right-3">
                        <Badge className="bg-success text-success-foreground">
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          Resolved
                        </Badge>
                      </div>
                    )}
                    
                    <CardHeader className="pb-3">
                      <div className="flex items-start">
                        <div className="flex items-center space-x-3">
                          <Avatar className="w-8 h-8">
                            <AvatarFallback className={cn(
                              "text-xs",
                              getAvatarClass(response.responderType)
                            )}>
                              {response.responderAvatar}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="flex items-center flex-wrap gap-x-2 gap-y-1">
                              <div className="flex items-center gap-x-1">
                                <p className="font-medium text-foreground">{response.responderName}</p>
                                <span className="text-xs text-muted-foreground">
                                  • {response.responderJobTitle}
                                </span>
                              </div>
                              {isTopAnswer && (
                                <Badge className="bg-amber-500 text-white hover:bg-amber-600 text-[10px] px-2 py-0.5 h-5">
                                  <Award className="w-2.5 h-2.5 mr-1" />
                                  Top Answer
                                </Badge>
                              )}
                              {response.responderType === 'ai' && (
                                <Badge variant="secondary" className="bg-primary text-primary-foreground text-xs">
                                  <Bot className="w-3 h-3 mr-1" />
                                  AI
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground">{response.timestamp}</p>
                          </div>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <p className="text-foreground mb-4">{response.content}</p>
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleHelpful(response.id)}
                            className={cn(
                              "flex items-center space-x-1",
                              response.isHelpfulClicked && "text-amber-600 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30"
                            )}
                          >
                            <ThumbsUp className={cn(
                              "w-4 h-4",
                              response.isHelpfulClicked && "fill-current"
                            )} />
                            <span>Helpful ({response.helpfulCount})</span>
                          </Button>
                          
                          {response.responderName !== currentUser.name && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleMarkResolved(response.id)}
                              className={cn(
                                "flex items-center space-x-1",
                                response.isResolved && "text-success"
                              )}
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>{response.isResolved ? 'Resolved' : 'Mark as Resolved'}</span>
                            </Button>
                          )}

                          {canVerify && !response.isFacultyVerified && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleVerify(response.id)}
                              className="flex items-center space-x-1 border-green-500 text-green-600 hover:bg-green-50 dark:hover:bg-green-950/30"
                            >
                              <ShieldCheck className="w-4 h-4" />
                              <span>Verify</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}

            {responses.length === 0 && (
              <Card className="bg-card border-border">
                <CardContent className="text-center py-8">
                  <MessageCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground mb-2">No responses yet</p>
                  <p className="text-sm text-muted-foreground">Be the first to help solve this doubt!</p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        {/* Add Response */}
        <Card className="bg-card border-border">
          <CardHeader>
            <h3 className="font-semibold text-foreground">Add Your Response</h3>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <Textarea
                placeholder="Write your response to help solve this doubt..."
                value={newResponse}
                onChange={(e) => setNewResponse(e.target.value)}
                className="min-h-[100px] bg-background border-border"
              />
              <div className="flex justify-between items-center">
                <p className="text-xs text-muted-foreground">
                  Help your fellow students by providing clear, helpful explanations.
                </p>
                <Button 
                  onClick={handleSubmitResponse}
                  disabled={!newResponse.trim() || isSubmitting}
                  className="bg-primary hover:bg-primary-hover"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 mr-2" />
                  )}
                  {isSubmitting ? 'Submitting...' : 'Submit Response'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Responses;
