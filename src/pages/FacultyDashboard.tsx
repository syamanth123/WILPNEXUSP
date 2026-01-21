import { useState, useEffect } from "react";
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
  BarChart3
} from "lucide-react";
import FacultySidebar from "@/components/FacultySidebar";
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
  
  // Apply faculty theme on mount
  useEffect(() => {
    document.documentElement.classList.add('faculty-theme');
    return () => {
      document.documentElement.classList.remove('faculty-theme');
    };
  }, []);

  // Check access control
  if (currentUser.role !== 'faculty' && currentUser.role !== 'admin') {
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
  const urgentDoubts = mockDoubts.filter(d => d.timestamp.includes('day') || d.timestamp.includes('hours'));
  const qualityRating = 4.8;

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
    // In a real app, this would update the assignment in the database
    console.log(`Assigned ${selectedDoubts.size} doubts to ${taName} (${taId})`);
    clearSelection();
  };

  const handleBulkVerify = () => {
    // In a real app, this would verify all peer answers for selected doubts
    console.log(`Verified answers for ${selectedDoubts.size} doubts`);
    clearSelection();
  };

  if (selectedDoubt) {
    return (
      <div className="min-h-screen bg-background flex">
        <FacultySidebar 
          activeSection={activeSection} 
          onSectionChange={setActiveSection} 
        />
        <FacultyResponseView 
          doubt={selectedDoubt} 
          onBack={() => setSelectedDoubt(null)} 
        />
      </div>
    );
  }

  const renderDashboard = () => (
    <div className="flex-1 p-6 overflow-y-auto">
      <Tabs defaultValue="queue" className="w-full">
        <TabsList className="mb-6 bg-muted">
          <TabsTrigger value="queue" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <MessageCircle className="w-4 h-4 mr-2" />
            Priority Queue
          </TabsTrigger>
          <TabsTrigger value="analytics" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <BarChart3 className="w-4 h-4 mr-2" />
            Analytics
          </TabsTrigger>
        </TabsList>

        <TabsContent value="queue">
          {/* Metric Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <Card className="bg-card border-border">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Pending Doubts
                </CardTitle>
                <MessageCircle className="w-5 h-5 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-foreground">
                  {pendingDoubts.length}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Awaiting response
                </p>
              </CardContent>
            </Card>

            <Card className="bg-card border-border">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Urgent (&gt;24hrs)
                </CardTitle>
                <Clock className="w-5 h-5 text-destructive" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-destructive">
                  {urgentDoubts.filter(d => isUrgent(d.timestamp)).length}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Needs immediate attention
                </p>
              </CardContent>
            </Card>

            <Card className="bg-card border-border">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  My Quality Rating
                </CardTitle>
                <Star className="w-5 h-5 text-warning fill-warning" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-foreground flex items-center gap-2">
                  {qualityRating}
                  <span className="text-lg text-muted-foreground">/5</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Based on student feedback
                </p>
              </CardContent>
            </Card>
          </div>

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

  const renderPendingDoubts = () => (
    <div className="flex-1 p-6 overflow-y-auto">
      <h2 className="text-2xl font-bold mb-6 text-foreground">Pending Doubts Queue</h2>
      <div className="space-y-4">
        {pendingDoubts.map((doubt) => (
          <Card 
            key={doubt.id} 
            className="bg-card border-border cursor-pointer hover:bg-muted/50"
            onClick={() => setSelectedDoubt(doubt)}
          >
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="font-medium text-foreground mb-1">{doubt.title}</h4>
                  <p className="text-sm text-muted-foreground line-clamp-2 mb-2">
                    {doubt.description}
                  </p>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span>{doubt.studentName}</span>
                    <span>{doubt.timestamp}</span>
                    <Badge variant="outline">{doubt.subject}</Badge>
                  </div>
                </div>
                <Button size="sm">Reply</Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {pendingDoubts.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            <MessageCircle className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p>No pending doubts! Great job keeping up.</p>
          </div>
        )}
      </div>
    </div>
  );

  const renderHistory = () => (
    <div className="flex-1 p-6 overflow-y-auto">
      <h2 className="text-2xl font-bold mb-6 text-foreground">My Response History</h2>
      <div className="space-y-4">
        {mockDoubts.filter(d => d.status === 'answered' || d.status === 'resolved').map((doubt) => (
          <Card 
            key={doubt.id} 
            className="bg-card border-border cursor-pointer hover:bg-muted/50"
            onClick={() => setSelectedDoubt(doubt)}
          >
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="font-medium text-foreground">{doubt.title}</h4>
                    <Badge 
                      className={doubt.status === 'resolved' 
                        ? 'bg-success text-success-foreground' 
                        : 'bg-primary/20 text-primary'
                      }
                    >
                      {doubt.status}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span>{doubt.studentName}</span>
                    <span>{doubt.timestamp}</span>
                    <Badge variant="outline">{doubt.subject}</Badge>
                  </div>
                </div>
                <Button variant="outline" size="sm">View</Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );

  const renderFlagged = () => (
    <div className="flex-1 p-6 overflow-y-auto">
      <h2 className="text-2xl font-bold mb-6 text-foreground">Flagged Content</h2>
      <div className="text-center py-12 text-muted-foreground">
        <Flag className="w-12 h-12 mx-auto mb-3 opacity-50" />
        <p>No flagged content at this time.</p>
      </div>
    </div>
  );

  const renderContent = () => {
    switch (activeSection) {
      case 'pending':
        return renderPendingDoubts();
      case 'history':
        return renderHistory();
      case 'flagged':
        return renderFlagged();
      case 'dashboard':
      default:
        return renderDashboard();
    }
  };

  return (
    <div className="min-h-screen bg-background flex">
      <FacultySidebar 
        activeSection={activeSection} 
        onSectionChange={setActiveSection} 
      />
      {renderContent()}
    </div>
  );
};

export default FacultyDashboard;
