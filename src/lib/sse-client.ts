/**
 * Reusable SSE (Server-Sent Events) streaming client for AI endpoints.
 * Handles ReadableStream parsing, [DONE] sentinel, and abort control.
 */
import { getToken } from "@/lib/api";

export interface SSEStreamOptions {
  url: string;
  body: Record<string, unknown>;
  onChunk: (text: string) => void;
  onMetadata?: (meta: Record<string, unknown>) => void;
  onDone?: (fullContent: string) => void;
  onError?: (error: Error) => void;
  signal?: AbortSignal;
  timeout?: number;
}

const API_BASE = import.meta.env.VITE_API_URL || "/api";

export async function streamSSE({
  url,
  body,
  onChunk,
  onMetadata,
  onDone,
  onError,
  signal,
  timeout = 30_000,
}: SSEStreamOptions): Promise<string> {
  const token = getToken();
  const controller = new AbortController();
  const effectiveSignal = signal || controller.signal;

  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(`${API_BASE}${url}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        Accept: "text/event-stream",
      },
      body: JSON.stringify(body),
      signal: effectiveSignal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "Unknown error");
      throw new Error(`SSE request failed (${response.status}): ${errorText}`);
    }

    if (!response.body) {
      throw new Error("Response body is not available for streaming");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullContent = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(":")) continue;

        // Handle SSE "data:" prefix
        const payload = trimmed.startsWith("data:") ? trimmed.slice(5).trim() : trimmed;

        if (payload === "[DONE]") {
          onDone?.(fullContent);
          return fullContent;
        }

        try {
          const parsed = JSON.parse(payload) as Record<string, unknown>;

          // Check for error
          if (parsed.error) {
            throw new Error(String(parsed.error));
          }

          // Extract text content
          const text =
            (parsed.text as string) ||
            (parsed.content as string) ||
            (parsed.delta as string) ||
            (parsed.candidates as any)?.[0]?.content?.parts?.[0]?.text ||
            "";

          if (text) {
            fullContent += text;
            onChunk(text);
          }

          // Extract metadata (non-text fields)
          const metaKeys = ["answerMode", "messageType", "provider", "sources", "references", "suggestedNextStep"];
          const hasMeta = metaKeys.some((k) => k in parsed);
          if (hasMeta) {
            onMetadata?.(parsed);
          }
        } catch (parseError) {
          // Non-JSON line — treat as raw text chunk
          if (payload.length > 0 && payload !== "[DONE]") {
            fullContent += payload;
            onChunk(payload);
          }
        }
      }
    }

    // Process remaining buffer
    if (buffer.trim() && buffer.trim() !== "[DONE]") {
      fullContent += buffer.trim();
      onChunk(buffer.trim());
    }

    onDone?.(fullContent);
    return fullContent;
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    if (err.name === "AbortError") {
      onError?.(new Error("Request timed out or was cancelled"));
    } else {
      onError?.(err);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
