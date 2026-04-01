import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Loader2, Sparkles, Save } from "lucide-react";
import MathMarkdown from "@/components/MathMarkdown";
import { generateCollaborativeAnswer } from "@/lib/ai";
import { api } from "@/lib/api";
import { useAuth } from "@/auth/AuthContext";

type Props = {
  doubt: {
    id: string;
    title: string;
    description: string;
    subject?: string;
    category?: string;
    collaborativeAnswerContent?: string | null;
    collaborativeAnswerUpdatedAt?: string | null;
    collaborativeAnswerUpdatedBy?: string | null;
  };
  // pass response contents here
  responses: Array<{ content: string }>;
  // optional: refresh parent after save
  onSaved?: () => void;
};

export default function CollaborativeAnswerCard({ doubt, responses, onSaved }: Props) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [markdown, setMarkdown] = useState<string>(doubt.collaborativeAnswerContent || "");

  const responseTexts = useMemo(
    () => (responses || []).map((r) => String(r.content || "").trim()).filter(Boolean),
    [responses],
  );

  const canGenerate = !!doubt?.title && !!doubt?.description;

  const handleGenerate = async () => {
    if (!canGenerate || loading) return;
    setLoading(true);
    try {
      const result = await generateCollaborativeAnswer({
        title: doubt.title,
        description: doubt.description,
        subject: doubt.subject,
        category: doubt.category,
        responses: responseTexts,
      });

      setMarkdown(result?.answer || "");
    } catch (e) {
      console.error("generateCollaborativeAnswer error", e);
      setMarkdown("Sorry, failed to generate. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToDb = async () => {
    if (!doubt?.id || saving) return;
    setSaving(true);
    try {
      await api(`/doubts/${encodeURIComponent(doubt.id)}`, {
        method: "PATCH",
        body: JSON.stringify({
          collaborative_answer_content: markdown || null,
          collaborative_answer_updated_by: user?.email || "system",
          collaborative_answer_updated_at: new Date().toISOString(),
        }),
      });
      onSaved?.();
    } catch (e) {
      console.error("save collaborative answer error", e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="bg-card border-border overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between gap-3 bg-gradient-to-r from-primary/5 to-transparent">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-primary/10">
            <Sparkles className="w-4 h-4 text-primary" />
          </div>
          <div>
            <div className="text-sm font-semibold text-foreground">Collaborative Answer (AI)</div>
            <div className="text-xs text-muted-foreground">
              Uses doubt + all responses to produce final markdown summary.
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleGenerate}
            disabled={!canGenerate || loading}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Generate"}
          </Button>

          <Button
            size="sm"
            onClick={handleSaveToDb}
            disabled={!markdown.trim() || saving}
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Save
              </>
            )}
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {markdown?.trim() ? (
          <MathMarkdown>{markdown}</MathMarkdown>
        ) : (
          <div className="text-center py-6">
            <Sparkles className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">
              Click <b className="text-foreground">Generate</b> to create a final collaborative summary from all responses.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
