import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
  Home, 
  MessageCircleQuestion, 
  History, 
  User, 
  Plus, 
  TrendingUp, 
  Clock, 
  CheckCircle, 
  MessageCircle,
  ThumbsUp,
  Send,
  ArrowLeft,
  Bot,
  GraduationCap,
  Calendar,
  BookOpen,
  Award
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

// Mock Data
interface Doubt {
  id: string;
  title: string;
  description: string;
  subject: string;
  topic: string;
  category: 'Concept' | 'Assignment' | 'Exam';
  studentName: string;
  studentAvatar: string;
  timestamp: string;
  status: 'unanswered' | 'answered' | 'resolved';
  responseCount: number;
  imageUrl?: string;
}

interface Response {
  id: string;
  doubtId: string;
  content: string;
  responderName: string;
  responderType: 'teacher' | 'peer' | 'ai';
  responderAvatar: string;
  timestamp: string;
  likes: number;
  isLiked: boolean;
  isResolved: boolean;
}

const mockDoubts: Doubt[] = [
  {
    id: '1',
    title: 'Understanding Quadratic Equations',
    description: 'I am having trouble understanding how to solve quadratic equations using the quadratic formula. Can someone explain the steps clearly?',
    subject: 'Mathematics',
    topic: 'Algebra',
    category: 'Concept',
    studentName: 'Sarah Johnson',
    studentAvatar: 'SJ',
    timestamp: '2 hours ago',
    status: 'answered',
    responseCount: 3,
  },
  {
    id: '2',
    title: 'Photosynthesis Process Confusion',
    description: 'What exactly happens during the light-dependent reactions of photosynthesis? I keep getting confused about the electron transport chain.',
    subject: 'Biology',
    topic: 'Plant Biology',
    category: 'Concept',
    studentName: 'Mike Chen',
    studentAvatar: 'MC',
    timestamp: '4 hours ago',
    status: 'resolved',
    responseCount: 2,
  },
  {
    id: '3',
    title: 'Essay Structure Help',
    description: 'I need help structuring my argumentative essay about climate change. What should be included in each paragraph?',
    subject: 'English',
    topic: 'Writing',
    category: 'Assignment',
    studentName: 'Emma Wilson',
    studentAvatar: 'EW',
    timestamp: '6 hours ago',
    status: 'answered',
    responseCount: 5,
  },
  {
    id: '4',
    title: 'Integration by Parts',
    description: 'Can someone walk me through integration by parts with a complex example? I understand the formula but struggle with application.',
    subject: 'Mathematics',
    topic: 'Calculus',
    category: 'Exam',
    studentName: 'David Rodriguez',
    studentAvatar: 'DR',
    timestamp: '1 day ago',
    status: 'unanswered',
    responseCount: 0,
  }
];

const mockResponses: Response[] = [
  {
    id: '1',
    doubtId: '1',
    content: 'The quadratic formula is x = (-b ± √(b²-4ac)) / 2a. Here\'s how to apply it step by step: 1) Identify a, b, and c from your equation in the form ax² + bx + c = 0. 2) Substitute these values into the formula. 3) Simplify under the square root first. 4) Calculate both the positive and negative solutions.',
    responderName: 'Prof. Anderson',
    responderType: 'teacher',
    responderAvatar: 'PA',
    timestamp: '1 hour ago',
    likes: 12,
    isLiked: false,
    isResolved: true,
  },
  {
    id: '2',
    doubtId: '1',
    content: 'I found it helpful to practice with simple examples first. Try solving x² - 5x + 6 = 0 using the quadratic formula. Here a=1, b=-5, c=6. Working through this step by step really helped me understand the process!',
    responderName: 'Alex Kumar',
    responderType: 'peer',
    responderAvatar: 'AK',
    timestamp: '30 minutes ago',
    likes: 8,
    isLiked: true,
    isResolved: false,
  }
];

