import React, { useState } from 'react';
import {
  Card, CardContent, CardHeader, CardTitle, CardDescription
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  BookOpen, BookMarked, FileText, Lightbulb, Target, Award, CheckCircle2,
  Layers, Zap, Share2, Download, GraduationCap, ClipboardList, Paperclip,
  AlertCircle, ChevronDown, ChevronUp, Globe, Clock, User, Calendar,
} from 'lucide-react';
import { HandoutExtractionData } from '@/hooks/useHandoutExtraction';
import { cn } from '@/lib/utils';

interface HandoutExtractionViewerProps {
  data: HandoutExtractionData;
  itemTitle?: string;
  onClose?: () => void;
}

const HandoutExtractionViewer: React.FC<HandoutExtractionViewerProps> = ({
  data,
  itemTitle,
  onClose,
}) => {
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    overview: true,
    modules: true,
    weightage: false,
    textbooks: false,
    resources: false,
    assessment: false,
  });

  const toggleSection = (section: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 p-4">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-50 to-purple-50 p-6 rounded-lg border-2 border-blue-200">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-3xl font-bold text-blue-900">
              📋 Handout Extraction Report
            </h2>
            <p className="text-sm text-blue-700 mt-2">
              AI-extracted course structure, materials, and assessment information
            </p>
          </div>
          {onClose && (
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
          )}
        </div>

        {/* Confidence Score */}
        <div className="mt-4 p-3 bg-white rounded-lg border border-blue-200">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sm text-gray-700">
              Extraction Confidence Score
            </span>
            <div className="flex items-center gap-2">
              <div className="w-48 h-3 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-yellow-500 to-green-500"
                  style={{
                    width: `${data.extraction_metadata?.confidence_score || 0}%`,
                  }}
                />
              </div>
              <span className="font-bold text-lg text-gray-800">
                {data.extraction_metadata?.confidence_score || 0}%
              </span>
            </div>
          </div>
          <p className="text-xs text-gray-600 mt-2">
            Extracted {new Date(data.extraction_metadata?.extracted_at).toLocaleDateString()}
          </p>
        </div>
      </div>

      {/* Course Overview */}
      <SectionCard
        title="📚 Course Overview"
        icon={BookMarked}
        isExpanded={expandedSections.overview}
        onToggle={() => toggleSection('overview')}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <p className="text-sm font-semibold text-gray-600">Course Name</p>
            <p className="text-lg font-bold text-gray-900 mt-1">
              {data.course_overview?.course_name}
            </p>
          </div>
          {data.course_overview?.course_code && (
            <div>
              <p className="text-sm font-semibold text-gray-600">Course Code</p>
              <p className="text-lg font-mono font-bold text-blue-700 mt-1">
                {data.course_overview.course_code}
              </p>
            </div>
          )}
          <div>
            <p className="text-sm font-semibold text-gray-600">Level</p>
            <Badge className="mt-1">
              <GraduationCap className="w-3 h-3 mr-1" />
              {data.course_overview?.level}
            </Badge>
          </div>
          {data.course_overview?.credits && (
            <div>
              <p className="text-sm font-semibold text-gray-600">Credits</p>
              <p className="text-lg font-bold text-green-700 mt-1">
                {data.course_overview.credits}
              </p>
            </div>
          )}
        </div>

        {data.course_overview?.prerequisites && data.course_overview.prerequisites.length > 0 && (
          <div className="mt-4 pt-4 border-t">
            <p className="text-sm font-semibold text-gray-600 mb-2">Prerequisites</p>
            <div className="flex flex-wrap gap-2">
              {data.course_overview.prerequisites.map((prereq, idx) => (
                <Badge key={idx} variant="secondary" className="bg-amber-100 text-amber-900">
                  {prereq}
                </Badge>
              ))}
            </div>
          </div>
        )}
      </SectionCard>

      {/* Learning Objectives */}
      <SectionCard
        title="🎯 Learning Objectives"
        icon={Target}
        subtitle={`${data.learning_objectives?.length || 0} objectives`}
        isExpanded={expandedSections.objectives ?? true}
        onToggle={() => toggleSection('objectives')}
      >
        <div className="space-y-2">
          {data.learning_objectives?.map((objective, idx) => (
            <div key={idx} className="flex gap-3 p-3 bg-blue-50 rounded-lg">
              <CheckCircle2 className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-gray-800">{objective}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Course Modules */}
      <SectionCard
        title="📖 Course Modules"
        icon={Layers}
        subtitle={`${data.modules?.length || 0} modules`}
        isExpanded={expandedSections.modules}
        onToggle={() => toggleSection('modules')}
      >
        <div className="space-y-4">
          {data.modules?.map((module, idx) => (
            <div key={idx} className="border-2 border-purple-200 rounded-lg p-4 bg-purple-50">
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="text-lg font-bold text-purple-900">
                    Module {module.module_number}: {module.module_name}
                  </h4>
                  {module.duration && (
                    <p className="text-sm text-purple-700 mt-1">
                      <Clock className="w-3 h-3 inline mr-1" />
                      Duration: {module.duration}
                    </p>
                  )}
                </div>
              </div>

              {module.topics && module.topics.length > 0 && (
                <div className="mt-3">
                  <p className="text-sm font-semibold text-gray-700">Topics ({module.topics.length})</p>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {module.topics.map((topic, topicIdx) => (
                      <Badge key={topicIdx} variant="outline" className="bg-white">
                        {topic}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {module.key_concepts && module.key_concepts.length > 0 && (
                <div className="mt-3">
                  <p className="text-sm font-semibold text-gray-700">Key Concepts</p>
                  <p className="text-sm text-gray-600 mt-1">
                    {module.key_concepts.join(', ')}
                  </p>
                </div>
              )}

              {module.learning_outcomes && module.learning_outcomes.length > 0 && (
                <div className="mt-3">
                  <p className="text-sm font-semibold text-gray-700">Learning Outcomes</p>
                  <ul className="text-sm text-gray-600 mt-1 space-y-1">
                    {module.learning_outcomes.map((outcome, outIdx) => (
                      <li key={outIdx} className="flex gap-2">
                        <span className="text-purple-600">•</span>
                        <span>{outcome}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Weightage/Marks Distribution */}
      {data.weightage && data.weightage.length > 0 && (
        <SectionCard
          title="⚖️ Weightage & Marks Distribution"
          icon={Award}
          subtitle={`${data.weightage.length} components`}
          isExpanded={expandedSections.weightage}
          onToggle={() => toggleSection('weightage')}
        >
          <div className="space-y-3">
            {data.weightage.map((comp, idx) => (
              <div key={idx} className="flex items-center justify-between p-3 bg-orange-50 rounded-lg border border-orange-200">
                <div className="flex-1">
                  <p className="font-semibold text-gray-900">{comp.component}</p>
                  {comp.description && (
                    <p className="text-sm text-gray-600 mt-1">{comp.description}</p>
                  )}
                </div>
                <div className="text-right ml-4">
                  <p className="text-2xl font-bold text-orange-600">
                    {comp.weightage_percentage}%
                  </p>
                  {comp.total_marks > 0 && (
                    <p className="text-sm text-gray-600">{comp.total_marks} marks</p>
                  )}
                </div>
              </div>
            ))}

            {/* Pie Chart */}
            <div className="mt-6 p-4 bg-white rounded-lg border-2 border-orange-200">
              <p className="font-semibold text-gray-900 mb-4">Weightage Breakdown</p>
              <div className="flex flex-wrap gap-3">
                {data.weightage.map((comp, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <div
                      className="w-4 h-4 rounded-full"
                      style={{
                        backgroundColor: `hsl(${(idx * 360) / data.weightage.length}, 70%, 60%)`,
                      }}
                    />
                    <span className="text-sm text-gray-700">
                      {comp.component}: {comp.weightage_percentage}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </SectionCard>
      )}

      {/* Textbooks */}
      {data.textbooks && data.textbooks.length > 0 && (
        <SectionCard
          title="📚 Primary Textbooks"
          icon={BookOpen}
          subtitle={`${data.textbooks.length} textbook${data.textbooks.length !== 1 ? 's' : ''}`}
          isExpanded={expandedSections.textbooks}
          onToggle={() => toggleSection('textbooks')}
        >
          <div className="space-y-3">
            {data.textbooks.map((book, idx) => (
              <div key={idx} className="p-4 bg-emerald-50 rounded-lg border border-emerald-200">
                <div className="flex gap-3">
                  <BookMarked className="w-5 h-5 text-emerald-700 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-semibold text-gray-900">{book.title}</p>
                    <p className="text-sm text-gray-600 mt-1">
                      by <span className="font-medium">{book.author}</span>
                    </p>
                    <div className="flex gap-4 mt-2 flex-wrap">
                      {book.edition && (
                        <Badge variant="secondary" className="bg-white text-xs">
                          Edition: {book.edition}
                        </Badge>
                      )}
                      {book.publication_year && (
                        <Badge variant="secondary" className="bg-white text-xs">
                          <Calendar className="w-3 h-3 mr-1" />
                          {book.publication_year}
                        </Badge>
                      )}
                      {book.isbn && (
                        <Badge variant="secondary" className="bg-white text-xs">
                          ISBN: {book.isbn}
                        </Badge>
                      )}
                    </div>
                    {book.relevant_chapters && book.relevant_chapters.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-emerald-200">
                        <p className="text-xs font-semibold text-gray-700">Relevant Chapters:</p>
                        <p className="text-sm text-gray-600 mt-1">
                          {book.relevant_chapters.join(', ')}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* Reference Books & Online Resources */}
      {(data.reference_books?.length > 0 || data.online_resources?.length > 0) && (
        <SectionCard
          title="🔗 Resources & References"
          icon={Paperclip}
          isExpanded={expandedSections.resources}
          onToggle={() => toggleSection('resources')}
        >
          <div className="space-y-6">
            {data.reference_books && data.reference_books.length > 0 && (
              <div>
                <h4 className="font-semibold text-gray-900 mb-3">Reference Books</h4>
                <div className="space-y-2">
                  {data.reference_books.map((book, idx) => (
                    <div key={idx} className="p-3 bg-blue-50 rounded-lg border border-blue-200">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-semibold text-gray-900">{book.title}</p>
                          <p className="text-sm text-gray-600">{book.author}</p>
                          {book.relevance && (
                            <p className="text-sm text-blue-700 mt-1">{book.relevance}</p>
                          )}
                        </div>
                        <Badge variant="outline" className="text-xs capitalize">
                          {book.type}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {data.online_resources && data.online_resources.length > 0 && (
              <div>
                <h4 className="font-semibold text-gray-900 mb-3">Online Resources</h4>
                <div className="space-y-2">
                  {data.online_resources.map((resource, idx) => (
                    <div key={idx} className="p-3 bg-cyan-50 rounded-lg border border-cyan-200 flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <Globe className="w-4 h-4 text-cyan-600" />
                          <p className="font-semibold text-gray-900">{resource.name}</p>
                        </div>
                        {resource.description && (
                          <p className="text-sm text-gray-600 mt-1">{resource.description}</p>
                        )}
                        {resource.url && (
                          <a
                            href={resource.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-cyan-600 hover:text-cyan-800 mt-1 inline-block"
                          >
                            {resource.url}
                          </a>
                        )}
                      </div>
                      <Badge variant="outline" className="text-xs ml-2">
                        {resource.access_type}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </SectionCard>
      )}

      {/* Assessment Methods & Evaluation */}
      {(data.assessment_methods?.length > 0 || data.evaluation_criteria?.length > 0) && (
        <SectionCard
          title="✅ Assessment & Evaluation"
          icon={ClipboardList}
          isExpanded={expandedSections.assessment}
          onToggle={() => toggleSection('assessment')}
        >
          <div className="space-y-6">
            {data.assessment_methods && data.assessment_methods.length > 0 && (
              <div>
                <h4 className="font-semibold text-gray-900 mb-3">Assessment Methods</h4>
                <div className="space-y-2">
                  {data.assessment_methods.map((method, idx) => (
                    <div key={idx} className="p-3 bg-indigo-50 rounded-lg border border-indigo-200">
                      <p className="font-semibold text-gray-900">{method.type}</p>
                      <p className="text-sm text-gray-600 mt-1">Format: {method.format}</p>
                      {method.duration && (
                        <p className="text-sm text-gray-600">Duration: {method.duration}</p>
                      )}
                      {method.description && (
                        <p className="text-sm text-indigo-700 mt-2">{method.description}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {data.evaluation_criteria && data.evaluation_criteria.length > 0 && (
              <div>
                <h4 className="font-semibold text-gray-900 mb-3">Grading Rubric</h4>
                <div className="space-y-2">
                  {data.evaluation_criteria.map((criterion, idx) => (
                    <div key={idx} className="p-4 bg-gray-50 rounded-lg border-2 border-gray-200">
                      <p className="font-semibold text-gray-900">{criterion.criteria}</p>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2">
                        {[
                          { label: 'Excellent', value: criterion.excellent, color: 'text-green-700' },
                          { label: 'Good', value: criterion.good, color: 'text-blue-700' },
                          { label: 'Satisfactory', value: criterion.satisfactory, color: 'text-yellow-700' },
                          { label: 'Needs Improvement', value: criterion.needs_improvement, color: 'text-red-700' },
                        ].map((grade, gradIdx) => (
                          <div key={gradIdx} className="text-center p-2 bg-white rounded border">
                            <p className="text-xs font-bold text-gray-700">{grade.label}</p>
                            <p className={`text-sm font-semibold mt-1 ${grade.color}`}>{grade.value}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </SectionCard>
      )}

      {/* Footer Actions */}
      <div className="flex gap-3">
        <Button className="flex-1 bg-gradient-to-r from-blue-600 to-purple-600">
          <Download className="w-4 h-4 mr-2" />
          Download as PDF
        </Button>
        <Button className="flex-1" variant="outline">
          <Share2 className="w-4 h-4 mr-2" />
          Share Extraction
        </Button>
      </div>
    </div>
  );
};

// Helper Component
interface SectionCardProps {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  subtitle?: string;
  isExpanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

const SectionCard: React.FC<SectionCardProps> = ({
  title,
  icon: Icon,
  subtitle,
  isExpanded,
  onToggle,
  children,
}) => {
  return (
    <Card className="border-2">
      <CardHeader
        className="cursor-pointer hover:bg-gray-50 transition-colors"
        onClick={onToggle}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Icon className="w-6 h-6 text-blue-600" />
            <div>
              <CardTitle className="text-lg">{title}</CardTitle>
              {subtitle && <CardDescription>{subtitle}</CardDescription>}
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onToggle();
            }}
          >
            {isExpanded ? (
              <ChevronUp className="w-5 h-5" />
            ) : (
              <ChevronDown className="w-5 h-5" />
            )}
          </Button>
        </div>
      </CardHeader>

      {isExpanded && <CardContent className="border-t">{children}</CardContent>}
    </Card>
  );
};

export default HandoutExtractionViewer;
