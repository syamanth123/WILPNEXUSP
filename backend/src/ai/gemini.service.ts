import { Injectable, Logger } from "@nestjs/common";

export type GeminiModelPreference = "fast" | "complex" | "auto";

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type GeminiContent = {
  role: "user" | "model";
  parts: Array<{ text: string }>;
};

type GeminiGenerationConfig = {
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: "application/json" | "text/plain";
};

type GeminiRequest = {
  messages?: any[];
  userPrompt?: string;
  systemPrompt?: string;
  temperature?: number;
  maxOutputTokens?: number;
  preference?: GeminiModelPreference;
  responseMimeType?: "application/json" | "text/plain";
  allowFallback?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
};

type GeminiStreamRequest = {
  messages: any[];
  systemPrompt?: string;
  temperature?: number;
  preference?: GeminiModelPreference;
  allowFallback?: boolean;
  signal?: AbortSignal;
  onToken: (token: string) => void;
};

type GeminiError = Error & {
  status?: number;
  model?: string;
  isTimeout?: boolean;
};

@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);
  private readonly baseModelUrl = "https://generativelanguage.googleapis.com/v1beta/models";

  getApiKey(): string {
    const key = String(process.env.GEMINI_API_KEY || "").trim();
    if (!key) {
      throw new Error("GEMINI_API_KEY is not configured");
    }
    return key;
  }

  getFastModel(): string {
    return String(process.env.GEMINI_MODEL_FAST || "gemini-2.5-flash").trim();
  }

  getProModel(): string {
    return String(process.env.GEMINI_MODEL_PRO || process.env.GEMINI_MODEL || "gemini-2.5-pro").trim();
  }

  getFastTimeoutMs(): number {
    return this.parseTimeout(process.env.GEMINI_TIMEOUT_FAST_MS, process.env.GEMINI_REQUEST_TIMEOUT_MS, 8000);
  }

  getProTimeoutMs(): number {
    return this.parseTimeout(process.env.GEMINI_TIMEOUT_PRO_MS, process.env.GEMINI_REQUEST_TIMEOUT_MS, 18000);
  }

  async generateFromMessages(params: GeminiRequest): Promise<string> {
    return this.generateText(params);
  }

  async generateText(params: GeminiRequest): Promise<string> {
    const messages = this.normalizeMessages(params.messages || []);
    if (!messages.length && params.userPrompt) {
      messages.push({ role: "user", content: String(params.userPrompt) });
    }

    if (!messages.length) {
      throw new Error("No valid prompt/messages provided to Gemini");
    }

    const preference = this.resolvePreference(params.preference, messages, params.userPrompt);
    const primaryModel = this.modelForPreference(preference);
    const fallbackModel = primaryModel === this.getFastModel() ? this.getProModel() : this.getFastModel();
    const canFallback = params.allowFallback !== false && fallbackModel !== primaryModel;

    const generationConfig: GeminiGenerationConfig = {
      temperature:
        typeof params.temperature === "number"
          ? params.temperature
          : primaryModel === this.getFastModel()
            ? 0.6
            : 0.25,
      maxOutputTokens: params.maxOutputTokens,
      responseMimeType: params.responseMimeType,
    };

    try {
      return await this.generateOnce({
        model: primaryModel,
        messages,
        systemPrompt: params.systemPrompt,
        generationConfig,
        timeoutMs: params.timeoutMs || this.timeoutForModel(primaryModel),
        signal: params.signal,
      });
    } catch (primaryErr: any) {
      if (!canFallback || !this.isRecoverable(primaryErr)) {
        throw this.toSafeError(primaryErr);
      }

      this.logger.warn(`Primary Gemini model ${primaryModel} failed, retrying with ${fallbackModel}`);

      try {
        return await this.generateOnce({
          model: fallbackModel,
          messages,
          systemPrompt: params.systemPrompt,
          generationConfig,
          timeoutMs: params.timeoutMs || this.timeoutForModel(fallbackModel),
          signal: params.signal,
        });
      } catch (fallbackErr: any) {
        this.logger.error(
          `Gemini fallback failed (${primaryModel} -> ${fallbackModel}): ${fallbackErr?.message || fallbackErr}`,
        );
        throw this.toSafeError(fallbackErr);
      }
    }
  }

  async generateJson<T>(params: GeminiRequest): Promise<T> {
    const raw = await this.generateText({
      ...params,
      responseMimeType: "application/json",
      temperature: typeof params.temperature === "number" ? params.temperature : 0.1,
      allowFallback: params.allowFallback !== false,
    });
    return this.parseJson<T>(raw);
  }

  async streamFromMessages(params: GeminiStreamRequest): Promise<void> {
    const messages = this.normalizeMessages(params.messages || []);
    if (!messages.length) {
      throw new Error("No valid messages provided for Gemini streaming");
    }

    const preference = this.resolvePreference(params.preference, messages);
    const primaryModel = this.modelForPreference(preference);
    const fallbackModel = primaryModel === this.getFastModel() ? this.getProModel() : this.getFastModel();
    const canFallback = params.allowFallback !== false && fallbackModel !== primaryModel;

    let emitted = 0;
    const onToken = (token: string) => {
      if (!token) return;
      emitted += 1;
      params.onToken(token);
    };

    try {
      await this.streamOnce({
        model: primaryModel,
        messages,
        systemPrompt: params.systemPrompt,
        temperature: params.temperature,
        timeoutMs: this.timeoutForModel(primaryModel),
        signal: params.signal,
        onToken,
      });
      return;
    } catch (primaryErr: any) {
      if (emitted > 0 || !canFallback || !this.isRecoverable(primaryErr)) {
        throw this.toSafeError(primaryErr);
      }

      this.logger.warn(`Gemini stream fallback: ${primaryModel} -> ${fallbackModel}`);

      await this.streamOnce({
        model: fallbackModel,
        messages,
        systemPrompt: params.systemPrompt,
        temperature: params.temperature,
        timeoutMs: this.timeoutForModel(fallbackModel),
        signal: params.signal,
        onToken,
      });
    }
  }

  parseJson<T>(raw: string): T {
    const text = String(raw || "").trim();
    if (!text) {
      throw new Error("Empty JSON response from Gemini");
    }

    try {
      return JSON.parse(text) as T;
    } catch {}

    let cleanText = text;
    const fenceRegex = /```(?:json)?\s*([\s\S]*?)\s*```/i;
    const match = text.match(fenceRegex);
    if (match && match[1]) {
      cleanText = match[1].trim();
      try {
        return JSON.parse(cleanText) as T;
      } catch {}
    }

    const objectMatch = text.match(/\{[\s\S]*\}/);
    if (objectMatch) {
      try {
        return JSON.parse(objectMatch[0]) as T;
      } catch {}
    }

    const arrayMatch = text.match(/\[[\s\S]*\]/);
    if (arrayMatch) {
      try {
        return JSON.parse(arrayMatch[0]) as T;
      } catch {}
    }

    throw new Error("Gemini returned malformed JSON");
  }

  private async generateOnce(params: {
    model: string;
    messages: ChatMessage[];
    systemPrompt?: string;
    generationConfig: GeminiGenerationConfig;
    timeoutMs: number;
    signal?: AbortSignal;
  }): Promise<string> {
    const apiKey = this.getApiKey();
    const url = `${this.baseModelUrl}/${params.model}:generateContent?key=${apiKey}`;

    const contents = this.toGeminiContents(params.messages);
    const body: Record<string, any> = {
      contents,
      generationConfig: this.cleanGenerationConfig(params.generationConfig),
    };

    const systemPrompt = String(params.systemPrompt || "").trim();
    if (systemPrompt) {
      body.system_instruction = { parts: [{ text: systemPrompt }] };
    }

    const response = await this.fetchWithTimeout(
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      params.timeoutMs,
      params.signal,
    );

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw this.createGeminiError(
        `Gemini request failed (${response.status}) for model ${params.model}: ${text.slice(0, 200) || response.statusText}`,
        { status: response.status, model: params.model },
      );
    }

    const data: any = await response.json().catch(() => null);
    if (!data) {
      throw this.createGeminiError("Invalid JSON payload from Gemini", { model: params.model });
    }

    const extracted = this.extractText(data);
    if (!extracted) {
      throw this.createGeminiError("Gemini returned empty content", { model: params.model });
    }

    return extracted;
  }

  private async streamOnce(params: {
    model: string;
    messages: ChatMessage[];
    systemPrompt?: string;
    temperature?: number;
    timeoutMs: number;
    signal?: AbortSignal;
    onToken: (token: string) => void;
  }): Promise<void> {
    const apiKey = this.getApiKey();
    const url = `${this.baseModelUrl}/${params.model}:streamGenerateContent?alt=sse&key=${apiKey}`;

    const body: Record<string, any> = {
      contents: this.toGeminiContents(params.messages),
      generationConfig: {
        temperature:
          typeof params.temperature === "number"
            ? params.temperature
            : params.model === this.getFastModel()
              ? 0.7
              : 0.3,
      },
    };

    const systemPrompt = String(params.systemPrompt || "").trim();
    if (systemPrompt) {
      body.system_instruction = { parts: [{ text: systemPrompt }] };
    }

    const response = await this.fetchWithTimeout(
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      params.timeoutMs,
      params.signal,
    );

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw this.createGeminiError(
        `Gemini stream failed (${response.status}) for model ${params.model}: ${text.slice(0, 200) || response.statusText}`,
        { status: response.status, model: params.model },
      );
    }

    await this.consumeSse(response, (parsed) => {
      const parts = parsed?.candidates?.[0]?.content?.parts;
      if (!Array.isArray(parts)) return;
      for (const part of parts) {
        if (part?.thought) continue;
        if (typeof part?.text === "string" && part.text.length > 0) {
          params.onToken(part.text);
        }
      }
    });
  }

  private async fetchWithTimeout(
    url: string,
    init: RequestInit,
    timeoutMs: number,
    externalSignal?: AbortSignal,
  ): Promise<Response> {
    const controller = new AbortController();

    let timeoutHandle: NodeJS.Timeout | null = null;
    let timedOut = false;

    const onExternalAbort = () => {
      if (!controller.signal.aborted) controller.abort();
    };

    try {
      if (externalSignal) {
        if (externalSignal.aborted) {
          controller.abort();
        } else {
          externalSignal.addEventListener("abort", onExternalAbort, { once: true });
        }
      }

      timeoutHandle = setTimeout(() => {
        timedOut = true;
        if (!controller.signal.aborted) controller.abort();
      }, Math.max(timeoutMs, 1000));

      return await fetch(url, { ...init, signal: controller.signal });
    } catch (error: any) {
      if (timedOut) {
        throw this.createGeminiError(`Gemini request timeout after ${timeoutMs}ms`, { isTimeout: true });
      }
      if (error?.name === "AbortError" && externalSignal?.aborted) {
        throw error;
      }
      throw this.createGeminiError(error?.message || "Gemini request failed");
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }
  }

  private async consumeSse(
    upstream: Response,
    onEvent: (parsed: any) => void,
  ): Promise<void> {
    const reader = upstream.body?.getReader();
    if (!reader) return;

    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      let separatorIndex = -1;
      while ((separatorIndex = buffer.indexOf("\n\n")) !== -1) {
        const event = buffer.slice(0, separatorIndex).trim();
        buffer = buffer.slice(separatorIndex + 2);
        this.consumeSseEvent(event, onEvent);
      }
    }

    if (buffer.trim()) {
      this.consumeSseEvent(buffer.trim(), onEvent);
    }
  }

  private consumeSseEvent(event: string, onEvent: (parsed: any) => void): void {
    if (!event) return;

    for (const line of event.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      try {
        onEvent(JSON.parse(data));
      } catch {
        // Ignore malformed chunks from upstream SSE framing.
      }
    }
  }

  private toGeminiContents(messages: ChatMessage[]): GeminiContent[] {
    return messages
      .filter((message) => message.role !== "system")
      .map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }],
      }));
  }

  private normalizeMessages(messages: any[]): ChatMessage[] {
    const normalized: ChatMessage[] = [];

    for (const item of Array.isArray(messages) ? messages : []) {
      const roleRaw = String(item?.role || "user").toLowerCase().trim();
      const role: ChatMessage["role"] =
        roleRaw === "system" ? "system" : roleRaw === "assistant" ? "assistant" : "user";
      const content = String(item?.content || "").trim();
      if (!content) continue;
      normalized.push({ role, content });
    }

    return normalized;
  }

  private cleanGenerationConfig(config: GeminiGenerationConfig): GeminiGenerationConfig {
    const output: GeminiGenerationConfig = {};

    if (typeof config.temperature === "number") {
      output.temperature = config.temperature;
    }
    if (typeof config.maxOutputTokens === "number" && config.maxOutputTokens > 0) {
      output.maxOutputTokens = config.maxOutputTokens;
    }
    if (config.responseMimeType) {
      output.responseMimeType = config.responseMimeType;
    }

    return output;
  }

  private extractText(payload: any): string {
    const parts = payload?.candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) return "";

    const textParts = parts
      .filter((part: any) => !part?.thought && typeof part?.text === "string")
      .map((part: any) => String(part.text));

    return textParts.join("").trim();
  }

  private resolvePreference(
    preference: GeminiModelPreference | undefined,
    messages: ChatMessage[],
    userPrompt?: string,
  ): GeminiModelPreference {
    if (preference && preference !== "auto") return preference;

    const allText = [
      ...messages.map((m) => m.content),
      String(userPrompt || ""),
    ]
      .join("\n")
      .toLowerCase();

    const complexKeywords = [
      "prove",
      "derive",
      "analyze",
      "analysis",
      "architecture",
      "optimize",
      "research",
      "evaluate",
      "strict",
      "syllabus",
      "assessment",
      "multi-step",
      "algorithm",
      "reasoning",
      "explain why",
      "debug",
      "case study",
      "long-form",
    ];

    const isComplex =
      allText.length > 900
      || complexKeywords.some((keyword) => allText.includes(keyword));

    return isComplex ? "complex" : "fast";
  }

  private modelForPreference(preference: GeminiModelPreference): string {
    return preference === "complex" ? this.getProModel() : this.getFastModel();
  }

  private timeoutForModel(model: string): number {
    return model === this.getFastModel() ? this.getFastTimeoutMs() : this.getProTimeoutMs();
  }

  private isRecoverable(error: GeminiError): boolean {
    if (!error) return false;
    if (error.status && [400, 401, 403].includes(error.status)) return false;
    return true;
  }

  private toSafeError(error: GeminiError): Error {
    const message = String(error?.message || "Gemini request failed");

    if (error?.status && [401, 403].includes(error.status)) {
      return new Error("Gemini authentication failed. Verify GEMINI_API_KEY.");
    }

    if (message.includes("GEMINI_API_KEY")) {
      return new Error("GEMINI_API_KEY is not configured.");
    }

    if (error?.isTimeout || message.toLowerCase().includes("timeout")) {
      return new Error("Gemini request timed out. Please retry.");
    }

    return new Error("Gemini request failed. Please try again.");
  }

  private createGeminiError(
    message: string,
    extras: { status?: number; model?: string; isTimeout?: boolean } = {},
  ): GeminiError {
    const error = new Error(message) as GeminiError;
    if (typeof extras.status === "number") error.status = extras.status;
    if (extras.model) error.model = extras.model;
    if (extras.isTimeout) error.isTimeout = true;
    return error;
  }

  private parseTimeout(first: string | undefined, second: string | undefined, fallback: number): number {
    const parsedFirst = Number(first);
    if (Number.isFinite(parsedFirst) && parsedFirst > 0) return Math.round(parsedFirst);

    const parsedSecond = Number(second);
    if (Number.isFinite(parsedSecond) && parsedSecond > 0) return Math.round(parsedSecond);

    return fallback;
  }

  // ========================================
  // NEW REQUIRED METHODS (Gemini Integration)
  // ========================================

  /**
   * Internal helper with timeout, fallback, and response parsing
   */
  public async generateContent(
    prompt: string,
    model: string,
    context?: string,
    files?: { name: string; text: string }[],
    responseMimeType?: "application/json" | "text/plain",
  ): Promise<string> {
    const messages: ChatMessage[] = [];
    
    // Build context
    let fullPrompt = "";
    if (context) {
      fullPrompt += `Context:\n${context.trim()}\n\n`;
    }
    
    if (files && files.length > 0) {
      fullPrompt += `Files Provided:\n`;
      for (const file of files) {
        // Trim overly long file content to avoid token limits
        const maxFileLen = 30000;
        const text = file.text.length > maxFileLen ? file.text.slice(0, maxFileLen) + "...[TRUNCATED]" : file.text;
        fullPrompt += `--- ${file.name} ---\n${text}\n\n`;
      }
    }
    
    fullPrompt += `Task/Prompt:\n${prompt}`;
    
    messages.push({ role: "user", content: fullPrompt.trim() });
    
    const fallbackModel = model === this.getFastModel() ? this.getProModel() : this.getFastModel();
    const timeoutMs = model === this.getFastModel() ? 8000 : 15000;
    
    try {
      return await this.generateOnce({
        model,
        messages,
        generationConfig: {
          temperature: model === this.getFastModel() ? 0.7 : 0.2,
          responseMimeType,
        },
        timeoutMs,
      });
    } catch (error: any) {
      this.logger.warn(`Model ${model} failed, falling back to ${fallbackModel}: ${error.message}`);
      // Fallback
      try {
        return await this.generateOnce({
          model: fallbackModel,
          messages,
          generationConfig: {
            temperature: fallbackModel === this.getFastModel() ? 0.7 : 0.2,
            responseMimeType,
          },
          timeoutMs,
        });
      } catch (fallbackError: any) {
        this.logger.error(`Gemini fallback failed: ${fallbackError.message}`);
        return "AI service is temporarily unavailable. Please try again in a moment.";
      }
    }
  }

  async generateFastResponse(prompt: string, context?: string): Promise<string> {
    return this.generateContent(prompt, this.getFastModel(), context, undefined, "text/plain");
  }

  async generateProResponse(
    prompt: string,
    context?: string,
    files?: { name: string; text: string }[]
  ): Promise<string> {
    return this.generateContent(prompt, this.getProModel(), context, files, "text/plain");
  }

  async generateQuizJSON(
    prompt: string,
    context?: string,
    files?: { name: string; text: string }[]
  ): Promise<any> {
    const strictPrompt = `${prompt}\n\nMANDATORY: Return strictly valid JSON with no markdown formatting or commentary. Ensure exactly 4 options per MCQ question.`;
    
    const rawContent = await this.generateContent(
      strictPrompt,
      this.getProModel(),
      context,
      files,
      "application/json"
    );
    
    if (rawContent.includes("AI service is temporarily unavailable")) {
      throw new Error(rawContent);
    }
    
    return this.parseJson(rawContent);
  }

  async extractSyllabus(
    prompt: string,
    files?: { name: string; text: string }[]
  ): Promise<any> {
    const strictPrompt = `${prompt}\n\nExtract the requested information into JSON. You must return ONLY JSON, no markdown formatting. Normalize names and avoid duplicates.`;
    
    const rawContent = await this.generateContent(
      strictPrompt,
      this.getProModel(),
      undefined,
      files,
      "application/json"
    );
    
    if (rawContent.includes("AI service is temporarily unavailable")) {
      return { chapters: [] }; // Fallback to safe empty structure
    }
    
    try {
      return this.parseJson(rawContent);
    } catch (err) {
      this.logger.warn(`Failed to parse extracted syllabus JSON, returning empty structure.`);
      return { chapters: [] };
    }
  }
}