const Index = () => {
  const [activeTab, setActiveTab] = useState('home');
  const [selectedDoubt, setSelectedDoubt] = useState<Doubt | null>(null);
  const [selectedSubject, setSelectedSubject] = useState('All Subjects');
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [selectedStatus, setSelectedStatus] = useState('All Status');
  const [newDoubtTitle, setNewDoubtTitle] = useState('');
  const [newDoubtDescription, setNewDoubtDescription] = useState('');
  const [newDoubtSubject, setNewDoubtSubject] = useState('');
  const [newDoubtCategory, setNewDoubtCategory] = useState('');
  const [newResponse, setNewResponse] = useState('');
  const [responses, setResponses] = useState<Response[]>(mockResponses);
  const { toast } = useToast();

  const subjects = ['All Subjects', 'Mathematics', 'Physics', 'Chemistry', 'Biology', 'English'];
  const categories = ['All Categories', 'Concept', 'Assignment', 'Exam'];
  const statuses = ['All Status', 'unanswered', 'answered', 'resolved'];

  const handleSelectDoubt = (doubt: Doubt) => {
    setSelectedDoubt(doubt);
    setActiveTab('responses');
  };

  const handleSubmitDoubt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDoubtTitle.trim() || !newDoubtDescription.trim() || !newDoubtSubject || !newDoubtCategory) {
      toast({
        title: "Missing information",
        description: "Please fill in all required fields.",
        variant: "destructive",
      });
      return;
    }

    toast({
      title: "Doubt submitted successfully!",
      description: "Your doubt has been posted and will be visible to teachers and peers.",
    });

    setNewDoubtTitle('');
    setNewDoubtDescription('');
    setNewDoubtSubject('');
    setNewDoubtCategory('');
    setTimeout(() => setActiveTab('home'), 1500);
  };

  const handleSubmitResponse = () => {
    if (!newResponse.trim()) return;

    const response: Response = {
      id: Date.now().toString(),
      doubtId: selectedDoubt!.id,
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

  const filteredDoubts = mockDoubts.filter((doubt) => {
    const subjectMatch = selectedSubject === 'All Subjects' || doubt.subject === selectedSubject;
    const categoryMatch = selectedCategory === 'All Categories' || doubt.category === selectedCategory;
    const statusMatch = selectedStatus === 'All Status' || doubt.status === selectedStatus;
    return subjectMatch && categoryMatch && statusMatch;
  });

  const renderNavigation = () => (
    <nav className="bg-card border-b border-border px-4 py-3">
      <div className="max-w-6xl mx-auto flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
            <span className="text-primary-foreground font-bold text-sm">DS</span>
          </div>
          <h1 className="text-xl font-bold text-foreground">DoubtSolver</h1>
        </div>
        
        <div className="flex items-center space-x-1">
          {[
            { id: 'home', label: 'Home', icon: Home },
            { id: 'ask', label: 'Ask', icon: MessageCircleQuestion },
            { id: 'history', label: 'History', icon: History },
            { id: 'profile', label: 'Profile', icon: User },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Button
                key={item.id}
                variant={activeTab === item.id ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setActiveTab(item.id)}
                className={activeTab === item.id ? "bg-primary text-primary-foreground" : ""}
              >
                <Icon className="w-4 h-4" />
                <span className="hidden sm:inline ml-2">{item.label}</span>
              </Button>
            );
          })}
        </div>
      </div>
    </nav>
  );

  const renderHome = () => (
    <div className="min-h-screen bg-background">
      {/* Filters */}
      <div className="bg-card border-b border-border p-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center gap-4">
          <Select value={selectedSubject} onValueChange={setSelectedSubject}>
            <SelectTrigger className="w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {subjects.map((subject) => (
                <SelectItem key={subject} value={subject}>{subject}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedCategory} onValueChange={setSelectedCategory}>
            <SelectTrigger className="w-[160px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {categories.map((category) => (
                <SelectItem key={category} value={category}>{category}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedStatus} onValueChange={setSelectedStatus}>
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statuses.map((status) => (
                <SelectItem key={status} value={status}>
                  {status === 'All Status' ? 'All Status' : status.charAt(0).toUpperCase() + status.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="max-w-6xl mx-auto p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Recent Doubts</h1>
            <p className="text-muted-foreground">Find answers to academic questions</p>
          </div>
          <Button onClick={() => setActiveTab('ask')} className="bg-primary hover:bg-primary-hover">
            <Plus className="w-4 h-4 mr-2" />
            Ask Doubt
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center space-x-2">
                <TrendingUp className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium text-muted-foreground">Total</span>
              </div>
              <p className="text-2xl font-bold text-foreground mt-1">{mockDoubts.length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center space-x-2">
                <Clock className="w-4 h-4 text-warning" />
                <span className="text-sm font-medium text-muted-foreground">Unanswered</span>
              </div>
              <p className="text-2xl font-bold text-foreground mt-1">
                {mockDoubts.filter(d => d.status === 'unanswered').length}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center space-x-2">
                <CheckCircle className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium text-muted-foreground">Answered</span>
              </div>
              <p className="text-2xl font-bold text-foreground mt-1">
                {mockDoubts.filter(d => d.status === 'answered').length}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center space-x-2">
                <CheckCircle className="w-4 h-4 text-success" />
                <span className="text-sm font-medium text-muted-foreground">Resolved</span>
              </div>
              <p className="text-2xl font-bold text-foreground mt-1">
                {mockDoubts.filter(d => d.status === 'resolved').length}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredDoubts.map((doubt) => (
            <Card 
              key={doubt.id}
              className="cursor-pointer hover:shadow-md transition-shadow duration-200"
              onClick={() => handleSelectDoubt(doubt)}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-3">
                    <Avatar className="w-8 h-8">
                      <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                        {doubt.studentAvatar}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">{doubt.studentName}</p>
                      <p className="text-xs text-muted-foreground">{doubt.timestamp}</p>
                    </div>
                  </div>
                  <Badge 
                    variant="secondary" 
                    className={
                      doubt.status === 'resolved' ? 'bg-success text-success-foreground' :
                      doubt.status === 'answered' ? 'bg-primary text-primary-foreground' :
                      'bg-warning text-warning-foreground'
                    }
                  >
                    {doubt.status.charAt(0).toUpperCase() + doubt.status.slice(1)}
                  </Badge>
                </div>
              </CardHeader>
              
              <CardContent className="pt-0">
                <h3 className="font-semibold mb-2">{doubt.title}</h3>
                <p className="text-sm text-muted-foreground mb-3 line-clamp-3">{doubt.description}</p>
                
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Badge variant="outline" className="text-xs">{doubt.subject}</Badge>
                    <Badge variant="outline" className="text-xs">{doubt.category}</Badge>
                  </div>
                  <div className="flex items-center space-x-1 text-muted-foreground">
                    <MessageCircle className="w-4 h-4" />
                    <span className="text-sm">{doubt.responseCount}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );

  const renderAskDoubt = () => (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto p-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-foreground mb-2">Ask a Doubt</h1>
          <p className="text-muted-foreground">Get help from teachers, peers, and AI assistants</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Describe Your Doubt</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmitDoubt} className="space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-medium">Title *</label>
                <Input
                  placeholder="e.g., Understanding Quadratic Equations"
                  value={newDoubtTitle}
                  onChange={(e) => setNewDoubtTitle(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Description *</label>
                <Textarea
                  placeholder="Provide detailed information about your doubt..."
                  value={newDoubtDescription}
                  onChange={(e) => setNewDoubtDescription(e.target.value)}
                  className="min-h-[120px]"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Subject *</label>
                  <Select value={newDoubtSubject} onValueChange={setNewDoubtSubject}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select subject" />
                    </SelectTrigger>
                    <SelectContent>
                      {subjects.filter(s => s !== 'All Subjects').map((subject) => (
                        <SelectItem key={subject} value={subject}>{subject}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Category *</label>
                  <Select value={newDoubtCategory} onValueChange={setNewDoubtCategory}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.filter(c => c !== 'All Categories').map((category) => (
                        <SelectItem key={category} value={category}>{category}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4">
                <Button type="button" variant="outline" onClick={() => setActiveTab('home')}>
                  Cancel
                </Button>
                <Button type="submit" className="bg-primary hover:bg-primary-hover">
                  <Send className="w-4 h-4 mr-2" />
                  Submit Doubt
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );

  const renderResponses = () => {
    if (!selectedDoubt) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center">
          <div className="text-center">
            <p className="text-muted-foreground mb-4">No doubt selected</p>
            <Button onClick={() => setActiveTab('home')}>Go to Home</Button>
          </div>
        </div>
      );
    }

    const doubtResponses = responses.filter(r => r.doubtId === selectedDoubt.id);

    return (
      <div className="min-h-screen bg-background">
        <div className="max-w-4xl mx-auto p-6">
          <div className="flex items-center space-x-4 mb-6">
            <Button variant="ghost" size="sm" onClick={() => setActiveTab('home')}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Home
            </Button>
          </div>

          {/* Original Doubt */}
          <Card className="mb-6">
            <CardHeader>
              <div className="flex items-start justify-between">
                <div className="flex items-center space-x-3">
                  <Avatar className="w-10 h-10">
                    <AvatarFallback className="bg-primary text-primary-foreground">
                      {selectedDoubt.studentAvatar}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-medium">{selectedDoubt.studentName}</p>
                    <p className="text-sm text-muted-foreground">{selectedDoubt.timestamp}</p>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  <Badge variant="outline">{selectedDoubt.subject}</Badge>
                  <Badge variant="outline">{selectedDoubt.category}</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <h1 className="text-xl font-bold mb-3">{selectedDoubt.title}</h1>
              <p className="text-foreground mb-4">{selectedDoubt.description}</p>
            </CardContent>
          </Card>

          {/* Responses */}
          <div className="mb-6">
            <h2 className="text-lg font-semibold mb-4 flex items-center">
              <MessageCircle className="w-5 h-5 mr-2" />
              Responses ({doubtResponses.length})
            </h2>
            <div className="space-y-4">
              {doubtResponses.map((response) => (
                <Card key={response.id}>
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center space-x-3">
                        <Avatar className="w-8 h-8">
                          <AvatarFallback className={
                            response.responderType === 'teacher' ? 'bg-success text-success-foreground' :
                            response.responderType === 'ai' ? 'bg-primary text-primary-foreground' :
                            'bg-secondary text-secondary-foreground'
                          }>
                            {response.responderAvatar}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="flex items-center space-x-2">
                            <p className="font-medium">{response.responderName}</p>
                            <Badge variant="secondary" className="text-xs">
                              {response.responderType === 'teacher' && <GraduationCap className="w-3 h-3 mr-1" />}
                              {response.responderType === 'ai' && <Bot className="w-3 h-3 mr-1" />}
                              {response.responderType === 'peer' && <User className="w-3 h-3 mr-1" />}
                              {response.responderType.charAt(0).toUpperCase() + response.responderType.slice(1)}
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">{response.timestamp}</p>
                        </div>
                      </div>
                      {response.isResolved && (
                        <Badge className="bg-success text-success-foreground">
                          <CheckCircle className="w-3 h-3 mr-1" />
                          Resolved
                        </Badge>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <p className="text-foreground mb-4">{response.content}</p>
                    <div className="flex items-center space-x-2">
                      <Button variant="ghost" size="sm" className="flex items-center space-x-1">
                        <ThumbsUp className={response.isLiked ? "w-4 h-4 fill-current text-primary" : "w-4 h-4"} />
                        <span>{response.likes}</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}

              {doubtResponses.length === 0 && (
                <Card>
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
          <Card>
            <CardHeader>
              <h3 className="font-semibold">Add Your Response</h3>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <Textarea
                  placeholder="Write your response to help solve this doubt..."
                  value={newResponse}
                  onChange={(e) => setNewResponse(e.target.value)}
                  className="min-h-[100px]"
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

  const renderProfile = () => (
    <div className="min-h-screen bg-background">
      <div className="max-w-6xl mx-auto p-6">
        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="flex items-start space-x-4">
              <Avatar className="w-20 h-20">
                <AvatarFallback className="bg-primary text-primary-foreground text-2xl">AJ</AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <h1 className="text-2xl font-bold mb-2">Alex Johnson</h1>
                <p className="text-muted-foreground mb-2">alex.johnson@student.edu</p>
                <div className="flex items-center space-x-4 text-sm text-muted-foreground mb-4">
                  <div className="flex items-center space-x-1">
                    <Calendar className="w-4 h-4" />
                    <span>Joined September 2024</span>
                  </div>
                  <div className="flex items-center space-x-1">
                    <BookOpen className="w-4 h-4" />
                    <span>Grade 12</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {['Mathematics', 'Physics', 'Chemistry'].map((subject) => (
                    <Badge key={subject} variant="secondary">{subject}</Badge>
                  ))}
                </div>
              </div>
              <Button variant="outline" size="sm">Edit Profile</Button>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center space-x-2">
                <MessageCircleQuestion className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium text-muted-foreground">Doubts Asked</span>
              </div>
              <p className="text-2xl font-bold mt-1">12</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center space-x-2">
                <CheckCircle className="w-4 h-4 text-success" />
                <span className="text-sm font-medium text-muted-foreground">Resolved</span>
              </div>
              <p className="text-2xl font-bold mt-1">8</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center space-x-2">
                <TrendingUp className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium text-muted-foreground">Responses Given</span>
              </div>
              <p className="text-2xl font-bold mt-1">25</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center space-x-2">
                <Award className="w-4 h-4 text-warning" />
                <span className="text-sm font-medium text-muted-foreground">Helpful Responses</span>
              </div>
              <p className="text-2xl font-bold mt-1">18</p>
            </CardContent>
          </Card>
        </div>

        {/* Recent Activity */}
        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {mockDoubts.slice(0, 3).map((doubt) => (
                <Card 
                  key={doubt.id} 
                  className="cursor-pointer hover:shadow-md transition-shadow duration-200"
                  onClick={() => handleSelectDoubt(doubt)}
                >
                  <CardContent className="pt-4">
                    <div className="flex items-start justify-between mb-3">
                      <h3 className="font-semibold">{doubt.title}</h3>
                      <Badge 
                        variant="secondary" 
                        className={doubt.status === 'resolved' ? 'bg-success text-success-foreground' : 
                                 doubt.status === 'answered' ? 'bg-primary text-primary-foreground' : 
                                 'bg-warning text-warning-foreground'}
                      >
                        {doubt.status === 'resolved' && <CheckCircle className="w-3 h-3 mr-1" />}
                        {doubt.status === 'unanswered' && <Clock className="w-3 h-3 mr-1" />}
                        {doubt.status === 'answered' && <MessageCircleQuestion className="w-3 h-3 mr-1" />}
                        {doubt.status.charAt(0).toUpperCase() + doubt.status.slice(1)}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                      {doubt.description}
                    </p>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <Badge variant="outline" className="text-xs">{doubt.subject}</Badge>
                        <Badge variant="outline" className="text-xs">{doubt.category}</Badge>
                      </div>
                      <div className="flex items-center space-x-1 text-muted-foreground">
                        <MessageCircleQuestion className="w-4 h-4" />
                        <span className="text-sm">{doubt.responseCount}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      {renderNavigation()}
      {activeTab === 'home' && renderHome()}
      {activeTab === 'ask' && renderAskDoubt()}
      {activeTab === 'responses' && renderResponses()}
      {activeTab === 'profile' && renderProfile()}
      {activeTab === 'history' && renderProfile()} {/* Reuse profile for history */}
    </div>
  );
};

export default Index;