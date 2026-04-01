import { api, toSafeRecord, toSafeString } from "@/lib/api";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ChatResponse = {
  text: string;
  raw?: any;
};

export async function aiChat(messages: ChatMessage[]): Promise<ChatResponse> {
  const response = await api<unknown>("/ai/chat", {
    method: "POST",
    body: JSON.stringify({ messages }),
  });

  if (typeof response === "string") {
    return {
      text: toSafeString(response, "I could not generate a response right now."),
      raw: response,
    };
  }

  const payload = toSafeRecord(response);
  const text = toSafeString(
    payload.text ?? payload.answer ?? payload.content ?? payload.message,
    "I could not generate a response right now.",
  );

  return {
    text,
    raw: response,
  };
}
