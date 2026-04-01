/**
 * Optimized context loading helpers
 * Reduces context size while maintaining relevance for AI
 */

/**
 * Smart text summarization for knowledge base content
 * Extracts key sections instead of full content
 */
export function summarizeKBContent(content: string, maxLength: number = 2000): string {
  if (!content || content.length <= maxLength) return content;

  // Try to extract key sections (headers, bold text, numbered points)
  const lines = content.split('\n');
  const keyLines: string[] = [];
  let charCount = 0;

  for (const line of lines) {
    // Prioritize headers, bold text, and numbered lists
    const isImportant =
      line.match(/^#+\s/) || // Headers
      line.match(/\*\*.*\*\*/) || // Bold
      line.match(/^\d+\./) || // Numbered lists
      line.match(/^-\s/) || // Bullet points
      line.match(/^###/); // Subheaders

    if (isImportant || keyLines.length < 10) {
      keyLines.push(line);
      charCount += line.length;
      if (charCount > maxLength) break;
    }
  }

  return keyLines.join('\n').slice(0, maxLength);
}

/**
 * Extract chapters/modules from structured content
 */
export function extractChapters(content: string, maxLength: number = 1500): string {
  if (!content) return '';

  // Look for chapter markers (numbered, section headers, etc.)
  const chapters: string[] = [];
  const lines = content.split('\n');

  for (const line of lines) {
    // Match chapter/section patterns
    if (
      line.match(/^Chapter\s+\d+/) ||
      line.match(/^Section\s+\d+/) ||
      line.match(/^Module\s+\d+/) ||
      line.match(/^##+\s[A-Z]/) || // Headers
      line.match(/^\d+\.\s[A-Z]/)  // Numbered sections
    ) {
      chapters.push(line);
    }
  }

  return chapters.slice(0, 15).join('\n').slice(0, maxLength);
}

/**
 * Create concise resource card format
 */
export function createResourceCard(resource: {
  title: string;
  description?: string;
  file_type?: string;
  workspace?: string;
  parsed_content?: string;
  chapters?: string;
  transcript?: string;
}): string {
  let card = `📄 **${resource.title}** [${resource.file_type || 'unknown'}] (${resource.workspace || 'general'})`;

  if (resource.description) {
    card += `\n   Summary: ${resource.description.slice(0, 200)}`;
  }

  // Add smartly extracted key content
  if (resource.parsed_content) {
    card += `\n   Key Points: ${summarizeKBContent(resource.parsed_content, 800)}`;
  }

  if (resource.chapters) {
    card += `\n   Chapters: ${extractChapters(resource.chapters, 500)}`;
  }

  if (resource.transcript && resource.file_type?.includes('video')) {
    card += `\n   Video Summary: ${resource.transcript.slice(0, 400)}...`;
  }

  return card;
}

/**
 * Paginate array results efficiently
 */
export function paginate<T>(items: T[], page: number = 1, pageSize: number = 10): {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
} {
  const total = items.length;
  const totalPages = Math.ceil(total / pageSize);
  const actualPage = Math.min(Math.max(1, page), totalPages || 1);
  const start = (actualPage - 1) * pageSize;
  const end = start + pageSize;

  return {
    items: items.slice(start, end),
    page: actualPage,
    pageSize,
    total,
    totalPages,
    hasMore: actualPage < totalPages,
  };
}

/**
 * Format context result with metadata
 */
export function formatContextResult(content: string, metadata?: {
  source?: string;
  count?: number;
  page?: number;
  total?: number;
}): string {
  let result = content;

  if (metadata) {
    const meta: string[] = [];
    if (metadata.source) meta.push(`Source: ${metadata.source}`);
    if (metadata.page && metadata.total) {
      meta.push(`Page ${metadata.page}/${metadata.total}`);
    }
    if (metadata.count) meta.push(`Items: ${metadata.count}`);

    if (meta.length > 0) {
      result = `[${meta.join(' | ')}]\n${content}`;
    }
  }

  return result;
}

/**
 * Merge multiple context snippets with smart deduplication
 */
export function mergeContexts(...contexts: string[]): string {
  const merged = contexts
    .filter(c => c && c.trim())
    .map(c => c.trim());

  // Remove duplicate lines
  const seenLines = new Set<string>();
  const unique: string[] = [];

  for (const context of merged) {
    for (const line of context.split('\n')) {
      const trimmed = line.trim();
      if (trimmed && !seenLines.has(trimmed)) {
        seenLines.add(trimmed);
        unique.push(line);
      }
    }
  }

  return unique.join('\n');
}
