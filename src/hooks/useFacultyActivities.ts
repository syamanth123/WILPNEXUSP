import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export interface FacultyActivity {
  id: string;
  faculty_id: string;
  action_type: string;
  doubt_title: string;
  doubt_id: string | null;
  created_at: string;
}

const ACTION_LABELS: Record<string, string> = {
  answered: "Answered",
  verified: "Verified answer on",
  marked_faq: "Marked as FAQ",
  resolved: "Resolved",
  requested_info: "Requested more info on",
  assigned: "Assigned",
};

function getStatus(err: any) {
  return Number(err?.statusCode ?? err?.status ?? 0);
}

export const useFacultyActivities = () => {
  const [activities, setActivities] = useState<FacultyActivity[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchActivities = async () => {
    try {
      setLoading(true);

      const data = await api<FacultyActivity[] | any>(`/faculty/activities?limit=5`, {
        method: "GET",
      });

      setActivities(Array.isArray(data) ? data : []);
    } catch (err: any) {
      const status = getStatus(err);

      // ✅ Endpoint not implemented yet → keep UI calm
      if (status === 404) {
        setActivities([]);
        return;
      }

      console.error("Error fetching faculty activities:", err);
      setActivities([]);
    } finally {
      setLoading(false);
    }
  };

  const addActivity = async (actionType: string, doubtTitle: string, doubtId?: string) => {
    try {
      await api(`/faculty/activities`, {
        method: "POST",
        body: JSON.stringify({
          action_type: actionType,
          doubt_title: doubtTitle,
          doubt_id: doubtId ?? null,
        }),
      });

      await fetchActivities();
    } catch (err: any) {
      const status = getStatus(err);

      // ✅ Endpoint not implemented yet → no-op
      if (status === 404) return;

      console.error("Error adding faculty activity:", err);
    }
  };

  const getActionLabel = (actionType: string) => ACTION_LABELS[actionType] || actionType;

  const getRelativeTime = (timestamp: string) => {
    const now = new Date();
    const then = new Date(timestamp);
    const diffMs = now.getTime() - then.getTime();

    const mins = Math.floor(diffMs / 60000);
    const hours = Math.floor(diffMs / 3600000);
    const days = Math.floor(diffMs / 86400000);

    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins} minute${mins > 1 ? "s" : ""} ago`;
    if (hours < 24) return `${hours} hour${hours > 1 ? "s" : ""} ago`;
    return `${days} day${days > 1 ? "s" : ""} ago`;
  };

  useEffect(() => {
    fetchActivities();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    activities,
    loading,
    addActivity,
    getActionLabel,
    getRelativeTime,
    refetch: fetchActivities,
  };
};
