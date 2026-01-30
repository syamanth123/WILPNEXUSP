import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Clock, AlertTriangle, Star, MessageCircle, Flag, Filter, BarChart3, CheckCircle, HelpCircle, BookmarkPlus, Eye, Search, X } from "lucide-react";
import Navigation from "@/components/Navigation";
import FacultyResponseView from "@/components/FacultyResponseView";
import FacultyAnalytics from "@/components/FacultyAnalytics";
import BulkActionsBar from "@/components/BulkActionsBar";
import AICopilot from "@/components/AICopilot";
import ImagePreviewModal from "@/components/ImagePreviewModal";
import { mockDoubts, Doubt, currentUser } from "@/data/mockData";
import { cn } from "@/lib/utils";
import { useFacultyActivities } from "@/hooks/useFacultyActivities";

interface FacultyDashboardProps {
  onNavigate: (page: string) => void;
  onLogout?: () => void;
}
const FacultyDashboard = ({
  onNavigate,
  onLogout
}: FacultyDashboardProps) => {
  const [activeSection, setActiveSection] = useState('dashboard');
  const [selectedDoubt, setSelectedDoubt] = useState<Doubt | null>(null);
  const [selectedDoubts, setSelectedDoubts] = useState<Set<string>>(new Set());
  const [doubtsData, setDoubtsData] = useState(mockDoubts);
  const [activeTab, setActiveTab] = useState('faculty-dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('All Subjects');
  const [selectedStatus, setSelectedStatus] = useState('All Status');
  const [selectedPriority, setSelectedPriority] = useState('All Priority');
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  
  // Use real faculty activities from database
  const { activities, loading: activitiesLoading, getActionLabel, getRelativeTime, addActivity } = useFacultyActivities();

  // Check access control
  if (currentUser.role !== 'faculty' && currentUser.role !== 'admin' && currentUser.role !== 'ta') {
    return <div className="min-h-screen flex items-center justify-center bg-background">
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
      </div>;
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
  const sortedDoubts = [...mockDoubts].sort((a, b) => getTimeInHours(b.timestamp) - getTimeInHours(a.timestamp));

  // Get urgency color based on time - green (<12h), yellow (12-24h), red (>24h)
  const getUrgencyColor = (timestamp: string): string => {
    const hours = getTimeInHours(timestamp);
    if (hours < 12) return 'text-success';
    if (hours <= 24) return 'text-warning';
    return 'text-destructive';
  };

  const getUrgencyBgColor = (timestamp: string): string => {
    const hours = getTimeInHours(timestamp);
    if (hours < 12) return 'bg-success/10';
    if (hours <= 24) return 'bg-warning/10';
    return 'bg-destructive/10';
  };

  // Filter doubts based on search and filters
  const subjects = ['All Subjects', 'Mathematics', 'Physics', 'Chemistry', 'Biology', 'English'];
  const statuses = ['All Status', 'unanswered', 'answered', 'resolved'];
  const priorities = ['All Priority', 'Urgent (24h+)', 'Normal'];

  const filteredDoubts = mockDoubts.filter((doubt) => {
    const subjectMatch = selectedSubject === 'All Subjects' || doubt.subject === selectedSubject;
    const statusMatch = selectedStatus === 'All Status' || doubt.status === selectedStatus;
    const searchMatch = searchQuery === '' || 
      doubt.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doubt.description.toLowerCase().includes(searchQuery.toLowerCase());
    const priorityMatch = selectedPriority === 'All Priority' || 
      (selectedPriority === 'Urgent (24h+)' && getTimeInHours(doubt.timestamp) >= 24) ||
      (selectedPriority === 'Normal' && getTimeInHours(doubt.timestamp) < 24);
    return subjectMatch && statusMatch && searchMatch && priorityMatch;
  });

  // Get doubts requiring attention (unanswered or answered but not resolved)
  const attentionDoubts = filteredDoubts.filter(d => d.status !== 'resolved').slice(0, 6);
  const isUrgent = (timestamp: string) => getTimeInHours(timestamp) >= 24;
  const isFlagged = (doubt: Doubt) => doubt.status === 'unanswered' && doubt.responseCount === 0;
  
  const hasActiveFilters = selectedSubject !== 'All Subjects' || 
                          selectedStatus !== 'All Status' || 
                          selectedPriority !== 'All Priority' ||
                          searchQuery !== '';

  const clearFilters = () => {
    setSelectedSubject('All Subjects');
    setSelectedStatus('All Status');
    setSelectedPriority('All Priority');
    setSearchQuery('');
  };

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
    setDoubtsData(prev => prev.map(d => selectedDoubts.has(d.id) ? {
      ...d,
      status: 'resolved' as const
    } : d));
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
    return <div className="min-h-screen bg-background">
        <Navigation activeTab={activeTab} onTabChange={handleTabChange} />
        <FacultyResponseView doubt={selectedDoubt} onBack={() => setSelectedDoubt(null)} />
      </div>;
  }
  const renderDashboard = () => <div className="p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground mb-2">Faculty Dashboard</h1>
      </div>

      {/* Search Bar */}
      <div className="mb-6">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search doubts by title, description, or student name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-12 pr-4 py-6 text-base bg-card border-border rounded-xl shadow-sm focus:ring-2 focus:ring-primary/20"
          />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-card border border-border rounded-lg p-4 mb-6">
        <div className="flex flex-wrap items-center gap-4">
          <Select value={selectedSubject} onValueChange={setSelectedSubject}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Select subject" />
            </SelectTrigger>
            <SelectContent>
              {subjects.map((subject) => (
                <SelectItem key={subject} value={subject}>
                  {subject}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedStatus} onValueChange={setSelectedStatus}>
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              {statuses.map((status) => (
                <SelectItem key={status} value={status}>
                  {status === 'All Status' ? 'All Status' : status.charAt(0).toUpperCase() + status.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedPriority} onValueChange={setSelectedPriority}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Priority" />
            </SelectTrigger>
            <SelectContent>
              {priorities.map((priority) => (
                <SelectItem key={priority} value={priority}>
                  {priority}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasActiveFilters && (
            <Button 
              variant="outline" 
              size="sm" 
              onClick={clearFilters}
              className="flex items-center space-x-1"
            >
              <X className="w-3 h-3" />
              <span>Clear Filters</span>
            </Button>
          )}
        </div>

        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className="text-sm text-muted-foreground">Active filters:</span>
            {selectedSubject !== 'All Subjects' && (
              <Badge variant="secondary" className="text-xs">
                Subject: {selectedSubject}
              </Badge>
            )}
            {selectedStatus !== 'All Status' && (
              <Badge variant="secondary" className="text-xs">
                Status: {selectedStatus.charAt(0).toUpperCase() + selectedStatus.slice(1)}
              </Badge>
            )}
            {selectedPriority !== 'All Priority' && (
              <Badge variant="secondary" className="text-xs">
                Priority: {selectedPriority}
              </Badge>
            )}
            {searchQuery && (
              <Badge variant="secondary" className="text-xs">
                Search: "{searchQuery}"
              </Badge>
            )}
          </div>
        )}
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
          
        </Card>
      </div>

      {/* Doubts Requiring Faculty Attention */}
      <div className="mb-8">
        <h2 className="text-lg font-semibold text-foreground mb-4">
      </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {attentionDoubts.map((doubt, index) => {
            // Determine display values based on anonymity
            const displayName = doubt.isAnonymous ? 'Working Professional' : doubt.studentName;
            const displayAvatar = doubt.isAnonymous ? 'WP' : doubt.studentAvatar;
            
            return (
              <Card key={doubt.id} className="bg-card border-border hover:shadow-md transition-shadow">
                <CardContent className="p-4">
                  {/* Student Info Header */}
                  <div className="flex items-center space-x-2 mb-3">
                    <div className={cn(
                      "w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium",
                      doubt.isAnonymous ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground"
                    )}>
                      {displayAvatar}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{displayName}</p>
                    </div>
                    {/* Timestamp with urgency indicator */}
                    <div className={cn(
                      "flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium",
                      doubt.status === 'unanswered' ? getUrgencyBgColor(doubt.timestamp) : "bg-muted"
                    )}>
                      <Flag className={cn(
                        "w-3 h-3",
                        doubt.status === 'unanswered' ? getUrgencyColor(doubt.timestamp) : "text-muted-foreground"
                      )} />
                      <span className={doubt.status === 'unanswered' ? getUrgencyColor(doubt.timestamp) : "text-muted-foreground"}>
                        {doubt.timestamp}
                      </span>
                    </div>
                  </div>

                  {/* Subject & Category */}
                  <div className="text-xs text-muted-foreground mb-2">
                    {doubt.subject} • {doubt.category}
                  </div>
                  
                  {/* Title */}
                  <h3 className="font-semibold text-foreground mb-2 line-clamp-1">
                    {doubt.title}
                  </h3>
                  
                  {/* Description */}
                  <p className="text-sm text-muted-foreground line-clamp-2 mb-3">
                    {doubt.description}
                  </p>

                  {/* Image Preview */}
                  {doubt.imageUrl && (
                    <div className="mb-3">
                      <div
                        onClick={() => setPreviewImage(doubt.imageUrl!)}
                        className="inline-block cursor-pointer hover:opacity-90 transition-opacity"
                      >
                        <img 
                          src={doubt.imageUrl} 
                          alt="Doubt attachment" 
                          className="h-16 w-auto max-w-[120px] object-cover rounded-full border border-border"
                        />
                      </div>
                    </div>
                  )}
                  
                  {/* Action Buttons */}
                  <div className="flex items-center gap-2">
                    <Button size="sm" className="flex-1" onClick={() => setSelectedDoubt(doubt)}>
                      <Eye className="w-3.5 h-3.5 mr-1" />
                      View
                    </Button>
                    <Button size="sm" variant="outline" className="flex-1">
                      <BookmarkPlus className="w-3.5 h-3.5 mr-1" />
                      Mark FAQ
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Recent Activity - Connected to real database */}
      <div className="mb-8">
        <h2 className="text-lg font-semibold text-foreground mb-4">Recent Activity</h2>
        <Card className="bg-card border-border">
          <CardContent className="p-0">
            <div className="divide-y divide-border">
              {activitiesLoading ? (
                <div className="p-4 text-center text-muted-foreground">Loading activities...</div>
              ) : activities.length === 0 ? (
                <div className="p-4 text-center text-muted-foreground">No recent activity</div>
              ) : (
                activities.map(activity => (
                  <div key={activity.id} className="flex items-center justify-between p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-primary" />
                      <span className="text-sm text-foreground">
                        <span className="font-medium">{getActionLabel(activity.action_type)}</span>{' '}
                        <span className="text-muted-foreground">"{activity.doubt_title}"</span>
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">{getRelativeTime(activity.created_at)}</span>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bulk Actions Bar */}
      <BulkActionsBar selectedCount={selectedDoubts.size} onClearSelection={clearSelection} onBulkResolve={handleBulkResolve} onBulkAssign={handleBulkAssign} onBulkVerify={handleBulkVerify} />

      {/* Image Preview Modal */}
      {previewImage && (
        <ImagePreviewModal
          imageUrl={previewImage}
          isOpen={!!previewImage}
          onClose={() => setPreviewImage(null)}
          alt="Doubt attachment"
        />
      )}
    </div>;
  return <div className="min-h-screen bg-background">
      <Navigation activeTab={activeTab} onTabChange={handleTabChange} onLogout={onLogout} />
      {renderDashboard()}
      {/* AI Copilot for Faculty */}
      <AICopilot role={currentUser.role} onNavigate={onNavigate} />
    </div>;
};
export default FacultyDashboard;