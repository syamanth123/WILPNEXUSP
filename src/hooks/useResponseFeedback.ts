import { api } from "@/lib/api";

export type ResponseFeedback = {
  id: string;
  response_uuid: string;
  rating: number;
  comment: string | null;
  created_at: string;
};

export function getResponseFeedback(responseId: string) {
  return api<ResponseFeedback[]>(`/responses/${responseId}/feedback`, { method: "GET" });
}

export function postResponseFeedback(responseId: string, payload: { rating: number; comment?: string }) {
  return api<ResponseFeedback>(`/responses/${responseId}/feedback`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
