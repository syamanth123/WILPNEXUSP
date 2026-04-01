import { motion } from 'framer-motion';
import { pageVariants, pageTransition } from '@/lib/design-system/animations';
import { ClipboardCheck, Database, GraduationCap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import FacultyAssessmentManager from '../components/FacultyAssessmentManager';

interface FacultyAssessmentsProps {
  onNavigate: (page: string) => void;
}

export default function FacultyAssessments({ onNavigate }: FacultyAssessmentsProps) {
  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={pageTransition} className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-4">
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardContent className="p-5">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                  <GraduationCap className="h-3.5 w-3.5" />
                  Faculty Assessment Workspace
                </div>

                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-gradient-blue">
                    Assessment Management
                  </h1>
                  <p className="mt-1 max-w-2xl text-sm text-slate-600">
                    Create manually authored quizzes, review drafts, publish intentionally, and monitor attempts from one focused workflow.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1">
                    <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" />
                    Manual authoring first
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1">
                    <Database className="h-3.5 w-3.5 text-indigo-600" />
                    AI assist remains optional
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 md:justify-end">
                <Button variant="outline" size="sm" onClick={() => onNavigate('faculty-knowledge-base')}>
                  Manage Source Materials
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="perspective-container grid grid-cols-1 gap-3 md:grid-cols-3">
          <Card className="card-3d stat-glow border-slate-200 bg-white/95 shadow-sm">
            <CardContent className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">Step 1</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">Create and Validate Drafts</p>
              <p className="mt-1 text-xs text-slate-600">Start with manual questions, then optionally use AI assist for refinement.</p>
            </CardContent>
          </Card>
          <Card className="card-3d stat-glow border-slate-200 bg-white/95 shadow-sm">
            <CardContent className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Step 2</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">Publish Intentionally</p>
              <p className="mt-1 text-xs text-slate-600">Only complete drafts become visible to students in assessment workspace.</p>
            </CardContent>
          </Card>
          <Card className="card-3d stat-glow border-slate-200 bg-white/95 shadow-sm">
            <CardContent className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">Step 3</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">Track Attempts</p>
              <p className="mt-1 text-xs text-slate-600">Review learner attempts and use signals to follow up with weak performers.</p>
            </CardContent>
          </Card>
        </div>

        <FacultyAssessmentManager />
      </div>
    </motion.div>
  );
}
