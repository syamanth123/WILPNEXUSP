import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { 
  User, 
  UserX,
  MessageCircleQuestion, 
  CheckCircle, 
  Clock, 
  TrendingUp, 
  Calendar,
  BookOpen,
  Award,
  Eye,
  EyeOff,
  Shield,
  Sun,
  Moon,
  Palette,
  Target,
  LineChart as LineChartIcon,
  LogOut
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';
import { mockDoubts, mockResponses, Doubt } from '@/data/mockData';

interface ProfileProps {
  onNavigate: (page: string) => void;
  onSelectDoubt: (doubt: Doubt) => void;
  onLogout?: () => void;
}

const Profile = ({ onNavigate, onSelectDoubt, onLogout }: ProfileProps) => {
  const [activeTab, setActiveTab] = useState('overview');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  
  // Career & Goals state
  const [targetGoal, setTargetGoal] = useState('');
  const [successMetric, setSuccessMetric] = useState('');
  const [expectationScore, setExpectationScore] = useState([7]);

  // Initialize dark mode from document class on mount
  useEffect(() => {
    const isDark = document.documentElement.classList.contains('dark');
    setIsDarkMode(isDark);
  }, []);

  // Handle dark mode toggle
  const handleDarkModeToggle = (checked: boolean) => {
    setIsDarkMode(checked);
    if (checked) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  };

  // Mock pulse check data (weekly feedback averages)
  const pulseCheckData = [
    { week: 'Week 1', expectation: expectationScore[0], pulse: 6 },
    { week: 'Week 2', expectation: expectationScore[0], pulse: 7 },
    { week: 'Week 3', expectation: expectationScore[0], pulse: 8 },
    { week: 'Week 4', expectation: expectationScore[0], pulse: 7 },
    { week: 'Week 5', expectation: expectationScore[0], pulse: 9 },
    { week: 'Week 6', expectation: expectationScore[0], pulse: 8 },
  ];

  // Calculate average pulse score
  const avgPulseScore = Math.round(pulseCheckData.reduce((acc, curr) => acc + curr.pulse, 0) / pulseCheckData.length);
  const valueGap = avgPulseScore - expectationScore[0];

  // Mock user data
  const userData = {
    name: 'Aryan',
    avatar: 'AR',
    email: 'aryan@wipro.com',
    jobTitle: 'Data Analyst at WIPRO',
    joinDate: 'September 2024',
    class: 'Working Professional',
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
                  {userData.subjects.map((subject) => (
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

        {/* Privacy & Visibility Section */}
        <Card className="mb-6 bg-card border-border">
          <CardHeader className="pb-4">
            <CardTitle className="text-foreground flex items-center gap-2">
              <Shield className="w-5 h-5" />
              Privacy & Visibility
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col md:flex-row gap-6">
              {/* Toggle Section */}
              <div className="flex-1">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center space-x-3">
                    {isAnonymous ? (
                      <EyeOff className="w-5 h-5 text-muted-foreground" />
                    ) : (
                      <Eye className="w-5 h-5 text-primary" />
                    )}
                    <Label htmlFor="anonymous-mode" className="text-base font-medium cursor-pointer">
                      Post Anonymously
                    </Label>
                  </div>
                  <Switch
                    id="anonymous-mode"
                    checked={isAnonymous}
                    onCheckedChange={setIsAnonymous}
                  />
                </div>
                
                {/* Helper Text */}
                <p className="text-sm text-muted-foreground mb-4">
                  {isAnonymous 
                    ? "Your identity is hidden from peers and faculty." 
                    : "Your identity is visible to peers and faculty."}
                </p>
                
                {/* Note */}
                <div className="bg-muted/50 rounded-lg p-3 border border-border">
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium">Note:</span> Enabling this will hide your name and company details on all future questions and answers.
                  </p>
                </div>
              </div>

              {/* Preview Card */}
              <div className="flex-1 max-w-xs">
                <p className="text-sm font-medium text-muted-foreground mb-3">Preview</p>
                <div className={`rounded-lg border p-4 transition-all duration-300 ${
                  isAnonymous 
                    ? 'bg-muted/30 border-muted' 
                    : 'bg-primary/5 border-primary/20'
                }`}>
                  <div className="flex items-center space-x-3">
                    <Avatar className="w-12 h-12">
                      <AvatarFallback className={`text-lg ${
                        isAnonymous 
                          ? 'bg-muted text-muted-foreground' 
                          : 'bg-primary text-primary-foreground'
                      }`}>
                        {isAnonymous ? <UserX className="w-5 h-5" /> : userData.avatar}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className={`font-medium ${
                        isAnonymous ? 'text-muted-foreground' : 'text-foreground'
                      }`}>
                        {isAnonymous ? 'Anonymous Student' : userData.name}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {isAnonymous ? 'Working Professional' : userData.jobTitle}
                      </p>
                    </div>
                  </div>
                </div>
                {isAnonymous && (
                  <div className="flex items-center gap-1 mt-2">
                    <Badge variant="secondary" className="text-xs bg-green-100 text-green-700 border-green-200">
                      <CheckCircle className="w-3 h-3 mr-1" />
                      Active
                    </Badge>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Appearance Section */}
        <Card className="mb-6 bg-card border-border">
          <CardHeader className="pb-4">
            <CardTitle className="text-foreground flex items-center gap-2">
              <Palette className="w-5 h-5" />
              Appearance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                {isDarkMode ? (
                  <Moon className="w-5 h-5 text-primary" />
                ) : (
                  <Sun className="w-5 h-5 text-warning" />
                )}
                <div>
                  <Label htmlFor="dark-mode" className="text-base font-medium cursor-pointer">
                    Dark Mode
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    {isDarkMode ? "Dark theme is enabled" : "Light theme is enabled"}
                  </p>
                </div>
              </div>
              <Switch
                id="dark-mode"
                checked={isDarkMode}
                onCheckedChange={handleDarkModeToggle}
              />
            </div>
          </CardContent>
        </Card>

        {/* Career & Goals Section */}
        <Card className="mb-6 bg-card border-border">
          <CardHeader className="pb-4">
            <CardTitle className="text-foreground flex items-center gap-2">
              <Target className="w-5 h-5" />
              Career & Goals
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Target Goal Dropdown */}
            <div className="space-y-2">
              <Label htmlFor="target-goal" className="text-sm font-medium">
                Target Goal
              </Label>
              <Select value={targetGoal} onValueChange={setTargetGoal}>
                <SelectTrigger id="target-goal" className="w-full">
                  <SelectValue placeholder="Select your goal" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="upskilling">Upskilling</SelectItem>
                  <SelectItem value="career-shift">Career Shift</SelectItem>
                  <SelectItem value="promotion">Promotion</SelectItem>
                  <SelectItem value="entrepreneurship">Entrepreneurship</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Success Metric Input */}
            <div className="space-y-2">
              <Label htmlFor="success-metric" className="text-sm font-medium">
                Success Metric
              </Label>
              <Input
                id="success-metric"
                placeholder="e.g., 'I want to solve the Supply Chain bottleneck at my plant'"
                value={successMetric}
                onChange={(e) => setSuccessMetric(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Describe what success looks like for you after completing this program
              </p>
            </div>

            {/* Expectation Score Slider */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium">
                  Expectation Score
                </Label>
                <span className="text-sm font-semibold text-primary">
                  {expectationScore[0]}/10
                </span>
              </div>
              <Slider
                value={expectationScore}
                onValueChange={setExpectationScore}
                min={1}
                max={10}
                step={1}
                className="w-full"
              />
              <p className="text-xs text-muted-foreground">
                How relevant do you expect this course to be for your career goals?
              </p>
            </div>

            {/* Save Button */}
            <Button className="w-full sm:w-auto">
              Save Career Goals
            </Button>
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
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="growth-tracker">My Growth Tracker</TabsTrigger>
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

          {/* Growth Tracker Tab */}
          <TabsContent value="growth-tracker" className="mt-6">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground flex items-center gap-2">
                  <LineChartIcon className="w-5 h-5" />
                  Relevance & Impact
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Track how your actual experience compares to your expectations
                </p>
              </CardHeader>
              <CardContent>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={pulseCheckData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis 
                        dataKey="week" 
                        tick={{ fill: 'hsl(var(--muted-foreground))' }}
                        axisLine={{ stroke: 'hsl(var(--border))' }}
                      />
                      <YAxis 
                        domain={[0, 10]} 
                        tick={{ fill: 'hsl(var(--muted-foreground))' }}
                        axisLine={{ stroke: 'hsl(var(--border))' }}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: 'hsl(var(--card))', 
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px',
                          color: 'hsl(var(--foreground))'
                        }}
                      />
                      <Legend />
                      <ReferenceLine 
                        y={expectationScore[0]} 
                        stroke="hsl(var(--muted-foreground))" 
                        strokeDasharray="5 5" 
                        label={{ 
                          value: `Expectation: ${expectationScore[0]}`, 
                          fill: 'hsl(var(--muted-foreground))',
                          fontSize: 12
                        }} 
                      />
                      <Line 
                        type="monotone" 
                        dataKey="expectation" 
                        stroke="hsl(var(--muted-foreground))" 
                        strokeDasharray="5 5"
                        strokeWidth={2}
                        dot={false}
                        name="Expectation Score"
                      />
                      <Line 
                        type="monotone" 
                        dataKey="pulse" 
                        stroke="hsl(var(--primary))" 
                        strokeWidth={3}
                        dot={{ fill: 'hsl(var(--primary))', strokeWidth: 2 }}
                        activeDot={{ r: 6, fill: 'hsl(var(--primary))' }}
                        name="Pulse Check Score"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {/* Value Gap Insight */}
                <div className={`mt-6 p-4 rounded-lg border ${
                  valueGap >= 0 
                    ? 'bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-800' 
                    : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800'
                }`}>
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                      valueGap >= 0 
                        ? 'bg-green-100 dark:bg-green-900' 
                        : 'bg-red-100 dark:bg-red-900'
                    }`}>
                      <TrendingUp className={`w-5 h-5 ${
                        valueGap >= 0 
                          ? 'text-green-600 dark:text-green-400' 
                          : 'text-red-600 dark:text-red-400'
                      }`} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        Current Value Gap: <span className={valueGap >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}>
                          {valueGap >= 0 ? '+' : ''}{valueGap}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {valueGap >= 0 
                          ? 'The program is exceeding your expectations!' 
                          : 'The program is below your expectations. Consider providing feedback.'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Legend Explanation */}
                <div className="mt-4 grid grid-cols-2 gap-4">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-0.5 bg-muted-foreground" style={{ borderStyle: 'dashed' }}></div>
                    <span className="text-xs text-muted-foreground">Expectation Score (Pre-set baseline)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-0.5 bg-primary"></div>
                    <span className="text-xs text-muted-foreground">Pulse Check (Weekly feedback average)</span>
                  </div>
                </div>
              </CardContent>
            </Card>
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