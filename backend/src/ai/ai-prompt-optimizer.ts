/**
 * Prompt optimization utilities
 * Reduces token usage and improves response quality
 */

export class AiPromptOptimizer {
  /**
   * Optimize system prompt by removing redundant content
   */
  static optimizeSystemPrompt(prompt: string): string {
    let optimized = prompt
      // Remove excessive whitespace
      .replace(/\n\n\n+/g, '\n\n')
      .replace(/\s+$/gm, '')
      // Remove duplicate sentences
      .split('\n')
      .filter((line, index, arr) => index === 0 || line !== arr[index - 1])
      .join('\n');

    // Truncate if too long (over 2000 chars is rarely needed)
    if (optimized.length > 2000) {
      optimized = optimized.slice(0, 2000) + '...';
    }

    return optimized;
  }

  /**
   * Create ultra-concise system prompt for fast responses
   */
  static createFastPrompt(subject?: string): string {
    return `You are an expert academic AI assistant for BITS WILP Nexus.
${subject ? `Subject: ${subject}` : ''}

RULES:
- Be concise and direct
- Step-by-step for problems
- Use markdown, LaTeX for math
- Include 2-3 key tips
- No extra explanations

Answer in under 200 words unless asked otherwise.`;
  }

  /**
   * Create optimized prompt for question deduplication
   * Normalizes questions for better cache hit rates
   */
  static normalizeQuestion(question: string): string {
    return question
      .toLowerCase()
      .trim()
      .replace(/[^\w\s?]/g, '') // Remove special chars
      .replace(/\s+/g, ' ') // Normalize spaces
      .slice(0, 200); // Limit length
  }

  /**
   * Estimate tokens in text (rough approximation)
   * Rule of thumb: ~4 chars = 1 token
   */
  static estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }

  /**
   * Truncate response to max tokens
   * Preserves markdown structure
   */
  static truncateResponse(response: string, maxTokens: number): string {
    const maxChars = maxTokens * 4;
    if (response.length <= maxChars) return response;

    let truncated = response.slice(0, maxChars);

    // Find last complete sentence
    const lastPeriod = truncated.lastIndexOf('.');
    const lastNewline = truncated.lastIndexOf('\n');
    const lastBreak = Math.max(lastPeriod, lastNewline);

    if (lastBreak > maxChars * 0.7) {
      truncated = truncated.slice(0, lastBreak + 1);
    }

    return truncated.trim() + (response.length > maxChars ? '...' : '');
  }

  /**
   * Create context-aware system prompt with minimal tokens
   */
  static createContextualPrompt(options: {
    subject?: string;
    isQuestionContext?: boolean;
    isTutorChat?: boolean;
    isQuizMode?: boolean;
  }): string {
    const { subject, isQuestionContext, isTutorChat, isQuizMode } = options;

    if (isQuizMode) {
      return `Generate multiple-choice questions for ${subject || 'the given topic'}.
Format: Q: [question] A) [option] B) [option] C) [option] D) [option] Correct: [letter]`;
    }

    if (isTutorChat) {
      return `You are an academic tutor. Answer clearly and concisely.${
        subject ? ` Subject: ${subject}` : ''
      }`;
    }

    if (isQuestionContext) {
      return `Answer this academic question directly and accurately.`;
    }

    return AiPromptOptimizer.createFastPrompt(subject);
  }

  /**
   * Clean up response by removing AI artifacts
   */
  static cleanResponse(response: string): string {
    return response
      // Remove "I think" / "I believe" prefixes
      .replace(/^(I\s+(?:think|believe|would|suggest|recommend)[\w\s]*:?\s*)/gi, '')
      // Remove excessive line breaks
      .replace(/\n\n\n+/g, '\n\n')
      // Trim excess whitespace
      .trim();
  }

  /**
   * Validate response quality
   */
  static isQualityResponse(response: string): boolean {
    // Must have minimum length
    if (response.length < 50) return false;

    // Must not be error message
    if (response.toLowerCase().includes('error') && response.length < 100) return false;

    // Check for generic non-answers
    const genericPhrases = [
      "i don't know",
      "i can't help",
      "i'm not able",
      'not available',
      'not found',
    ];

    return !genericPhrases.some((phrase) => response.toLowerCase().includes(phrase));
  }
}
