import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Clock, 
  AlertTriangle, 
  Star,
  MessageCircle,
  Flag,
  Filter,
  BarChart3,
  CheckCircle,
  HelpCircle,
  BookmarkPlus,
  Eye,
  Reply
} from "lucide-react";
import Navigation from "@/components/Navigation";
import FacultyResponseView from "@/components/FacultyResponseView";
import FacultyAnalytics from "@/components/FacultyAnalytics";
import BulkActionsBar from "@/components/BulkActionsBar";
import { mockDoubts, Doubt, currentUser } from "@/data/mockData";
import { cn } from "@/lib/utils";

interface FacultyDashboardProps {
  onNavigate: (page: string) => void;
}

const FacultyDashboard = ({ onNavigate }: FacultyDashboardProps) => {
  const [activeSection, setActiveSection] = useState('dashboard');
  const [selectedDoubt, setSelectedDoubt] = useState<Doubt | null>(null);
  const [selectedDoubts, setSelectedDoubts] = useState<Set<string>>(new Set());
  const [doubtsData, setDoubtsData] = useState(mockDoubts);
  const [activeTab, setActiveTab] = useState('faculty-dashboard');

  // Check access control
  if (currentUser.role !== 'faculty' && currentUser.role !== 'admin' && currentUser.role !== 'ta') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Card className="max-w-md">
          <CardContent className="pt-6 text-center">
            <AlertTriangle className="w-16 h-16 mx-auto mb-4 text-warning" />
            <h2 className="text-xl font-bold mb-2">Access Denied</h2>
            <p className="text-muted-foreground mb-4">
              This page is only accessible to faculty and teaching assistants.
            </p>
            <Button onClick={() => onNavigate('home')}>Return to Home</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Calculate metrics
  const pendingDoubts = mockDoubts.filter(d => d.status === 'unanswered');
  const answeredUnverified = mockDoubts.filter(d => d.status === 'answered');
  const resolvedToday = mockDoubts.filter(d => d.status === 'resolved');
  const faqCandidates = mockDoubts.filter(d => d.responseCount >= 3);

  // Parse time for sorting
  const getTimeInHours = (timestamp: string): number => {
    if (timestamp.includes('hour')) {
      return parseInt(timestamp) || 1;
    } else if (timestamp.includes('day')) {
      return (parseInt(timestamp) || 1) * 24;
    } else if (timestamp.includes('minute')) {
      return (parseInt(timestamp) || 1) / 60;
    }
    return 0;
  };

  const sortedDoubts = [...mockDoubts].sort((a, b) => 
    getTimeInHours(b.timestamp) - getTimeInHours(a.timestamp)
  );

  // Get doubts requiring attention (unanswered or answered but not resolved)
  const attentionDoubts = mockDoubts.filter(d => d.status !== 'resolved').slice(0, 6);

  const isUrgent = (timestamp: string) => getTimeInHours(timestamp) >= 24;
  const isFlagged = (doubt: Doubt) => doubt.status === 'unanswered' && doubt.responseCount === 0;

  // Bulk selection handlers
  const toggleDoubtSelection = (doubtId: string) => {
    setSelectedDoubts(prev => {
      const newSet = new Set(prev);
      if (newSet.has(doubtId)) {
        newSet.delete(doubtId);
      } else {
        newSet.add(doubtId);
      }
      return newSet;
    });
  };

  const toggleSelectAll = () => {
    if (selectedDoubts.size === sortedDoubts.length) {
      setSelectedDoubts(new Set());
    } else {
      setSelectedDoubts(new Set(sortedDoubts.map(d => d.id)));
    }
  };

  const clearSelection = () => {
    setSelectedDoubts(new Set());
  };

  const handleBulkResolve = () => {
    setDoubtsData(prev => 
      prev.map(d => 
        selectedDoubts.has(d.id) ? { ...d, status: 'resolved' as const } : d
      )
    );
    clearSelection();
  };

  const handleBulkAssign = (taId: string, taName: string) => {
    console.log(`Assigned ${selectedDoubts.size} doubts to ${taName} (${taId})`);
    clearSelection();
  };

  const handleBulkVerify = () => {
    console.log(`Verified answers for ${selectedDoubts.size} doubts`);
    clearSelection();
  };

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    if (tab !== 'faculty-dashboard') {
      onNavigate(tab);
    }
  };

  if (selectedDoubt) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation activeTab={activeTab} onTabChange={handleTabChange} />
        <FacultyResponseView 
          doubt={selectedDoubt} 
          onBack={() => setSelectedDoubt(null)} 
        />
      </div>
    );
  }

  const renderDashboard = () => (
    <div className="p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-foreground mb-2">Faculty / TA Dashboard</h1>
        <p className="text-muted-foreground">Manage student doubts and provide expert guidance</p>
      </div>

      {/* Metric Cards - 4 cards like student dashboard */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground font-medium">Pending Doubts</p>
                <p className="text-3xl font-bold text-destructive">{pendingDoubts.length}</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-destructive/10 flex items-center justify-center">
                <Clock className="w-5 h-5 text-destructive" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground font-medium">Answered (Unverified)</p>
                <p className="text-3xl font-bold text-warning">{answeredUnverified.length}</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-warning/10 flex items-center justify-center">
                <HelpCircle className="w-5 h-5 text-warning" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground font-medium">Resolved Today</p>
                <p className="text-3xl font-bold text-success">{resolvedToday.length}</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-success/10 flex items-center justify-center">
                <CheckCircle className="w-5 h-5 text-success" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground font-medium">FAQ Candidates</p>
                <p className="text-3xl font-bold text-primary">{faqCandidates.length}</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <BookmarkPlus className="w-5 h-5 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs for Queue and Analytics */}
      <Tabs defaultValue="attention" className="w-full">
        <TabsList className="mb-6 bg-muted">
          <TabsTrigger value="attention" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <MessageCircle className="w-4 h-4 mr-2" />
            Attention Required
          </TabsTrigger>
          <TabsTrigger value="queue" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <Clock className="w-4 h-4 mr-2" />
            Full Queue
          </TabsTrigger>
          <TabsTrigger value="analytics" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <BarChart3 className="w-4 h-4 mr-2" />
            Analytics
          </TabsTrigger>
        </TabsList>

        <TabsContent value="attention">
          {/* Doubts Requiring Faculty Attention */}
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-foreground mb-4">Doubts Requiring Faculty Attention</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {attentionDoubts.map((doubt, index) => (
                <Card key={doubt.id} className="bg-card border-border hover:shadow-md transition-shadow">
                  <CardContent className="p-4">
                    {/* Header */}
                    <div className="text-xs text-muted-foreground mb-2">
                      {doubt.subject} • {doubt.category}
                    </div>
                    
                    {/* Title */}
                    <h3 className="font-semibold text-foreground mb-2 line-clamp-1">
                      {doubt.title}
                    </h3>
                    
                    {/* Description */}
                    <p className="text-sm text-muted-foreground line-clamp-2 mb-4">
                      {doubt.description}
                    </p>
                    
                    {/* Action Buttons */}
                    <div className="flex items-center gap-2">
                      <Button 
                        size="sm" 
                        className="flex-1"
                        onClick={() => setSelectedDoubt(doubt)}
                      >
                        <Eye className="w-3.5 h-3.5 mr-1" />
                        View
                      </Button>
                      <Button 
                        size="sm" 
                        variant="outline"
                        className="flex-1"
                        onClick={() => setSelectedDoubt(doubt)}
                      >
                        <Reply className="w-3.5 h-3.5 mr-1" />
                        Answer
                      </Button>
                      {index === attentionDoubts.length - 1 ? (
                        <Button 
                          size="sm" 
                          variant="secondary"
                          className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
                        >
                          <BookmarkPlus className="w-3.5 h-3.5 mr-1" />
                          Mark FAQ
                        </Button>
                      ) : (
                        <Button 
                          size="sm" 
                          className="flex-1 bg-secondary text-secondary-foreground hover:bg-secondary/90"
                        >
                          <CheckCircle className="w-3.5 h-3.5 mr-1" />
                          Pin Answer
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="queue">
          {/* Priority Queue with Bulk Selection */}
          <Card className="bg-card border-border">
            <CardHeader className="flex flex-row items-center justify-between">
              <div className="flex items-center gap-4">
                <Checkbox 
                  checked={selectedDoubts.size === sortedDoubts.length && sortedDoubts.length > 0}
                  onCheckedChange={toggleSelectAll}
                  className="border-muted-foreground"
                />
                <CardTitle className="text-lg font-semibold text-foreground">
                  Action Required
                </CardTitle>
                {selectedDoubts.size > 0 && (
                  <Badge variant="secondary" className="text-xs">
                    {selectedDoubts.size} selected
                  </Badge>
                )}
              </div>
              <Button variant="outline" size="sm">
                <Filter className="w-4 h-4 mr-2" />
                Filter
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-border">
                {sortedDoubts.map((doubt) => (
                  <div
                    key={doubt.id}
                    className={cn(
                      "flex items-center p-4 hover:bg-muted/50 transition-colors",
                      isUrgent(doubt.timestamp) && "border-l-4 border-l-destructive",
                      isFlagged(doubt) && !isUrgent(doubt.timestamp) && "border-l-4 border-l-warning",
                      selectedDoubts.has(doubt.id) && "bg-muted/30"
                    )}
                  >
                    <Checkbox 
                      checked={selectedDoubts.has(doubt.id)}
                      onCheckedChange={() => toggleDoubtSelection(doubt.id)}
                      className="mr-4 border-muted-foreground"
                      onClick={(e) => e.stopPropagation()}
                    />
                    <div 
                      className="flex-1 min-w-0 cursor-pointer"
                      onClick={() => setSelectedDoubt(doubt)}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className="font-medium text-foreground truncate">
                          {doubt.title}
                        </h4>
                        {isUrgent(doubt.timestamp) && (
                          <Badge variant="destructive" className="text-xs">
                            Urgent
                          </Badge>
                        )}
                        {isFlagged(doubt) && (
                          <Badge variant="outline" className="text-xs border-warning text-warning">
                            <Flag className="w-3 h-3 mr-1" />
                            Needs Attention
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-4 text-sm text-muted-foreground">
                        <span>{doubt.studentName}</span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {doubt.timestamp}
                        </span>
                        <Badge variant="outline" className="text-xs">
                          {doubt.subject}
                        </Badge>
                      </div>
                    </div>
                    <Button 
                      size="sm" 
                      className="ml-4"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDoubt(doubt);
                      }}
                    >
                      Reply
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analytics">
          <FacultyAnalytics />
        </TabsContent>
      </Tabs>

      {/* Bulk Actions Bar */}
      <BulkActionsBar
        selectedCount={selectedDoubts.size}
        onClearSelection={clearSelection}
        onBulkResolve={handleBulkResolve}
        onBulkAssign={handleBulkAssign}
        onBulkVerify={handleBulkVerify}
      />
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <Navigation activeTab={activeTab} onTabChange={handleTabChange} />
      {renderDashboard()}
    </div>
  );
};

export default FacultyDashboard;
