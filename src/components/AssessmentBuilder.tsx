import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Zap, Brain, BookOpen, Search, ChevronRight, Filter,
  FileText, Video, Presentation, Users, Sparkles, AlertCircle,
  CheckCircle2, Clock, Target, Loader2, X, Download, RefreshCw
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSyllabusExtraction } from '@/hooks/useSyllabusExtraction';
import { useToast } from '@/hooks/use-toast';

export interface KnowledgeBaseItemExt {
  id: string;
  title: string;
  file_type: string;
  workspace: string;
  parsed_content?: string;
  chapters?: string[] | string;
  syllabus_modules?: {
    modules?: Array<{ name: string; topics: string[] }>;
  };
}

export interface AssessmentBuilderProps {
  kbItems: KnowledgeBaseItemExt[];
  workspace?: string;
  onGenerate: (config: AssessmentConfig) => Promise<void>;
  isLoading?: boolean;
}

export interface AssessmentConfig {
  selectedKbIds: string[];
  selectedModule?: string;
  selectedTopics: string[];
  questionCount: number;
  difficulty: 'easy' | 'mixed' | 'hard';
  researchDepth: 'surface' | 'medium' | 'deep';
}

const FileTypeIcon: Record<string, React.ComponentType<{ className?: string }>> = {
  lecture_notes: FileText,
  video: Video,
  handout: BookOpen,
  book: BookOpen,
  ppt: Presentation,
};

/**
 * Enhanced Assessment Builder with Intelligent Syllabus Integration
 * Automatically extracts topics from handouts and organizes by module/difficulty
 * 
 * Three-Layer Selection:
 * Layer 1: Knowledge Base File Selection
 * Layer 2: Module Selection (from extracted syllabus)
 * Layer 3: Topic Selection (intelligent, difficulty-organized)
 */
