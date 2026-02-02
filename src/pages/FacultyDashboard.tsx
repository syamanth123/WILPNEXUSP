import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Clock, AlertTriangle, Star, MessageCircle, Flag, Filter, BarChart3, CheckCircle, HelpCircle, BookmarkPlus, Eye, Search, X, Loader2 } from "lucide-react";
import Navigation from "@/components/Navigation";
import FacultyResponseView from "@/components/FacultyResponseView";
import FacultyAnalytics from "@/components/FacultyAnalytics";
import BulkActionsBar from "@/components/BulkActionsBar";
import AICopilot from "@/components/AICopilot";
import ImagePreviewModal from "@/components/ImagePreviewModal";
import { Doubt, currentUser } from "@/data/mockData";
import { cn } from "@/lib/utils";
import { useFacultyActivities } from "@/hooks/useFacultyActivities";
import { useDoubts, toMockDoubtFormat } from "@/hooks/useDoubts";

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
  const [activeTab, setActiveTab] = useState('faculty-dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('Subjects');
  const [selectedStatus, setSelectedStatus] = useState('Status');
  const [selectedSemester, setSelectedSemester] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  
  // Use real data from database
  const { doubts, loading: doubtsLoading, updateDoubt } = useDoubts();
  const mockFormatDoubts = doubts.map(toMockDoubtFormat);
  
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

  // Calculate metrics from real data
  const pendingDoubts = mockFormatDoubts.filter(d => d.status === 'unanswered');
  const answeredUnverified = mockFormatDoubts.filter(d => d.status === 'answered');
  const resolvedToday = mockFormatDoubts.filter(d => d.status === 'resolved');
  const faqCandidates = mockFormatDoubts.filter(d => d.responseCount >= 3);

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
  const sortedDoubts = [...mockFormatDoubts].sort((a, b) => getTimeInHours(b.timestamp) - getTimeInHours(a.timestamp));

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
  const subjects = ['Subjects', 'Mathematics', 'Physics', 'Chemistry', 'Biology', 'English'];
  const statuses = ['Status', 'unanswered', 'answered', 'resolved'];
  const semesters = ['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6'];
  const sortOptions = [
    { value: 'newest', label: 'Recent' },
    { value: 'pending', label: 'Pending' },
  ];

  const filteredDoubts = mockFormatDoubts.filter((doubt) => {
    const subjectMatch = selectedSubject === 'Subjects' || doubt.subject === selectedSubject;
    const statusMatch = selectedStatus === 'Status' || doubt.status === selectedStatus;
    const semesterMatch = selectedSemester === '' || doubt.semester === selectedSemester;
    const searchMatch = searchQuery === '' || 
      doubt.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doubt.description.toLowerCase().includes(searchQuery.toLowerCase());
    return subjectMatch && statusMatch && semesterMatch && searchMatch;
  }).sort((a, b) => {
    if (sortBy === 'newest') return getTimeInHours(a.timestamp) - getTimeInHours(b.timestamp);
    if (sortBy === 'pending') return a.status === 'unanswered' ? -1 : 1;
    return 0;
  });

  // Get doubts requiring attention (unanswered or answered but not resolved)
  const attentionDoubts = filteredDoubts.filter(d => d.status !== 'resolved').slice(0, 6);
  const isUrgent = (timestamp: string) => getTimeInHours(timestamp) >= 24;
  const isFlagged = (doubt: Doubt) => doubt.status === 'unanswered' && doubt.responseCount === 0;
  
  const hasActiveFilters = selectedSubject !== 'Subjects' || 
                          selectedStatus !== 'Status' ||
                          selectedSemester !== '' ||
                          searchQuery !== '';

  const clearFilters = () => {
    setSelectedSubject('Subjects');
    setSelectedStatus('Status');
    setSelectedSemester('');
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
  const handleBulkResolve = async () => {
    for (const id of selectedDoubts) {
      await updateDoubt(id, { status: 'resolved' });
      const doubt = mockFormatDoubts.find(d => d.id === id);
      if (doubt) {
        await addActivity('resolved', doubt.title, id);
      }
    }
    clearSelection();
  };
  
  const handleBulkAssign = async (taId: string, taName: string) => {
    // For now, log activity for each assigned doubt
    for (const id of selectedDoubts) {
      const doubt = mockFormatDoubts.find(d => d.id === id);
      if (doubt) {
        await addActivity('assigned', `${doubt.title} to ${taName}`, id);
      }
    }
    console.log(`Assigned ${selectedDoubts.size} doubts to ${taName} (${taId})`);
    clearSelection();
  };
  
  const handleBulkVerify = async () => {
    // This would verify all responses for selected doubts
    // For each doubt, we'd need to verify all unverified responses
    for (const id of selectedDoubts) {
      const doubt = mockFormatDoubts.find(d => d.id === id);
      if (doubt) {
        await addActivity('verified', doubt.title, id);
      }
    }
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

      {/* Search Bar - Right after title */}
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

      {/* Metric Cards - Above filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground font-medium">Total Doubts</p>
                <p className="text-3xl font-bold text-primary">{doubtsLoading ? '...' : mockFormatDoubts.length}</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <HelpCircle className="w-5 h-5 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>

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
      </div>

      {/* Filter Bar with Sort Options */}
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
                  {status === 'Status' ? 'Status' : status.charAt(0).toUpperCase() + status.slice(1)}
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

          {/* Sort Options - Button style like student dashboard */}
          <div className="flex items-center space-x-2 ml-auto">
            <span className="text-sm text-muted-foreground">Sort by:</span>
            {sortOptions.map((option) => (
              <Button
                key={option.value}
                variant={sortBy === option.value ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setSortBy(option.value)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className="text-sm text-muted-foreground">Active filters:</span>
            {selectedSubject !== 'Subjects' && (
              <Badge variant="secondary" className="text-xs">
                Subject: {selectedSubject}
              </Badge>
            )}
            {selectedStatus !== 'Status' && (
              <Badge variant="secondary" className="text-xs">
                Status: {selectedStatus.charAt(0).toUpperCase() + selectedStatus.slice(1)}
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

      {/* Doubts Requiring Faculty Attention */}
      <div className="mb-8">
        <h2 className="text-lg font-semibold text-foreground mb-4">
      </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {attentionDoubts.map((doubt, index) => {
            // Determine display values based on anonymity
            const displayName = doubt.isAnonymous ? 'Working Professional' : doubt.studentName;
            const displayAvatar = doubt.isAnonymous ? 'WP' : doubt.studentAvatar;
            const displayJobTitle = doubt.isAnonymous ? '' : doubt.studentJobTitle;
            const displaySemester = doubt.isAnonymous ? '' : (doubt.semester || 'Sem 3');
            
            return (
              <Card key={doubt.id} className="bg-card border-border hover:shadow-md transition-shadow cursor-pointer" onClick={() => setSelectedDoubt(doubt)}>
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
                      <div className="flex items-center flex-wrap gap-x-1">
                        <p className="text-sm font-medium text-foreground truncate">{displayName}</p>
                        {displayJobTitle && (
                          <span className="text-xs text-muted-foreground">
                            • {displayJobTitle}
                          </span>
                        )}
                        {displaySemester && (
                          <span className="text-xs text-muted-foreground">
                            • {displaySemester}
                          </span>
                        )}
                      </div>
                    </div>
                    {/* Timestamp */}
                    <span className="text-xs text-muted-foreground">
                      {doubt.timestamp}
                    </span>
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
                    <Badge 
                      variant="outline" 
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewImage(doubt.imageUrl!);
                      }}
                      className="mb-3 cursor-pointer hover:bg-muted transition-colors text-xs px-3 py-2"
                    >
                      📎 Attachment
                    </Badge>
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