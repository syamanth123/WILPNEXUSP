import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Loader2, ShieldCheck, UserRound, Users } from "lucide-react";

import { api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/auth/AuthContext";
import { cn } from "@/lib/utils";

type Subject = { id: number; code: string; name: string; isActive?: boolean };

function normalizeEmail(v: string) {
  return String(v || "")
    .trim()
    .toLowerCase();
}

export default function AdminSubjects({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { user } = useAuth();
  const { toast } = useToast();

  const isAdmin = String(user?.role || "").toLowerCase() === "admin";

  const [allSubjects, setAllSubjects] = useState<Subject[]>([]);
  const [subjectQuery, setSubjectQuery] = useState("");

  const [tab, setTab] = useState<"student" | "faculty">("student");
  const [email, setEmail] = useState("");
  const [loadedEmail, setLoadedEmail] = useState<string | null>(null);

  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [loadingMapping, setLoadingMapping] = useState(false);
  const [saving, setSaving] = useState(false);

  // Load all active subjects once
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoadingSubjects(true);
        const list = await api<Subject[]>("/subjects", { method: "GET" });
        if (!alive) return;
        setAllSubjects(Array.isArray(list) ? list : []);
      } catch (e: any) {
        toast({
          title: "Failed to load subjects",
          description: e?.message || "Please check backend and try again.",
          variant: "destructive",
        });
      } finally {
        if (alive) setLoadingSubjects(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [toast]);

  const filteredSubjects = useMemo(() => {
    const q = subjectQuery.trim().toLowerCase();
    if (!q) return allSubjects;
    return allSubjects.filter(
      (s) =>
        String(s.name || "").toLowerCase().includes(q) ||
        String(s.code || "").toLowerCase().includes(q),
    );
  }, [allSubjects, subjectQuery]);

  const selectedCount = selected.size;

  async function loadMapping() {
    const targetEmail = normalizeEmail(email);
    if (!targetEmail) {
      toast({ title: "Enter an email", description: "Please enter a user email to load mapping." });
      return;
    }

    try {
      setLoadingMapping(true);
      const res = await api<{ email: string; targetRole: string; subjects: Subject[] }>(
        `/admin/users/${encodeURIComponent(targetEmail)}/subjects?role=${tab}`,
        { method: "GET" },
      );

      const ids = new Set<number>((res?.subjects || []).map((s) => Number(s.id)).filter((x) => Number.isFinite(x)));
      setSelected(ids);
      setLoadedEmail(targetEmail);

      toast({
        title: "Loaded",
        description:
          (tab === "student" ? "Student enrollments" : "Faculty taught subjects") +
          ` loaded for ${targetEmail}.`,
      });
    } catch (e: any) {
      setLoadedEmail(null);
      setSelected(new Set());
      toast({
        title: "Failed to load mapping",
        description: e?.message || "User not found / not admin / backend issue.",
        variant: "destructive",
      });
    } finally {
      setLoadingMapping(false);
    }
  }

  async function saveMapping() {
    const targetEmail = normalizeEmail(email);
    if (!targetEmail) {
      toast({ title: "Enter an email", description: "Please enter a user email to save mapping." });
      return;
    }

    // Light client validation: ensure IDs exist in current subject list
    const validIds = new Set(allSubjects.map((s) => Number(s.id)));
    const subjectIds = Array.from(selected).filter((id) => validIds.has(id));

    try {
      setSaving(true);
      await api(
        `/admin/users/${encodeURIComponent(targetEmail)}/subjects?role=${tab}`,
        {
          method: "PUT",
          body: JSON.stringify({ subjectIds }),
        },
      );

      setLoadedEmail(targetEmail);
      toast({
        title: "Saved",
        description:
          (tab === "student" ? "Enrollments" : "Teaching subjects") +
          ` updated for ${targetEmail}.`,
      });
    } catch (e: any) {
      toast({
        title: "Save failed",
        description: e?.message || "Check backend logs and try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function clear() {
    setSelected(new Set());
    setLoadedEmail(null);
  }

  if (!isAdmin) {
    return (
      <div className="max-w-5xl mx-auto p-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5" /> Admin Console
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">You don’t have access to this page.</p>
            <div className="flex gap-2">
              <Button onClick={() => onNavigate("home")} variant="default">
                Go Home
              </Button>
              <Button onClick={() => onNavigate("profile")} variant="outline">
                Profile
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <Card>
        <CardHeader className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5" /> Admin: Subject Mapping
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Manage <b>student enrollments</b> and <b>faculty taught subjects</b>. This controls what doubts a user can
            create, view, and answer.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs value={tab} onValueChange={(v: any) => { setTab(v); clear(); }}>
            <TabsList>
              <TabsTrigger value="student" className="flex items-center gap-2">
                <Users className="w-4 h-4" /> Students
              </TabsTrigger>
              <TabsTrigger value="faculty" className="flex items-center gap-2">
                <UserRound className="w-4 h-4" /> Faculty
              </TabsTrigger>
            </TabsList>

            <TabsContent value="student" className="mt-4">
              <div className="text-sm text-muted-foreground">Edit which subjects a student is enrolled in.</div>
            </TabsContent>
            <TabsContent value="faculty" className="mt-4">
              <div className="text-sm text-muted-foreground">Edit which subjects a faculty member teaches.</div>
            </TabsContent>
          </Tabs>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="text-sm font-medium">User Email</label>
              <Input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={tab === "student" ? "student@email.com" : "faculty@email.com"}
                className="mt-1"
              />
              {loadedEmail && (
                <div className="mt-2 text-xs text-muted-foreground">
                  Loaded: <span className="font-medium">{loadedEmail}</span>
                </div>
              )}
            </div>
            <div className="flex md:justify-end items-end gap-2">
              <Button
                onClick={loadMapping}
                variant="outline"
                disabled={loadingMapping}
                className="w-full md:w-auto"
              >
                {loadingMapping ? <Loader2 className="w-4 h-4 animate-spin" /> : "Load"}
              </Button>
              <Button
                onClick={saveMapping}
                disabled={saving}
                className="w-full md:w-auto"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Selected: {selectedCount}</Badge>
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Set(allSubjects.map((s) => s.id)))}>
              Select all
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div className="md:col-span-2">
              <label className="text-sm font-medium">Search Subjects</label>
              <Input
                value={subjectQuery}
                onChange={(e) => setSubjectQuery(e.target.value)}
                placeholder="Type DBMS, OOP, code..."
                className="mt-1"
              />
            </div>
            <div className="md:text-right">
              <Button variant="outline" size="sm" onClick={() => onNavigate("profile")}
                className="w-full md:w-auto">
                Back to Profile
              </Button>
            </div>
          </div>

          <div
            className={cn(
              "border rounded-lg p-3 max-h-[420px] overflow-auto",
              (loadingSubjects || allSubjects.length === 0) && "opacity-70",
            )}
          >
            {loadingSubjects ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading subjects...
              </div>
            ) : filteredSubjects.length === 0 ? (
              <div className="text-sm text-muted-foreground">No subjects match your search.</div>
            ) : (
              <div className="space-y-2">
                {filteredSubjects.map((s) => {
                  const checked = selected.has(Number(s.id));
                  return (
                    <label
                      key={s.id}
                      className="flex items-start gap-3 p-2 rounded-md hover:bg-muted/50 cursor-pointer"
                    >
                      <Checkbox checked={checked} onCheckedChange={() => toggle(Number(s.id))} />
                      <div className="leading-tight">
                        <div className="text-sm font-medium">{s.name}</div>
                        <div className="text-xs text-muted-foreground">{s.code}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="text-xs text-muted-foreground">
            Tip: Use <b>Load</b> before editing an existing user mapping.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
