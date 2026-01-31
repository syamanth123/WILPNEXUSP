import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Calendar, 
  BookOpen, 
  MessageCircleQuestion,
  CheckCircle2,
  TrendingUp,
  Award,
  Users,
  LogOut
} from 'lucide-react';
import { Doubt, currentUser, mockDoubts } from '@/data/mockData';

interface ProfileProps {
  onNavigate: (page: string) => void;
  onSelectDoubt: (doubt: Doubt) => void;
  onLogout?: () => void;
}

const Profile = ({
  onNavigate,
  onSelectDoubt,
  onLogout
}: ProfileProps) => {
  const [activeTab, setActiveTab] = useState('overview');

  const isFacultyOrTA = currentUser.role === 'faculty' || currentUser.role === 'ta' || currentUser.role === 'admin';

  // User data based on role
  const userData = isFacultyOrTA ? {
    name: 'Prof. Deepanshu',
    avatar: 'PD',
    email: 'deepanshu@bits.edu',
    joinDate: 'January 2020',
    class: 'Faculty',
    subjects: ['Management', 'Business Analytics', 'Operations Research']
  } : {
    name: 'Aryan',
    avatar: 'AR',
    email: 'aryan@wipro.com',
    joinDate: 'September 2024',
    class: 'Working Professional',
    subjects: ['Mathematics', 'Physics', 'Chemistry']
  };

  // Stats based on role
  const stats = isFacultyOrTA ? [
    { icon: MessageCircleQuestion, label: 'Doubts Resolved', value: 156, color: 'text-primary' },
    { icon: Users, label: 'Students Mentored', value: 48, color: 'text-green-500' },
    { icon: TrendingUp, label: 'Responses Given', value: 234, color: 'text-purple-500' },
    { icon: Award, label: 'Verified Answers', value: 89, color: 'text-amber-500' },
  ] : [
    { icon: MessageCircleQuestion, label: 'Doubts Asked', value: 3, color: 'text-primary' },
    { icon: CheckCircle2, label: 'Resolved', value: 1, color: 'text-green-500' },
    { icon: TrendingUp, label: 'Responses Given', value: 2, color: 'text-purple-500' },
    { icon: Award, label: 'Helpful Responses', value: 2, color: 'text-amber-500' },
  ];

  // Recent activity based on role
  const recentActivity = isFacultyOrTA ? [
    { icon: CheckCircle2, iconBg: 'bg-green-100', iconColor: 'text-green-600', text: 'Resolved doubt about "Integration by Parts"', time: '1 hour ago' },
    { icon: MessageCircleQuestion, iconBg: 'bg-primary/10', iconColor: 'text-primary', text: 'Responded to "Chemical Bonding Types"', time: '3 hours ago' },
    { icon: Award, iconBg: 'bg-amber-100', iconColor: 'text-amber-600', text: 'Verified answer for "Quadratic Equations"', time: '1 day ago' },
  ] : [
    { icon: MessageCircleQuestion, iconBg: 'bg-primary/10', iconColor: 'text-primary', text: 'Asked a doubt about "Understanding Quadratic Equations"', time: '2 hours ago' },
    { icon: CheckCircle2, iconBg: 'bg-green-100', iconColor: 'text-green-600', text: 'Marked response as resolved for "Photosynthesis Process"', time: '1 day ago' },
    { icon: TrendingUp, iconBg: 'bg-purple-100', iconColor: 'text-purple-600', text: 'Received 5 likes on your response', time: '2 days ago' },
  ];

  // Achievements based on role
  const achievements = isFacultyOrTA ? [
    { icon: Award, iconBg: 'bg-amber-100', iconColor: 'text-amber-600', title: 'Top Mentor', description: 'Helped 50+ students' },
    { icon: CheckCircle2, iconBg: 'bg-green-100', iconColor: 'text-green-600', title: 'Quick Responder', description: 'Avg response < 2 hours' },
    { icon: Users, iconBg: 'bg-primary/10', iconColor: 'text-primary', title: 'Community Builder', description: 'Mentored 25+ students', opacity: true },
  ] : [
    { icon: Award, iconBg: 'bg-amber-100', iconColor: 'text-amber-600', title: 'First Doubt', description: 'Asked your first doubt' },
    { icon: Users, iconBg: 'bg-primary/10', iconColor: 'text-primary', title: 'Helpful Peer', description: 'Helped solve 5+ doubts' },
    { icon: CheckCircle2, iconBg: 'bg-green-100', iconColor: 'text-green-600', title: 'Problem Solver', description: 'Get 10 resolved doubts', opacity: true },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto p-6 space-y-6">
        {/* Profile Header Card */}
        <Card className="bg-card border-border">
          <CardContent className="pt-6">
            <div className="flex items-start gap-4">
              <Avatar className="w-16 h-16">
                <AvatarFallback className="bg-primary text-primary-foreground text-xl font-semibold">
                  {userData.avatar}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <h1 className="text-2xl font-bold text-foreground">{userData.name}</h1>
                <p className="text-muted-foreground text-sm mb-2">{userData.email}</p>
                <div className="flex items-center gap-4 text-sm text-muted-foreground mb-3">
                  <div className="flex items-center gap-1">
                    <Calendar className="w-4 h-4" />
                    <span>Joined {userData.joinDate}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <BookOpen className="w-4 h-4" />
                    <span>{userData.class}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {userData.subjects.map(subject => (
                    <Badge key={subject} className="bg-primary text-primary-foreground hover:bg-primary/90">
                      {subject}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Button variant="outline" size="sm">
                  Edit Profile
                </Button>
                {onLogout && (
                  <Button variant="destructive" size="sm" onClick={onLogout}>
                    <LogOut className="w-4 h-4 mr-1" />
                    Logout
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Stats Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {stats.map((stat, index) => {
            const Icon = stat.icon;
            return (
              <Card key={index} className="bg-card border-border">
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Icon className={`w-4 h-4 ${stat.color}`} />
                    <span className="text-sm text-muted-foreground">{stat.label}</span>
                  </div>
                  <p className="text-3xl font-bold text-foreground">{stat.value}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="w-full grid grid-cols-3 bg-muted">
            <TabsTrigger value="overview" className="data-[state=active]:bg-background">Overview</TabsTrigger>
            <TabsTrigger value="my-doubts" className="data-[state=active]:bg-background">
              {isFacultyOrTA ? 'Resolved Doubts' : 'My Doubts'}
            </TabsTrigger>
            <TabsTrigger value="my-responses" className="data-[state=active]:bg-background">My Responses</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-6">
            {/* Two Column Layout */}
            <div className="grid md:grid-cols-2 gap-6">
              {/* Recent Activity */}
              <Card className="bg-card border-border">
                <CardContent className="pt-6">
                  <h3 className="text-lg font-semibold text-foreground mb-4">Recent Activity</h3>
                  <div className="space-y-4">
                    {recentActivity.map((activity, index) => {
                      const Icon = activity.icon;
                      return (
                        <div key={index} className="flex items-start gap-3">
                          <div className={`w-8 h-8 rounded-full ${activity.iconBg} flex items-center justify-center flex-shrink-0`}>
                            <Icon className={`w-4 h-4 ${activity.iconColor}`} />
                          </div>
                          <div>
                            <p className="text-sm text-foreground">{activity.text}</p>
                            <p className="text-xs text-muted-foreground">{activity.time}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* Achievements */}
              <Card className="bg-card border-border">
                <CardContent className="pt-6">
                  <h3 className="text-lg font-semibold text-foreground mb-4">Achievements</h3>
                  <div className="space-y-4">
                    {achievements.map((achievement, index) => {
                      const Icon = achievement.icon;
                      return (
                        <div 
                          key={index} 
                          className={`flex items-start gap-3 ${achievement.opacity ? 'opacity-50' : ''}`}
                        >
                          <div className={`w-8 h-8 rounded-full ${achievement.iconBg} flex items-center justify-center flex-shrink-0`}>
                            <Icon className={`w-4 h-4 ${achievement.iconColor}`} />
                          </div>
                          <div>
                            <p className="text-sm font-medium text-foreground">{achievement.title}</p>
                            <p className="text-xs text-muted-foreground">{achievement.description}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="my-doubts" className="mt-6">
            <Card className="bg-card border-border">
              <CardContent className="pt-6">
                <h3 className="text-lg font-semibold text-foreground mb-4">
                  {isFacultyOrTA ? 'Doubts You Resolved' : 'Your Doubts'}
                </h3>
                <div className="space-y-4">
                  {mockDoubts.slice(0, 3).map((doubt) => (
                    <div 
                      key={doubt.id} 
                      className="p-4 border border-border rounded-lg hover:bg-muted/50 cursor-pointer transition-colors"
                      onClick={() => onSelectDoubt(doubt)}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <h4 className="font-medium text-foreground">{doubt.title}</h4>
                          <p className="text-sm text-muted-foreground mt-1">{doubt.subject} • {doubt.topic}</p>
                        </div>
                        <Badge variant={doubt.status === 'resolved' ? 'default' : doubt.status === 'answered' ? 'secondary' : 'outline'}>
                          {doubt.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-2">{doubt.timestamp}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="my-responses" className="mt-6">
            <Card className="bg-card border-border">
              <CardContent className="pt-6">
                <h3 className="text-lg font-semibold text-foreground mb-4">Your Responses</h3>
                <div className="space-y-4">
                  {mockDoubts.slice(0, 2).map((doubt) => (
                    <div 
                      key={doubt.id} 
                      className="p-4 border border-border rounded-lg hover:bg-muted/50 cursor-pointer transition-colors"
                      onClick={() => onSelectDoubt(doubt)}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="text-sm text-muted-foreground">Responded to:</p>
                          <h4 className="font-medium text-foreground">{doubt.title}</h4>
                        </div>
                        <div className="flex items-center gap-1 text-sm text-muted-foreground">
                          <TrendingUp className="w-4 h-4" />
                          <span>5 likes</span>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground mt-2">{doubt.timestamp}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Profile;
