import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plus, TrendingUp, Clock, CheckCircle, Search, Loader2 } from 'lucide-react';
import DoubtCard from '@/components/DoubtCard';
import FilterBar from '@/components/FilterBar';
import AICopilot from '@/components/AICopilot';
import { Doubt } from '@/data/mockData';
import { useDoubts, toMockDoubtFormat } from '@/hooks/useDoubts';

interface HomeProps {
  onNavigate: (page: string) => void;
  onSelectDoubt: (doubt: Doubt) => void;
}

const Home = ({ onNavigate, onSelectDoubt }: HomeProps) => {
  const [selectedSubject, setSelectedSubject] = useState('Subjects');
  const [selectedCategory, setSelectedCategory] = useState('Categories');
  const [selectedStatus, setSelectedStatus] = useState('Status');
  const [selectedSemester, setSelectedSemester] = useState('');
  const [sortBy, setSortBy] = useState('recent');
  const [searchQuery, setSearchQuery] = useState('');

  const { doubts, loading } = useDoubts();
  const mockFormatDoubts = doubts.map(toMockDoubtFormat);

  const clearFilters = () => {
    setSelectedSubject('Subjects');
    setSelectedCategory('Categories');
    setSelectedStatus('Status');
    setSelectedSemester('');
  };

  const filteredDoubts = mockFormatDoubts.filter((doubt) => {
    const subjectMatch = selectedSubject === 'Subjects' || doubt.subject === selectedSubject;
    const categoryMatch = selectedCategory === 'Categories' || doubt.category === selectedCategory;
    const statusMatch = selectedStatus === 'Status' || doubt.status === selectedStatus;
    const semesterMatch = selectedSemester === '' || doubt.semester === selectedSemester;
    const searchMatch = searchQuery === '' || 
      doubt.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doubt.description.toLowerCase().includes(searchQuery.toLowerCase());
    return subjectMatch && categoryMatch && statusMatch && semesterMatch && searchMatch;
  });

  const sortedDoubts = [...filteredDoubts].sort((a, b) => {
    switch (sortBy) {
      case 'recent':
        return 0; // Already sorted by created_at from database
      case 'popular':
        return b.responseCount - a.responseCount;
      case 'unanswered':
        return a.status === 'unanswered' ? -1 : 1;
      default:
        return 0;
    }
  });

  const stats = {
    total: mockFormatDoubts.length,
    unanswered: mockFormatDoubts.filter(d => d.status === 'unanswered').length,
    answered: mockFormatDoubts.filter(d => d.status === 'answered').length,
    resolved: mockFormatDoubts.filter(d => d.status === 'resolved').length,
  };

  return (
    <div className="min-h-screen bg-background">
      <FilterBar
        selectedSubject={selectedSubject}
        selectedCategory={selectedCategory}
        selectedStatus={selectedStatus}
        selectedSemester={selectedSemester}
        onSubjectChange={setSelectedSubject}
        onCategoryChange={setSelectedCategory}
        onStatusChange={setSelectedStatus}
        onSemesterChange={setSelectedSemester}
        onClearFilters={clearFilters}
      />

      <div className="max-w-6xl mx-auto p-6">
        {/* Search Bar */}
        <div className="mb-6">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search questions, topics, or keywords..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-6 text-base bg-card border-border rounded-xl shadow-sm focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>

        {/* Header and Stats */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-2xl font-bold text-foreground">Recent Doubts</h1>
              <p className="text-muted-foreground">Find answers to academic questions</p>
            </div>
            <Button onClick={() => onNavigate('ask')} className="bg-primary hover:bg-primary-hover">
              <Plus className="w-4 h-4 mr-2" />
              Ask Doubt
            </Button>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-card border border-border rounded-lg p-4">
              <div className="flex items-center space-x-2">
                <TrendingUp className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium text-muted-foreground">Total</span>
              </div>
              <p className="text-2xl font-bold text-foreground mt-1">{stats.total}</p>
            </div>
            <div className="bg-card border border-border rounded-lg p-4">
              <div className="flex items-center space-x-2">
                <Clock className="w-4 h-4 text-warning" />
                <span className="text-sm font-medium text-muted-foreground">Unanswered</span>
              </div>
              <p className="text-2xl font-bold text-foreground mt-1">{stats.unanswered}</p>
            </div>
            <div className="bg-card border border-border rounded-lg p-4">
              <div className="flex items-center space-x-2">
                <CheckCircle className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium text-muted-foreground">Answered</span>
              </div>
              <p className="text-2xl font-bold text-foreground mt-1">{stats.answered}</p>
            </div>
            <div className="bg-card border border-border rounded-lg p-4">
              <div className="flex items-center space-x-2">
                <CheckCircle className="w-4 h-4 text-success" />
                <span className="text-sm font-medium text-muted-foreground">Resolved</span>
              </div>
              <p className="text-2xl font-bold text-foreground mt-1">{stats.resolved}</p>
            </div>
          </div>

          {/* Sort Options */}
          <div className="flex items-center space-x-2">
            <span className="text-sm text-muted-foreground">Sort by:</span>
            {[
              { id: 'recent', label: 'Recent' },
              { id: 'popular', label: 'FAQ' },
              { id: 'unanswered', label: 'Answered' },
            ].map((option) => (
              <Button
                key={option.id}
                variant={sortBy === option.id ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setSortBy(option.id)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Doubts Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {sortedDoubts.map((doubt) => (
              <DoubtCard
                key={doubt.id}
                doubt={doubt}
                onClick={() => onSelectDoubt(doubt)}
              />
            ))}
          </div>
        )}

        {sortedDoubts.length === 0 && (
          <div className="text-center py-16">
            <div className="bg-card border border-border rounded-2xl p-8 max-w-md mx-auto">
              <Search className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-foreground mb-2">No doubts found matching that topic</h3>
              <p className="text-muted-foreground mb-6">Be the first to ask!</p>
              <Button 
                onClick={() => onNavigate('ask')} 
                className="bg-primary hover:bg-primary-hover"
              >
                <Plus className="w-4 h-4 mr-2" />
                Ask this Doubt
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* AI Copilot for Students */}
      <AICopilot role="student" onNavigate={onNavigate} />
    </div>
  );
};

export default Home;