export const AssessmentBuilder: React.FC<AssessmentBuilderProps> = ({
  kbItems,
  workspace,
  onGenerate,
  isLoading = false,
}) => {
  const { toast } = useToast();
  const { topics: extractedTopics, fetchKBTopics, loading: topicLoading } = useSyllabusExtraction();

  // Layer 1: KB Selection
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKbIds, setSelectedKbIds] = useState<string[]>([]);

  // Layer 2: Module Selection
  const [selectedModule, setSelectedModule] = useState<string>('');

  // Layer 3: Topic Selection (Enhanced with syllabus)
  const [selectedTopics, setSelectedTopics] = useState<Set<string>>(new Set());
  const [topicFilter, setTopicFilter] = useState<'all' | 'foundational' | 'intermediate' | 'advanced'>('all');

  // Quiz Config
  const [questionCount, setQuestionCount] = useState(12);
  const [difficulty, setDifficulty] = useState<'easy' | 'mixed' | 'hard'>('mixed');
  const [researchDepth, setResearchDepth] = useState<'surface' | 'medium' | 'deep'>('medium');

  // Syllabus data for context
  const [syllabusByItem, setSyllabusByItem] = useState<Record<string, any>>({});
  const [loadingSyllabus, setLoadingSyllabus] = useState<Set<string>>(new Set());

  // Filter KB items by search
  const relevantKbItems = useMemo(() => {
    return kbItems.filter(item =>
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.file_type?.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [kbItems, searchQuery]);

  // Get selected KB items
  const selectedKbItems = useMemo(() => {
    return relevantKbItems.filter(item => selectedKbIds.includes(item.id));
  }, [selectedKbIds, relevantKbItems]);

  // Extract modules from selected items (both handouts and existing structure)
  const allModules = useMemo(() => {
    const moduleMap = new Map<string, Set<string>>();

    // From handout syllabuses
    selectedKbIds.forEach(id => {
      const syllabusData = syllabusByItem[id];
      if (syllabusData?.modules) {
        syllabusData.modules.forEach((mod: any) => {
          if (!moduleMap.has(mod.name)) {
            moduleMap.set(mod.name, new Set());
          }
          mod.topics?.forEach((topic: string) => {
            moduleMap.get(mod.name)?.add(topic);
          });
        });
      }
    });

    // From traditional syllabus_modules if available
    selectedKbItems.forEach(item => {
      item.syllabus_modules?.modules?.forEach(mod => {
        if (!moduleMap.has(mod.name)) {
          moduleMap.set(mod.name, new Set());
        }
        mod.topics?.forEach(topic => {
          moduleMap.get(mod.name)?.add(topic);
        });
      });
    });

    return Array.from(moduleMap.entries()).map(([name, topics]) => ({
      name,
      topics: Array.from(topics),
    }));
  }, [selectedKbIds, selectedKbItems, syllabusByItem]);

  // Get available topics with difficulty info
  const availableTopics = useMemo(() => {
    let topics: string[] = [];

    if (selectedModule) {
      // Topics from selected module
      const module = allModules.find(m => m.name === selectedModule);
      topics = module?.topics || [];
    } else if (selectedKbIds.length > 0) {
      // All topics from selected items
      const allTopicSet = new Set<string>();
      allModules.forEach(mod => {
        mod.topics.forEach(topic => allTopicSet.add(topic));
      });
      topics = Array.from(allTopicSet).sort();
    }

    // Filter by difficulty if UI has that option
    if (topicFilter !== 'all') {
      // Could enhance this based on syllabusData difficulty info
    }

    return topics;
  }, [selectedModule, allModules, selectedKbIds, topicFilter]);

  // Auto-fetch topics when KB item with handout is selected
  useEffect(() => {
    const handoutIds = selectedKbIds.filter(id => {
      const item = kbItems.find(kb => kb.id === id);
      return item?.file_type === 'handout';
    });

    handoutIds.forEach(async id => {
      if (!syllabusByItem[id] && workspace) {
        // Try to load syllabus from memory
        setLoadingSyllabus(prev => new Set([...prev, id]));
        const topicsData = await fetchKBTopics(id, workspace);
        
        if (topicsData && topicsData.length > 0) {
          // Create a temporary syllabus structure for display
          setSyllabusByItem(prev => ({
            ...prev,
            [id]: {
              modules: [{
                name: 'Course Topics',
                topics: topicsData,
              }],
            },
          }));
        }
        
        setLoadingSyllabus(prev => {
          const newSet = new Set(prev);
          newSet.delete(id);
          return newSet;
        });
      }
    });
  }, [selectedKbIds, workspace, kbItems, fetchKBTopics]);

  // Toggle KB item
  const toggleKbItem = (id: string) => {
    setSelectedKbIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
    setSelectedModule('');
    setSelectedTopics(new Set());
  };

  // Clear selections
  const clearAllKbSelections = () => {
    setSelectedKbIds([]);
    setSelectedModule('');
    setSelectedTopics(new Set());
    setSearchQuery('');
    setSyllabusByItem({});
  };

  // Toggle topic
  const toggleTopic = (topic: string) => {
    setSelectedTopics(prev => {
      const newSet = new Set(prev);
      if (newSet.has(topic)) {
        newSet.delete(topic);
      } else {
        newSet.add(topic);
      }
      return newSet;
    });
  };

  // Module selection
  const handleModuleSelect = (moduleName: string) => {
    if (selectedModule === moduleName) {
      setSelectedModule('');
      setSelectedTopics(new Set());
    } else {
      setSelectedModule(moduleName);
      const module = allModules.find(m => m.name === moduleName);
      if (module) {
        setSelectedTopics(new Set(module.topics));
      }
    }
  };

  // Validation
  const isValid = selectedKbIds.length > 0 && selectedTopics.size > 0;

  const handleGenerate = async () => {
    if (selectedKbIds.length === 0) {
      toast({
        title: 'Selection Required',
        description: 'Please select at least one knowledge base file to generate questions.',
        variant: 'destructive',
      });
      return;
    }

    if (selectedTopics.size === 0 && !selectedModule) {
      toast({
        title: 'Topic Required',
        description: 'Please select a module or at least one subtopic.',
        variant: 'destructive',
      });
      return;
    }

    await onGenerate({
      selectedKbIds,
      selectedModule,
      selectedTopics: Array.from(selectedTopics),
      questionCount,
      difficulty,
      researchDepth,
    });
  };

  return (
    <div className="w-full max-w-6xl mx-auto p-4 space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-blue-600" />
          <h1 className="text-3xl font-bold">✨ AI Assessment Generator</h1>
        </div>
        <p className="text-gray-600">Intelligent content selection with AI-extracted syllabuses</p>
      </div>

      {/* Three-Layer Selection Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Layer 1: KB Selection */}
        <Card className="lg:col-span-1 border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-white">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-blue-600" />
              <CardTitle className="text-lg">Step 1: Resources</CardTitle>
            </div>
            <p className="text-sm text-gray-600">Select documents, handouts, or materials</p>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search documents..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            {/* Items List */}
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {relevantKbItems.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No documents found</p>
                </div>
              ) : (
                relevantKbItems.map(item => {
                  const Icon = FileTypeIcon[item.file_type] || FileText;
                  const isSelected = selectedKbIds.includes(item.id);
                  const isLoadingData = loadingSyllabus.has(item.id);
                  const hasSyllabus = !!syllabusByItem[item.id];

                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'p-3 rounded-lg border-2 cursor-pointer transition-all',
                        isSelected
                          ? 'border-blue-500 bg-blue-100'
                          : 'border-gray-200 hover:border-blue-300 bg-white'
                      )}
                      onClick={() => toggleKbItem(item.id)}
                    >
                      <div className="flex items-start gap-2">
                        <Icon className={cn('w-4 h-4 mt-1', isSelected ? 'text-blue-600' : 'text-gray-400')} />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">{item.title}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant="outline" className="text-xs">
                              {item.file_type?.replace(/_/g, ' ') || 'document'}
                            </Badge>
                            {isLoadingData && (
                              <Badge className="text-xs bg-yellow-100 text-yellow-800">
                                <Loader2 className="w-3 h-3 animate-spin mr-1" />
                                Extracting...
                              </Badge>
                            )}
                            {hasSyllabus && (
                              <Badge className="text-xs bg-green-100 text-green-800">
                                <CheckCircle2 className="w-3 h-3 mr-1" />
                                Syllabus Ready
                              </Badge>
                            )}
                          </div>
                        </div>
                        {isSelected && <CheckCircle2 className="w-4 h-4 text-blue-600 flex-shrink-0" />}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {selectedKbIds.length > 0 && (
              <div className="flex items-center justify-between pt-3 border-t">
                <span className="text-sm font-medium text-blue-600">
                  {selectedKbIds.length} document{selectedKbIds.length !== 1 ? 's' : ''}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={clearAllKbSelections}
                  className="text-xs text-gray-500 hover:text-red-600"
                >
                  <X className="w-3 h-3 mr-1" />
                  Clear
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Layer 2: Module Selection */}
        <Card className="lg:col-span-1 border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-white">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-purple-600" />
              <CardTitle className="text-lg">Step 2: Module <span className="text-xs font-normal text-purple-600">(Optional)</span></CardTitle>
            </div>
            <p className="text-sm text-gray-600">Pick a learning module or skip to select topics from all</p>
          </CardHeader>
          <CardContent className="space-y-3">
            {allModules.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">Select documents first</p>
              </div>
            ) : (
              <>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {allModules.map(module => (
                    <div
                      key={module.name}
                      className={cn(
                        'p-3 rounded-lg border-2 cursor-pointer transition-all',
                        selectedModule === module.name
                          ? 'border-purple-500 bg-purple-100'
                          : 'border-gray-200 hover:border-purple-300 bg-white'
                      )}
                      onClick={() => handleModuleSelect(module.name)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <p className="font-medium text-sm">{module.name}</p>
                          <p className="text-xs text-gray-500 mt-1">
                            {module.topics.length} topic{module.topics.length !== 1 ? 's' : ''}
                          </p>
                        </div>
                        <ChevronRight
                          className={cn(
                            'w-4 h-4 text-gray-400 transition-transform',
                            selectedModule === module.name && 'rotate-90 text-purple-600'
                          )}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                {selectedModule === '' && (
                  <div className="pt-2 border-t bg-blue-50 p-2 rounded text-xs text-blue-700">
                    ℹ️ No module selected - will show topics from all selected files
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* Layer 3: Topic Selection */}
        <Card className="lg:col-span-1 border-2 border-green-200 bg-gradient-to-br from-green-50 to-white">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Brain className="w-5 h-5 text-green-600" />
              <CardTitle className="text-lg">Step 3: Topics <span className="text-xs font-normal text-green-600">(Required)</span></CardTitle>
            </div>
            <p className="text-sm text-gray-600">
              {selectedModule 
                ? `Topics from module: ${selectedModule}`
                : selectedKbIds.length > 0 
                  ? 'All available topics from selected files'
                  : 'Select files first'}
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {availableTopics.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">{selectedModule ? 'No topics found' : 'Select documents first'}</p>
              </div>
            ) : (
              <>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {availableTopics.map(topic => (
                    <label
                      key={topic}
                      className={cn(
                        'flex items-center p-2 rounded-lg cursor-pointer transition-all border-2',
                        selectedTopics.has(topic)
                          ? 'border-green-500 bg-green-100'
                          : 'border-gray-200 hover:border-green-300 bg-white'
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={selectedTopics.has(topic)}
                        onChange={() => toggleTopic(topic)}
                        className="mr-2"
                      />
                      <span className="text-sm font-medium flex-1">{topic}</span>
                    </label>
                  ))}
                </div>

                {selectedTopics.size > 0 && (
                  <div className="pt-2 border-t">
                    <p className="text-xs font-medium text-green-600">
                      ✓ {selectedTopics.size} topic{selectedTopics.size !== 1 ? 's' : ''} selected
                    </p>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Configuration Panel */}
      <Card className="border-2 border-orange-200 bg-gradient-to-br from-orange-50 to-white">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-orange-600" />
            <CardTitle>Quiz Configuration</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {/* Question Count */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Number of Questions</label>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="4"
                  max="50"
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="flex-1"
                />
                <span className="text-lg font-bold text-blue-600 w-8 text-right">
                  {questionCount}
                </span>
              </div>
            </div>

            {/* Difficulty */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Difficulty Level</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as any)}
                className="border rounded-lg px-3 py-2 text-sm w-full"
              >
                <option value="easy">Easy</option>
                <option value="mixed">Mixed</option>
                <option value="hard">Hard</option>
              </select>
            </div>

            {/* Research Depth */}
            <div className="space-y-2">
              <label className="text-sm font-medium">AI Research Depth</label>
              <select
                value={researchDepth}
                onChange={(e) => setResearchDepth(e.target.value as any)}
                className="border rounded-lg px-3 py-2 text-sm w-full"
              >
                <option value="surface">Surface</option>
                <option value="medium">Medium</option>
                <option value="deep">Deep</option>
              </select>
            </div>

            {/* Time Estimate */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Est. Time</label>
              <div className="flex items-center gap-2 p-2 bg-blue-100 rounded-lg">
                <Clock className="w-4 h-4 text-blue-600" />
                <span className="text-sm font-medium text-blue-600">
                  {Math.ceil(questionCount * 2.5)} min
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary & Generate Button */}
      <div className="bg-gradient-to-r from-blue-50 to-purple-50 p-6 rounded-lg border-2 border-blue-200">
        <div className="space-y-4">
          <div>
            <h3 className="font-semibold text-lg mb-3">Assessment Summary</h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">{selectedKbIds.length}</div>
                <p className="text-xs text-gray-600">Documents</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-purple-600">{selectedModule || '-'}</div>
                <p className="text-xs text-gray-600">Module</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">{selectedTopics.size}</div>
                <p className="text-xs text-gray-600">Topics</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-orange-600">{questionCount}</div>
                <p className="text-xs text-gray-600">Questions</p>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-pink-600">{difficulty}</div>
                <p className="text-xs text-gray-600">Difficulty</p>
              </div>
            </div>
          </div>

          <Button
            size="lg"
            onClick={handleGenerate}
            disabled={!isValid || isLoading}
            className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-semibold py-3"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Generating Assessment...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 mr-2" />
                Generate Assessment
              </>
            )}
          </Button>

          {!isValid && (
            <p className="text-sm text-orange-700 bg-orange-50 p-3 rounded">
              ⚠️ Please select at least one document and one topic to continue
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default AssessmentBuilder;
