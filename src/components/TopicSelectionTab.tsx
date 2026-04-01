import React, { useState, useEffect } from 'react';
import {
  Card, CardContent, CardHeader, CardTitle, CardDescription
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Brain, BookOpen, Loader2, AlertCircle, CheckCircle2, Sparkles,
  ChevronDown, ChevronUp, Filter, X
} from 'lucide-react';
import { useHandoutExtraction, HandoutExtractionData } from '@/hooks/useHandoutExtraction';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

interface TopicSelectionTabProps {
  itemId?: string;
  itemTitle?: string;
  workspace?: string;
  onTopicsSelected?: (topics: string[]) => void;
  showSummary?: boolean;
}

interface GroupedTopics {
  [moduleName: string]: string[];
}

/**
 * Topic Selection Tab Component
 * Allows students to select topics from extracted syllabus for assessment generation
 */
export const TopicSelectionTab: React.FC<TopicSelectionTabProps> = ({
  itemId,
  itemTitle,
  workspace,
  onTopicsSelected,
  showSummary = true,
}) => {
  const {
    extractedData,
    topics,
    loading,
    error,
    extractFullHandoutInfo,
    getTopics,
  } = useHandoutExtraction();

  const [selectedTopics, setSelectedTopics] = useState<Set<string>>(new Set());
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set());
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | 'foundational' | 'intermediate' | 'advanced'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [resolvedItemId, setResolvedItemId] = useState<string | null>(itemId || null);
  const [resolvedItemTitle, setResolvedItemTitle] = useState<string | null>(itemTitle || null);
  const [processingMessage, setProcessingMessage] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  // Load topics when component mounts
  useEffect(() => {
    const loadData = async () => {
      try {
        setProcessingMessage(null);
        let finalItemId = resolvedItemId;
        let finalItemTitle = resolvedItemTitle;

        // If no itemId provided, fetch the latest handout by workspace
        if (!finalItemId && workspace) {
          const response = await api<any>(
            `/knowledge-base/handout/latest/${workspace}`
          );
          if (response?.success && response.itemId) {
            finalItemId = response.itemId;
            finalItemTitle = response.item_title;
            setResolvedItemId(finalItemId);
            setResolvedItemTitle(finalItemTitle);
          }
        }

        // If we have an itemId now, fetch the handout data
        if (finalItemId) {
          try {
            // Check parse status first
            const allItems = await api<any>(`/knowledge-base`);
            const item = allItems?.find?.((i: any) => i.id === finalItemId);
            
            if (item?.parse_status === 'pending' || item?.parse_status === 'parsing') {
              setProcessingMessage(`Handout is being processed (${item.parse_status})...`);
              if (retryCount < 4) {
                setTimeout(() => setRetryCount(prev => prev + 1), 2000);
              }
              return;
            }

            if (item?.parse_status === 'failed') {
              setProcessingMessage('Handout parsing failed. Please try uploading again.');
              return;
            }

            // Get the full extracted data for module structure
            await extractFullHandoutInfo(finalItemId, workspace);
            // Then load topics
            await getTopics(finalItemId, undefined);
          } catch (extractErr: any) {
            // Check if error is due to pending parsing
            if (extractErr?.message?.includes('not been parsed yet') || extractErr?.message?.includes('still being processed')) {
              setProcessingMessage('Handout is being processed. Please wait a moment...');
              // Auto-retry after 2 seconds
              if (retryCount < 4) {
                setTimeout(() => setRetryCount(prev => prev + 1), 2000);
              } else {
                setProcessingMessage('Handout processing is taking longer than expected. Please refresh the page.');
              }
            } else {
              throw extractErr;
            }
          }
        }
      } catch (err) {
        console.error('Failed to load handout data:', err);
      }
    };

    loadData();
  }, [workspace, extractFullHandoutInfo, getTopics, retryCount]);

  // Group topics by module
  const groupedTopics: GroupedTopics = extractedData
    ? extractedData.modules.reduce((acc, module) => {
        acc[module.module_name] = module.topics || [];
        return acc;
      }, {} as GroupedTopics)
    : {};

  // Filter topics based on search
  const filteredGroupedTopics = searchQuery.trim()
    ? Object.entries(groupedTopics).reduce((acc, [module, moduleTopics]) => {
        const filtered = moduleTopics.filter((topic) =>
          topic.toLowerCase().includes(searchQuery.toLowerCase())
        );
        if (filtered.length > 0) {
          acc[module] = filtered;
        }
        return acc;
      }, {} as GroupedTopics)
    : groupedTopics;

  const toggleTopic = (topic: string) => {
    const newSelected = new Set(selectedTopics);
    if (newSelected.has(topic)) {
      newSelected.delete(topic);
    } else {
      newSelected.add(topic);
    }
    setSelectedTopics(newSelected);
    onTopicsSelected?.(Array.from(newSelected));
  };

  const toggleModule = (moduleName: string) => {
    const newExpanded = new Set(expandedModules);
    if (newExpanded.has(moduleName)) {
      newExpanded.delete(moduleName);
    } else {
      newExpanded.add(moduleName);
    }
    setExpandedModules(newExpanded);
  };

  const selectAllTopics = () => {
    if (selectedTopics.size === topics.length) {
      setSelectedTopics(new Set());
    } else {
      setSelectedTopics(new Set(topics));
    }
  };

  const selectModuleTopics = (module: string) => {
    const moduleTopics = groupedTopics[module] || [];
    const allModuleTopicsSelected = moduleTopics.every((t) =>
      selectedTopics.has(t)
    );

    const newSelected = new Set(selectedTopics);
    if (allModuleTopicsSelected) {
      moduleTopics.forEach((t) => newSelected.delete(t));
    } else {
      moduleTopics.forEach((t) => newSelected.add(t));
    }
    setSelectedTopics(newSelected);
    onTopicsSelected?.(Array.from(newSelected));
  };

  const clearSelection = () => {
    setSelectedTopics(new Set());
    onTopicsSelected?.([]);
  };

  // Main content
  if (loading && !extractedData) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <div className="bg-blue-50 p-8 rounded-lg border-2 border-blue-200">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-3" />
          <p className="text-center text-gray-700 font-medium">
            Extracting syllabus from handout...
          </p>
          <p className="text-center text-sm text-gray-600 mt-2">
            This may take a moment as AI analyzes the course structure
          </p>
        </div>
      </div>
    );
  }

  if (processingMessage && !extractedData) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <div className="bg-amber-50 p-8 rounded-lg border-2 border-amber-200 max-w-md">
          <Loader2 className="w-8 h-8 animate-spin text-amber-600 mx-auto mb-3" />
          <p className="text-center text-gray-700 font-medium">
            Processing Handout
          </p>
          <p className="text-center text-sm text-gray-600 mt-2">
            {processingMessage}
          </p>
        </div>
      </div>
    );
  }

  if (error && !extractedData) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <div className="bg-red-50 p-6 rounded-lg border-2 border-red-200 max-w-md">
          <AlertCircle className="w-8 h-8 text-red-600 mx-auto mb-3" />
          <p className="text-center font-semibold text-gray-900">
            Failed to extract syllabus
          </p>
          <p className="text-center text-sm text-gray-600 mt-2">{error}</p>
          <Button
            onClick={() => selectAllTopics()}
            className="w-full mt-4"
            variant="outline"
          >
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  if (!extractedData || topics.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Card className="max-w-md w-full">
          <CardHeader>
            <AlertCircle className="w-8 h-8 text-amber-600 mx-auto mb-3" />
            <CardTitle className="text-center">No Topics Found</CardTitle>
            <CardDescription className="text-center">
              The handout may not have been parsed yet or contains no structured topics
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-green-50 to-emerald-50 p-6 rounded-lg border-2 border-green-200">
        <div className="flex items-start gap-3">
          <Brain className="w-6 h-6 text-green-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <h3 className="text-lg font-bold text-green-900">Topic Selection</h3>
            <p className="text-sm text-green-700 mt-1">
              Select topics from <span className="font-semibold">"{itemTitle}"</span> syllabus to customize your assessment
            </p>
          </div>
        </div>
      </div>

      {/* Low Confidence Warning */}
      {extractedData?.extraction_metadata?.confidence_score && extractedData.extraction_metadata.confidence_score < 60 && (
        <div className="bg-amber-50 border-2 border-amber-200 rounded-lg p-4">
          <div className="flex gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-900">Limited Information Available</p>
              <p className="text-sm text-amber-800 mt-1">
                The handout could not be fully analyzed. Some topics shown here are based on available content.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Course Info Cards */}
      {extractedData && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <InfoCard
            label="Modules"
            value={extractedData.modules.length}
            icon={BookOpen}
            color="blue"
          />
          <InfoCard
            label="Total Topics"
            value={topics.length}
            icon={Brain}
            color="green"
          />
          <InfoCard
            label="Selected"
            value={selectedTopics.size}
            icon={CheckCircle2}
            color="purple"
          />
        </div>
      )}

      {/* Search & Controls */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Filter & Search</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {/* Search Input */}
            <div className="relative">
              <input
                type="text"
                placeholder="Search topics..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-4 py-2 border-2 border-gray-200 rounded-lg focus:border-green-500 focus:ring-2 focus:ring-green-200 transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2"
                >
                  <X className="w-4 h-4 text-gray-400" />
                </button>
              )}
            </div>

            {/* Difficulty Filter (if available) */}
            {extractedData?.modules && extractedData.modules.length > 0 && (
              <div>
                <label className="text-sm font-semibold text-gray-700 block mb-2">
                  <Filter className="w-3 h-3 inline mr-2" />
                  Difficulty Level (Optional)
                </label>
                <div className="flex gap-2 flex-wrap">
                  {(
                    [
                      { label: 'All Topics', value: 'all' },
                      { label: 'Foundational', value: 'foundational' },
                      { label: 'Intermediate', value: 'intermediate' },
                      { label: 'Advanced', value: 'advanced' },
                    ] as const
                  ).map((level) => (
                    <Badge
                      key={level.value}
                      variant={difficultyFilter === level.value ? 'default' : 'outline'}
                      className="cursor-pointer"
                      onClick={() => setDifficultyFilter(level.value)}
                    >
                      {level.label}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={selectAllTopics}
                className="flex-1"
              >
                {selectedTopics.size === topics.length
                  ? 'Deselect All'
                  : 'Select All'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={clearSelection}
                disabled={selectedTopics.size === 0}
                className="flex-1"
              >
                Clear Selection
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Modules & Topics */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Available Topics by Module ({selectedTopics.size}/{topics.length} selected)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {Object.entries(filteredGroupedTopics).map(([moduleName, moduleTopics]) => {
              const moduleSelected = moduleTopics.every((t) =>
                selectedTopics.has(t)
              );
              const isExpanded = expandedModules.has(moduleName);

              return (
                <div key={moduleName} className="border-2 border-gray-200 rounded-lg overflow-hidden">
                  {/* Module Header */}
                  <button
                    onClick={() => toggleModule(moduleName)}
                    className="w-full p-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-center gap-3 flex-1">
                      <Checkbox
                        checked={moduleSelected}
                        onChange={() => selectModuleTopics(moduleName)}
                        onClick={(e) => e.stopPropagation()}
                      />
                      <div className="text-left">
                        <p className="font-semibold text-gray-900">{moduleName}</p>
                        <p className="text-xs text-gray-600">
                          {moduleTopics.filter((t) => selectedTopics.has(t)).length}/
                          {moduleTopics.length} topics selected
                        </p>
                      </div>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5 text-gray-600" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-gray-600" />
                    )}
                  </button>

                  {/* Module Topics */}
                  {isExpanded && (
                    <div className="px-4 pb-4 space-y-2 border-t-2 border-gray-200 pt-4 bg-gray-50">
                      {moduleTopics.map((topic, idx) => (
                        <label
                          key={idx}
                          className="flex items-center gap-3 p-2 cursor-pointer hover:bg-white rounded transition-colors"
                        >
                          <Checkbox
                            checked={selectedTopics.has(topic)}
                            onChange={() => toggleTopic(topic)}
                          />
                          <span className="text-sm text-gray-700 font-medium">
                            {topic}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Summary */}
      {showSummary && selectedTopics.size > 0 && (
        <Card className="bg-green-50 border-2 border-green-200">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-green-600" />
              Assessment Preview
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div>
                <p className="text-sm font-semibold text-gray-700">Selected Topics</p>
                <div className="flex flex-wrap gap-2 mt-2">
                  {Array.from(selectedTopics).map((topic) => (
                    <Badge key={topic} className="bg-green-600">
                      {topic}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="pt-3 border-t border-green-200">
                <p className="text-sm text-green-800">
                  ✓ Your assessment will include {selectedTopics.size} topic
                  {selectedTopics.size !== 1 ? 's' : ''} from "{itemTitle}"
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

// Helper Component
interface InfoCardProps {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  color: 'blue' | 'green' | 'purple';
}

const InfoCard: React.FC<InfoCardProps> = ({ label, value, icon: Icon, color }) => {
  const colorClasses = {
    blue: 'bg-blue-50 text-blue-900 border-blue-200 text-blue-600',
    green: 'bg-green-50 text-green-900 border-green-200 text-green-600',
    purple: 'bg-purple-50 text-purple-900 border-purple-200 text-purple-600',
  };

  return (
    <Card className={`border-2 ${colorClasses[color]}`}>
      <CardContent className="pt-6">
        <div className="flex items-center gap-3">
          <Icon className="w-6 h-6" />
          <div>
            <p className="text-sm font-semibold opacity-75">{label}</p>
            <p className="text-2xl font-bold">{value}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default TopicSelectionTab;
