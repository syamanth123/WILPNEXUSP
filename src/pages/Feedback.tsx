import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MessageCircle, Star, Send, CheckCircle, Clock, AlertCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface FeedbackProps {
  onNavigate: (page: string) => void;
}

const Feedback = ({ onNavigate }: FeedbackProps) => {
  const [feedback, setFeedback] = useState('');
  const [category, setCategory] = useState('');
  const [rating, setRating] = useState(0);
  const [email, setEmail] = useState('');
  const { toast } = useToast();

  const [previousFeedback] = useState([
    {
      id: '1',
      category: 'Feature Request',
      subject: 'Dark mode toggle',
      status: 'Under Review',
      date: '2024-01-15',
      rating: 4
    },
    {
      id: '2',  
      category: 'Bug Report',
      subject: 'Image upload issue in doubt submission',
      status: 'Resolved',
      date: '2024-01-10',
      rating: 5
    },
    {
      id: '3',
      category: 'General',
      subject: 'Love the AI tutor feature!',
      status: 'Acknowledged',
      date: '2024-01-08',
      rating: 5
    }
  ]);

  const handleSubmit = () => {
    if (!feedback.trim() || !category || rating === 0) {
      toast({
        title: "Please fill all fields",
        description: "Make sure to provide feedback, select a category, and give a rating.",
        variant: "destructive",
      });
      return;
    }

    toast({
      title: "Feedback submitted!",
      description: "Thank you for your feedback. We'll review it and get back to you soon.",
    });

    setFeedback('');
    setCategory('');
    setRating(0);
    setEmail('');
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Resolved':
        return <CheckCircle className="w-4 h-4 text-success" />;
      case 'Under Review':
        return <Clock className="w-4 h-4 text-warning" />;
      case 'Acknowledged':
        return <AlertCircle className="w-4 h-4 text-primary" />;
      default:
        return <Clock className="w-4 h-4 text-muted-foreground" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Resolved':
        return 'bg-success/10 text-success border-success/20';
      case 'Under Review':
        return 'bg-warning/10 text-warning border-warning/20';
      case 'Acknowledged':
        return 'bg-primary/10 text-primary border-primary/20';
      default:
        return 'bg-muted/10 text-muted-foreground border-muted/20';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-accent/5 to-secondary/10">
      <div className="max-w-4xl mx-auto p-6">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center space-x-3 mb-2">
            <div className="w-12 h-12 bg-gradient-to-br from-primary to-secondary rounded-xl flex items-center justify-center">
              <MessageCircle className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Feedback & Support</h1>
              <p className="text-muted-foreground">Help us improve WILP - Your voice matters!</p>
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Feedback Form */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Send className="w-5 h-5 text-primary" />
                <span>Submit Feedback</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium text-foreground mb-2 block">Category</label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select feedback category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bug">Bug Report</SelectItem>
                    <SelectItem value="feature">Feature Request</SelectItem>
                    <SelectItem value="improvement">Improvement Suggestion</SelectItem>
                    <SelectItem value="general">General Feedback</SelectItem>
                    <SelectItem value="support">Technical Support</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-sm font-medium text-foreground mb-2 block">Your Feedback</label>
                <Textarea
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Share your thoughts, suggestions, or report issues..."
                  className="min-h-[120px]"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-foreground mb-2 block">Overall Rating</label>
                <div className="flex items-center space-x-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Button
                      key={star}
                      variant="ghost"
                      size="sm"
                      className="p-1 hover:bg-transparent"
                      onClick={() => setRating(star)}
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= rating
                            ? 'fill-yellow-400 text-yellow-400'
                            : 'text-muted-foreground'
                        }`}
                      />
                    </Button>
                  ))}
                  <span className="ml-2 text-sm text-muted-foreground">
                    {rating > 0 ? `${rating}/5` : 'Rate your experience'}
                  </span>
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-foreground mb-2 block">
                  Email (Optional)
                </label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your.email@example.com"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  We'll only use this to follow up on your feedback
                </p>
              </div>

              <Button onClick={handleSubmit} className="w-full bg-primary hover:bg-primary/90">
                <Send className="w-4 h-4 mr-2" />
                Submit Feedback
              </Button>
            </CardContent>
          </Card>

          {/* Previous Feedback */}
          <Card>
            <CardHeader>
              <CardTitle>Your Previous Feedback</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {previousFeedback.map((item) => (
                  <div key={item.id} className="border border-border rounded-lg p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1">
                        <h4 className="font-medium text-foreground">{item.subject}</h4>
                        <p className="text-xs text-muted-foreground">{item.date}</p>
                      </div>
                      <Badge variant="outline" className={getStatusColor(item.status)}>
                        <div className="flex items-center space-x-1">
                          {getStatusIcon(item.status)}
                          <span className="text-xs">{item.status}</span>
                        </div>
                      </Badge>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <Badge variant="secondary" className="text-xs">
                        {item.category}
                      </Badge>
                      <div className="flex items-center space-x-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`w-3 h-3 ${
                              star <= item.rating
                                ? 'fill-yellow-400 text-yellow-400'
                                : 'text-muted-foreground'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Need Quick Help?</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
              <Button variant="outline" className="h-auto flex-col py-4" onClick={() => onNavigate('ai-chat')}>
                <MessageCircle className="w-6 h-6 mb-2 text-primary" />
                <span className="font-medium">Chat with AI Tutor</span>
                <span className="text-xs text-muted-foreground">Get instant help</span>
              </Button>
              <Button variant="outline" className="h-auto flex-col py-4" onClick={() => onNavigate('peer-groups')}>
                <MessageCircle className="w-6 h-6 mb-2 text-accent" />
                <span className="font-medium">Ask Peer Groups</span>
                <span className="text-xs text-muted-foreground">Community support</span>
              </Button>
              <Button variant="outline" className="h-auto flex-col py-4" onClick={() => onNavigate('ask')}>
                <MessageCircle className="w-6 h-6 mb-2 text-secondary" />
                <span className="font-medium">Submit New Doubt</span>
                <span className="text-xs text-muted-foreground">Expert guidance</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Feedback;