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

      {/* Doubts Requiring Faculty Attention */}
      <div className="mb-8">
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

      {/* Recent Activity - Last 5 comments by faculty */}
      <div className="mb-8">
        <h2 className="text-lg font-semibold text-foreground mb-4">Recent Activity</h2>
        <Card className="bg-card border-border">
          <CardContent className="p-0">
            <div className="divide-y divide-border">
              {[
                { id: 1, action: 'Answered', doubt: 'Laplace Transform Confusion', time: '10 minutes ago' },
                { id: 2, action: 'Verified answer on', doubt: 'Integration by Parts', time: '25 minutes ago' },
                { id: 3, action: 'Marked as FAQ', doubt: 'Binary Search Implementation', time: '1 hour ago' },
                { id: 4, action: 'Requested more info on', doubt: 'SQL Query Optimization', time: '2 hours ago' },
                { id: 5, action: 'Resolved', doubt: 'React State Management', time: '3 hours ago' },
              ].map((activity) => (
                <div key={activity.id} className="flex items-center justify-between p-4 hover:bg-muted/50 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <MessageCircle className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm text-foreground">
                        <span className="font-medium">{activity.action}</span>{' '}
                        <span className="text-muted-foreground">"{activity.doubt}"</span>
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-muted-foreground">{activity.time}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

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
