import { api } from "@/lib/api";

export async function generateCollaborativeAnswer(payload: {
  title: string;
  description: string;
  subject?: string;
  category?: string;
  responses?: string[];
}) {
  // returns { answer: "markdown..." }
  return api<{ answer: string }>("/ai/collaborative-answer", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
