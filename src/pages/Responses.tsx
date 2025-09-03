import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, ThumbsUp, CheckCircle2, MessageCircle, Send, Bot, GraduationCap, User } from 'lucide-react';
import { Doubt, Response, mockResponses } from '@/data/mockData';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface ResponsesProps {
  doubt: Doubt | null;
  onNavigate: (page: string) => void;
}

const Responses = ({ doubt, onNavigate }: ResponsesProps) => {
  const [newResponse, setNewResponse] = useState('');
  const [responses, setResponses] = useState<Response[]>(
    mockResponses.filter(r => r.doubtId === doubt?.id)
  );
  const { toast } = useToast();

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

  const handleLike = (responseId: string) => {
    setResponses(prev => 
      prev.map(response => 
        response.id === responseId 
          ? { 
              ...response, 
              isLiked: !response.isLiked,
              likes: response.isLiked ? response.likes - 1 : response.likes + 1
            }
          : response
      )
    );
  };

  const handleMarkResolved = (responseId: string) => {
    setResponses(prev => 
      prev.map(response => 
        response.id === responseId 
          ? { ...response, isResolved: !response.isResolved }
          : { ...response, isResolved: false } // Only one can be resolved
      )
    );
    
    toast({
      title: "Response marked as resolved",
      description: "This response has been marked as the solution to your doubt.",
    });
  };

  const handleSubmitResponse = () => {
    if (!newResponse.trim()) return;

    const response: Response = {
      id: Date.now().toString(),
      doubtId: doubt.id,
      content: newResponse,
      responderName: 'You',
      responderType: 'peer',
      responderAvatar: 'YU',
      timestamp: 'Just now',
      likes: 0,
      isLiked: false,
      isResolved: false,
    };

    setResponses(prev => [...prev, response]);
    setNewResponse('');
    
    toast({
      title: "Response submitted",
      description: "Your response has been added to help solve this doubt.",
    });
  };

  const getResponderIcon = (type: string) => {
    switch (type) {
      case 'teacher':
        return <GraduationCap className="w-3 h-3" />;
      case 'ai':
        return <Bot className="w-3 h-3" />;
      case 'peer':
        return <User className="w-3 h-3" />;
      default:
        return null;
    }
  };

  const getResponderBadgeClass = (type: string) => {
    switch (type) {
      case 'teacher':
        return 'bg-success text-success-foreground';
      case 'ai':
        return 'bg-primary text-primary-foreground';
      case 'peer':
        return 'bg-secondary text-secondary-foreground';
      default:
        return 'bg-secondary text-secondary-foreground';
    }
  };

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
                  <AvatarFallback className="bg-primary text-primary-foreground">
                    {doubt.studentAvatar}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-medium text-foreground">{doubt.studentName}</p>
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

        {/* Responses Section */}
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center">
            <MessageCircle className="w-5 h-5 mr-2" />
            Responses ({responses.length})
          </h2>

          <div className="space-y-4">
            {responses.map((response) => (
              <Card key={response.id} className={cn(
                "bg-card border-border",
                response.isResolved && "ring-2 ring-success"
              )}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center space-x-3">
                      <Avatar className="w-8 h-8">
                        <AvatarFallback className={cn(
                          "text-xs",
                          getResponderBadgeClass(response.responderType)
                        )}>
                          {response.responderAvatar}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="flex items-center space-x-2">
                          <p className="font-medium text-foreground">{response.responderName}</p>
                          <Badge 
                            variant="secondary" 
                            className={cn("text-xs", getResponderBadgeClass(response.responderType))}
                          >
                            <div className="flex items-center space-x-1">
                              {getResponderIcon(response.responderType)}
                              <span className="capitalize">{response.responderType}</span>
                            </div>
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">{response.timestamp}</p>
                      </div>
                    </div>
                    {response.isResolved && (
                      <Badge className="bg-success text-success-foreground">
                        <CheckCircle2 className="w-3 h-3 mr-1" />
                        Resolved
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="pt-0">
                  <p className="text-foreground mb-4">{response.content}</p>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleLike(response.id)}
                        className={cn(
                          "flex items-center space-x-1",
                          response.isLiked && "text-primary"
                        )}
                      >
                        <ThumbsUp className={cn(
                          "w-4 h-4",
                          response.isLiked && "fill-current"
                        )} />
                        <span>{response.likes}</span>
                      </Button>
                      
                      {response.responderName !== 'You' && (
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
            ))}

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
                  disabled={!newResponse.trim()}
                  className="bg-primary hover:bg-primary-hover"
                >
                  <Send className="w-4 h-4 mr-2" />
                  Submit Response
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