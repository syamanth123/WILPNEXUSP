import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Progress } from '@/components/ui/progress';
import { 
  Calendar, 
  BookOpen, 
  LogOut, 
  Shield, 
  Eye, 
  Bell, 
  TrendingUp, 
  Award, 
  Target,
  Moon,
  Sun,
  Palette
} from 'lucide-react';
import { Doubt, currentUser } from '@/data/mockData';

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
  const [isAnonymousMode, setIsAnonymousMode] = useState(false);
  const [showActivity, setShowActivity] = useState(true);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [pushNotifications, setPushNotifications] = useState(true);
  const [darkMode, setDarkMode] = useState(false);

  const isFacultyOrTA = currentUser.role === 'faculty' || currentUser.role === 'ta' || currentUser.role === 'admin';

  // User data based on role
  const userData = isFacultyOrTA ? {
    name: 'Prof. Deepanshu',
    avatar: 'PD',
    email: 'deepanshu@bits.edu',
    jobTitle: 'Assistant Professor, Department of Management',
    joinDate: 'January 2020',
    class: 'Faculty',
    subjects: ['Management', 'Business Analytics', 'Operations Research']
  } : {
    name: 'Aryan',
    avatar: 'AR',
    email: 'aryan@wipro.com',
    jobTitle: 'Data Analyst at WIPRO',
    joinDate: 'September 2024',
    class: 'Working Professional',
    subjects: ['Mathematics', 'Physics', 'Chemistry']
  };

  // Career & Growth Stats
  const careerStats = isFacultyOrTA ? {
    doubtsResolved: 156,
    studentsMentored: 48,
    avgResponseTime: '2.3 hours',
    satisfactionRate: 94
  } : {
    doubtsAsked: 23,
    doubtsResolved: 18,
    helpfulAnswers: 12,
    learningStreak: 15
  };

  const growthData = isFacultyOrTA ? [
    { label: 'Teaching Effectiveness', value: 92, color: 'bg-primary' },
    { label: 'Student Engagement', value: 88, color: 'bg-accent' },
    { label: 'Response Quality', value: 95, color: 'bg-primary' },
  ] : [
    { label: 'Mathematics', value: 78, color: 'bg-primary' },
    { label: 'Physics', value: 65, color: 'bg-accent' },
    { label: 'Chemistry', value: 82, color: 'bg-primary' },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto p-6 space-y-6">
        {/* Profile Header */}
        <Card className="bg-card border-border">
          <CardContent className="pt-6">
            <div className="flex items-start space-x-4">
              <Avatar className="w-20 h-20">
                <AvatarFallback className="bg-primary text-primary-foreground text-2xl">
                  {userData.avatar}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <h1 className="text-2xl font-bold text-foreground mb-2">{userData.name}</h1>
                <p className="text-muted-foreground mb-1">{userData.jobTitle}</p>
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
                  {userData.subjects.map(subject => (
                    <Badge key={subject} variant="secondary">
                      {subject}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm">
                  Edit Profile
                </Button>
                {onLogout && (
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={onLogout} 
                    className="text-destructive border-destructive hover:bg-destructive hover:text-destructive-foreground"
                  >
                    <LogOut className="w-4 h-4 mr-2" />
                    Logout
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Career Tracking */}
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-foreground">
              <Target className="w-5 h-5 text-primary" />
              {isFacultyOrTA ? 'Teaching Stats' : 'Learning Stats'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {isFacultyOrTA ? (
                <>
                  <div className="text-center p-4 bg-muted rounded-lg">
                    <p className="text-3xl font-bold text-primary">{careerStats.doubtsResolved}</p>
                    <p className="text-sm text-muted-foreground">Doubts Resolved</p>
                  </div>
                  <div className="text-center p-4 bg-muted rounded-lg">
                    <p className="text-3xl font-bold text-primary">{careerStats.studentsMentored}</p>
                    <p className="text-sm text-muted-foreground">Students Mentored</p>
                  </div>
                  <div className="text-center p-4 bg-muted rounded-lg">
                    <p className="text-3xl font-bold text-primary">{careerStats.avgResponseTime}</p>
                    <p className="text-sm text-muted-foreground">Avg Response Time</p>
                  </div>
                  <div className="text-center p-4 bg-muted rounded-lg">
                    <p className="text-3xl font-bold text-primary">{careerStats.satisfactionRate}%</p>
                    <p className="text-sm text-muted-foreground">Satisfaction Rate</p>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-center p-4 bg-muted rounded-lg">
                    <p className="text-3xl font-bold text-primary">{careerStats.doubtsAsked}</p>
                    <p className="text-sm text-muted-foreground">Doubts Asked</p>
                  </div>
                  <div className="text-center p-4 bg-muted rounded-lg">
                    <p className="text-3xl font-bold text-primary">{careerStats.doubtsResolved}</p>
                    <p className="text-sm text-muted-foreground">Doubts Resolved</p>
                  </div>
                  <div className="text-center p-4 bg-muted rounded-lg">
                    <p className="text-3xl font-bold text-primary">{careerStats.helpfulAnswers}</p>
                    <p className="text-sm text-muted-foreground">Helpful Answers</p>
                  </div>
                  <div className="text-center p-4 bg-muted rounded-lg">
                    <p className="text-3xl font-bold text-primary">{careerStats.learningStreak} 🔥</p>
                    <p className="text-sm text-muted-foreground">Day Streak</p>
                  </div>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Growth Analytics */}
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-foreground">
              <TrendingUp className="w-5 h-5 text-primary" />
              {isFacultyOrTA ? 'Performance Analytics' : 'Subject Progress'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {growthData.map((item, index) => (
              <div key={index} className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-foreground">{item.label}</span>
                  <span className="text-muted-foreground">{item.value}%</span>
                </div>
                <Progress value={item.value} className="h-2" />
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Privacy Settings */}
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-foreground">
              <Shield className="w-5 h-5 text-primary" />
              Privacy Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Eye className="w-5 h-5 text-muted-foreground" />
                <div>
                  <Label htmlFor="anonymous-mode" className="text-foreground">Anonymous Mode</Label>
                  <p className="text-sm text-muted-foreground">Hide your identity when asking doubts</p>
                </div>
              </div>
              <Switch
                id="anonymous-mode"
                checked={isAnonymousMode}
                onCheckedChange={setIsAnonymousMode}
              />
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <TrendingUp className="w-5 h-5 text-muted-foreground" />
                <div>
                  <Label htmlFor="show-activity" className="text-foreground">Show Activity Status</Label>
                  <p className="text-sm text-muted-foreground">Let others see when you're online</p>
                </div>
              </div>
              <Switch
                id="show-activity"
                checked={showActivity}
                onCheckedChange={setShowActivity}
              />
            </div>
          </CardContent>
        </Card>

        {/* Notification Settings */}
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-foreground">
              <Bell className="w-5 h-5 text-primary" />
              Notification Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="email-notifications" className="text-foreground">Email Notifications</Label>
                <p className="text-sm text-muted-foreground">Receive updates via email</p>
              </div>
              <Switch
                id="email-notifications"
                checked={emailNotifications}
                onCheckedChange={setEmailNotifications}
              />
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="push-notifications" className="text-foreground">Push Notifications</Label>
                <p className="text-sm text-muted-foreground">Receive real-time push notifications</p>
              </div>
              <Switch
                id="push-notifications"
                checked={pushNotifications}
                onCheckedChange={setPushNotifications}
              />
            </div>
          </CardContent>
        </Card>

        {/* Appearance Settings */}
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-foreground">
              <Palette className="w-5 h-5 text-primary" />
              Appearance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {darkMode ? <Moon className="w-5 h-5 text-muted-foreground" /> : <Sun className="w-5 h-5 text-muted-foreground" />}
                <div>
                  <Label htmlFor="dark-mode" className="text-foreground">Dark Mode</Label>
                  <p className="text-sm text-muted-foreground">Toggle dark/light theme</p>
                </div>
              </div>
              <Switch
                id="dark-mode"
                checked={darkMode}
                onCheckedChange={setDarkMode}
              />
            </div>
          </CardContent>
        </Card>

        {/* Achievements */}
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-foreground">
              <Award className="w-5 h-5 text-primary" />
              Achievements
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center p-4 bg-muted rounded-lg">
                <div className="text-3xl mb-2">🎯</div>
                <p className="text-sm font-medium text-foreground">Quick Learner</p>
                <p className="text-xs text-muted-foreground">5 doubts resolved in a day</p>
              </div>
              <div className="text-center p-4 bg-muted rounded-lg">
                <div className="text-3xl mb-2">🌟</div>
                <p className="text-sm font-medium text-foreground">Rising Star</p>
                <p className="text-xs text-muted-foreground">10 helpful answers</p>
              </div>
              <div className="text-center p-4 bg-muted rounded-lg opacity-50">
                <div className="text-3xl mb-2">🏆</div>
                <p className="text-sm font-medium text-foreground">Champion</p>
                <p className="text-xs text-muted-foreground">Locked</p>
              </div>
              <div className="text-center p-4 bg-muted rounded-lg opacity-50">
                <div className="text-3xl mb-2">💎</div>
                <p className="text-sm font-medium text-foreground">Diamond</p>
                <p className="text-xs text-muted-foreground">Locked</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Profile;
