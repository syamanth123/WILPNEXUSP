import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "./AuthContext";

export default function DemoLogin() {
  const { loginDemo, loading } = useAuth();
  const [role, setRole] = useState<"student" | "faculty">("student");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onLogin() {
    setErr(null);
    setBusy(true);
    try {
      await loginDemo(role);
      window.location.href = role === "faculty" ? "/faculty" : "/";
    } catch (e: any) {
      setErr(e?.message || "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md p-6">
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-xl">Demo Login</CardTitle>
          <div className="text-sm text-muted-foreground">
            Choose a role to enter the Phase-1 working app.
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Button
              variant={role === "student" ? "default" : "outline"}
              onClick={() => setRole("student")}
              type="button"
            >
              Student
            </Button>
            <Button
              variant={role === "faculty" ? "default" : "outline"}
              onClick={() => setRole("faculty")}
              type="button"
            >
              Faculty
            </Button>
            <Badge variant="secondary" className="ml-auto">
              Phase 1
            </Badge>
          </div>

          <Button className="w-full" onClick={onLogin} disabled={busy || loading}>
            {busy ? "Signing in..." : "Sign in"}
          </Button>

          {err && <div className="text-sm text-red-600">{err}</div>}
        </CardContent>
      </Card>
    </div>
  );
}
