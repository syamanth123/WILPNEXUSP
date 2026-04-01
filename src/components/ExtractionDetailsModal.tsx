/**
 * ExtractionDetailsModal.tsx
 * Displays extracted chapter structure and allows faculty to approve/reject extraction
 */

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  CheckCircle,
  XCircle,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Star,
  Loader2,
} from 'lucide-react';
import { api } from '@/lib/api';

interface Chapter {
  id: string;
  name: string;
  subtopics?: Array<{
    id: string;
    name: string;
  }>;
}

interface ExtractionDetailsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemId: string;
  title: string;
  chaptersStructure?: string; // JSON string
  extractionStatus?: string;
  isPrimary?: boolean;
  onApprovalChange?: () => void;
}

export function ExtractionDetailsModal({
  open,
  onOpenChange,
  itemId,
  title,
  chaptersStructure,
  extractionStatus = 'pending',
  isPrimary = false,
  onApprovalChange,
}: ExtractionDetailsModalProps) {
  const [chapters, setChapters] = useState<Chapter[]>(() => {
    try {
      if (chaptersStructure) {
        const parsed = JSON.parse(chaptersStructure);
        return parsed.chapters || parsed || [];
      }
    } catch {
      // Invalid JSON
    }
    return [];
  });

  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(
    new Set(chapters.slice(0, 2).map(ch => ch.id))
  );
  const [approvalNotes, setApprovalNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const toggleChapter = (chId: string) => {
    setExpandedChapters(prev => {
      const newSet = new Set(prev);
      if (newSet.has(chId)) {
        newSet.delete(chId);
      } else {
        newSet.add(chId);
      }
      return newSet;
    });
  };

  const handleApprove = async () => {
    setIsSubmitting(true);
    try {
      await api(`/knowledge-base/${itemId}/set-extraction-status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'approved',
          notes: approvalNotes,
        }),
      });
      onApprovalChange?.();
      onOpenChange(false);
    } catch (error) {
      console.error('Approval error:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async () => {
    setIsSubmitting(true);
    try {
      await api(`/knowledge-base/${itemId}/set-extraction-status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'rejected',
          notes: approvalNotes,
        }),
      });
      onApprovalChange?.();
      onOpenChange(false);
    } catch (error) {
      console.error('Rejection error:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'rejected':
        return 'bg-red-100 text-red-800 border-red-300';
      case 'needs_review':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      default:
        return 'bg-blue-100 text-blue-800 border-blue-300';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'approved':
        return <CheckCircle className="w-4 h-4" />;
      case 'rejected':
        return <XCircle className="w-4 h-4" />;
      case 'needs_review':
        return <AlertCircle className="w-4 h-4" />;
      default:
        return <AlertCircle className="w-4 h-4" />;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span>Extraction Details</span>
            <Badge className={getStatusColor(extractionStatus)}>
              {getStatusIcon(extractionStatus)}
              <span className="ml-1 capitalize">{extractionStatus.replace('_', ' ')}</span>
            </Badge>
            {isPrimary && (
              <Badge className="bg-purple-100 text-purple-800 border-purple-300">
                <Star className="w-3 h-3 mr-1" />
                Primary
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription className="mt-2">
            {title}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Chapters Structure */}
          <div>
            <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
              📚 Extracted Chapters & Topics
              <Badge variant="outline" className="ml-auto">
                {chapters.length} chapters
              </Badge>
            </h3>

            {chapters.length > 0 ? (
              <div className="space-y-2 border rounded-lg p-4 bg-slate-50">
                {chapters.map(chapter => (
                  <div key={chapter.id} className="border-b last:border-b-0 pb-2 last:pb-0">
                    <button
                      onClick={() => toggleChapter(chapter.id)}
                      className="w-full flex items-center gap-2 p-2 rounded hover:bg-white transition-colors text-left"
                    >
                      {expandedChapters.has(chapter.id) ? (
                        <ChevronDown className="w-4 h-4 text-blue-600" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-gray-400" />
                      )}
                      <span className="font-medium text-sm text-slate-700">
                        {chapter.name}
                      </span>
                      {chapter.subtopics && (
                        <Badge variant="secondary" className="ml-auto text-xs">
                          {chapter.subtopics.length} topics
                        </Badge>
                      )}
                    </button>

                    {expandedChapters.has(chapter.id) && chapter.subtopics && (
                      <div className="ml-6 mt-2 space-y-1 bg-white rounded p-2">
                        {chapter.subtopics.map(subtopic => (
                          <div key={subtopic.id} className="flex items-center gap-2 p-1.5 text-xs">
                            <span className="w-2 h-2 rounded-full bg-blue-400" />
                            <span className="text-slate-600">{subtopic.name}</span>
                            <span className="text-xs text-gray-400 ml-auto font-mono">
                              {subtopic.id}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
                <AlertCircle className="w-4 h-4 text-amber-600 inline mr-2" />
                <span className="text-sm text-amber-800">
                  No chapter structure extracted. AI may not have found structured content.
                </span>
              </div>
            )}
          </div>

          {/* Approval Form */}
          {extractionStatus === 'pending' && (
            <div className="space-y-4 border-t pt-4">
              <div>
                <label className="text-sm font-semibold">Faculty Notes (Optional)</label>
                <Textarea
                  placeholder="e.g., 'Chapter structure looks accurate', 'Please check chapter 3', etc."
                  value={approvalNotes}
                  onChange={e => setApprovalNotes(e.target.value)}
                  className="mt-2 resize-none"
                  rows={3}
                />
              </div>

              <div className="flex gap-2 justify-end">
                <Button
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleReject}
                  disabled={isSubmitting}
                  className="gap-2"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}
                  Reject
                </Button>
                <Button
                  onClick={handleApprove}
                  disabled={isSubmitting}
                  className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                  Approve
                </Button>
              </div>
            </div>
          )}

          {extractionStatus !== 'pending' && (
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <AlertCircle className="w-4 h-4 text-blue-600 inline mr-2" />
              <span className="text-sm text-blue-800">
                This extraction has already been {extractionStatus.replace('_', ' ')}.
              </span>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
