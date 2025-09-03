import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  User, 
  MessageCircleQuestion, 
  CheckCircle, 
  Clock, 
  TrendingUp, 
  Calendar,
  BookOpen,
  Award
} from 'lucide-react';
import { mockDoubts, mockResponses, Doubt } from '@/data/mockData';

interface ProfileProps {
  onNavigate: (page: string) => void;
  onSelectDoubt: (doubt: Doubt) => void;
}

const Profile = ({ onNavigate, onSelectDoubt }: ProfileProps) => {
  const [activeTab, setActiveTab] = useState('overview');

  // Mock user data
  const userData = {
    name: 'Alex Johnson',
    avatar: 'AJ',
    email: 'alex.johnson@student.edu',
    joinDate: 'September 2024',
    class: 'Grade 12',
    subjects: ['Mathematics', 'Physics', 'Chemistry'],
  };

  // Filter data for current user (mock)
  const userDoubts = mockDoubts.slice(0, 3); // Simulate user's doubts
  const userResponses = mockResponses.slice(0, 2); // Simulate user's responses

  const stats = {
    totalDoubts: userDoubts.length,
    resolvedDoubts: userDoubts.filter(d => d.status === 'resolved').length,
    totalResponses: userResponses.length,
    helpfulResponses: userResponses.filter(r => r.likes > 5).length,
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-6xl mx-auto p-6">
        {/* Profile Header */}
        <Card className="mb-6 bg-card border-border">
          <CardContent className="pt-6">
            <div className="flex items-start space-x-4">
              <Avatar className="w-20 h-20">
                <AvatarFallback className="bg-primary text-primary-foreground text-2xl">
                  {userData.avatar}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <h1 className="text-2xl font-bold text-foreground mb-2">{userData.name}</h1>
                <p className="text-muted-foreground mb-2">{userData.email}</p>
                <div className="flex items-center space-x-4 text-sm text-muted-foreground mb-4">
                  <div className="flex items-center space-x-1">
                    <Calendar className="w-4 h-4" />
                    <span>Joined {userData.joinDate}</span>
                  </div>
                  <div className="flex items-center space-x-1">
                    <BookOpen className="w-4 h-4" />
                    <span>{userData.class}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {userData.subjects.map((subject) => (
                    <Badge key={subject} variant="secondary">
                      {subject}
                    </Badge>
                  ))}
                </div>
              </div>
              <Button variant="outline" size="sm">
                Edit Profile
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <Card className="bg-card border-border">
            <CardContent className="pt-4">
              <div className="flex items-center space-x-2">
                <MessageCircleQuestion className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium text-muted-foreground">Doubts Asked</span>
              </div>
              <p className="text-2xl font-bold text-foreground mt-1">{stats.totalDoubts}</p>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardContent className="pt-4">
              <div className="flex items-center space-x-2">
                <CheckCircle className="w-4 h-4 text-success" />
                <span className="text-sm font-medium text-muted-foreground">Resolved</span>
              </div>
              <p className="text-2xl font-bold text-foreground mt-1">{stats.resolvedDoubts}</p>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardContent className="pt-4">
              <div className="flex items-center space-x-2">
                <TrendingUp className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium text-muted-foreground">Responses Given</span>
              </div>
              <p className="text-2xl font-bold text-foreground mt-1">{stats.totalResponses}</p>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardContent className="pt-4">
              <div className="flex items-center space-x-2">
                <Award className="w-4 h-4 text-warning" />
                <span className="text-sm font-medium text-muted-foreground">Helpful Responses</span>
              </div>
              <p className="text-2xl font-bold text-foreground mt-1">{stats.helpfulResponses}</p>
            </CardContent>
          </Card>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="my-doubts">My Doubts</TabsTrigger>
            <TabsTrigger value="my-responses">My Responses</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-6">
            <div className="grid gap-6 md:grid-cols-2">
              {/* Recent Activity */}
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-foreground">Recent Activity</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex items-start space-x-3">
                      <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center">
                        <MessageCircleQuestion className="w-4 h-4 text-primary-foreground" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm text-foreground">Asked a doubt about "Understanding Quadratic Equations"</p>
                        <p className="text-xs text-muted-foreground">2 hours ago</p>
                      </div>
                    </div>
                    <div className="flex items-start space-x-3">
                      <div className="w-8 h-8 bg-success rounded-full flex items-center justify-center">
                        <CheckCircle className="w-4 h-4 text-success-foreground" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm text-foreground">Marked response as resolved for "Photosynthesis Process"</p>
                        <p className="text-xs text-muted-foreground">1 day ago</p>
                      </div>
                    </div>
                    <div className="flex items-start space-x-3">
                      <div className="w-8 h-8 bg-secondary rounded-full flex items-center justify-center">
                        <TrendingUp className="w-4 h-4 text-secondary-foreground" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm text-foreground">Received 5 likes on your response</p>
                        <p className="text-xs text-muted-foreground">2 days ago</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Achievements */}
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-foreground">Achievements</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 bg-warning rounded-full flex items-center justify-center">
                        <Award className="w-4 h-4 text-warning-foreground" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">First Doubt</p>
                        <p className="text-xs text-muted-foreground">Asked your first doubt</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center">
                        <User className="w-4 h-4 text-primary-foreground" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">Helpful Peer</p>
                        <p className="text-xs text-muted-foreground">Helped solve 5+ doubts</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-3 opacity-50">
                      <div className="w-8 h-8 bg-success rounded-full flex items-center justify-center">
                        <CheckCircle className="w-4 h-4 text-success-foreground" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">Problem Solver</p>
                        <p className="text-xs text-muted-foreground">Get 10 resolved doubts</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="my-doubts" className="mt-6">
            <div className="space-y-4">
              {userDoubts.map((doubt) => (
                <Card 
                  key={doubt.id} 
                  className="cursor-pointer hover:shadow-md transition-shadow duration-200 bg-card border-border"
                  onClick={() => onSelectDoubt(doubt)}
                >
                  <CardContent className="pt-4">
                    <div className="flex items-start justify-between mb-3">
                      <h3 className="font-semibold text-foreground">{doubt.title}</h3>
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
          </TabsContent>

          <TabsContent value="my-responses" className="mt-6">
            <div className="space-y-4">
              {userResponses.map((response) => {
                const relatedDoubt = mockDoubts.find(d => d.id === response.doubtId);
                return (
                  <Card key={response.id} className="bg-card border-border">
                    <CardContent className="pt-4">
                      <div className="mb-3">
                        <p className="text-sm text-muted-foreground mb-1">
                          Response to: <span className="font-medium text-foreground">{relatedDoubt?.title}</span>
                        </p>
                        <p className="text-xs text-muted-foreground">{response.timestamp}</p>
                      </div>
                      <p className="text-sm text-foreground mb-3">{response.content}</p>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <Badge variant="outline" className="text-xs">{relatedDoubt?.subject}</Badge>
                          {response.isResolved && (
                            <Badge className="bg-success text-success-foreground text-xs">
                              <CheckCircle className="w-3 h-3 mr-1" />
                              Marked as Solution
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center space-x-1 text-muted-foreground">
                          <TrendingUp className="w-4 h-4" />
                          <span className="text-sm">{response.likes} likes</span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Profile;