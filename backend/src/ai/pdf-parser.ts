/**
 * Enhanced PDF Parsing Module
 * Uses pdf-parse for high-quality text extraction with fallbacks
 */

import * as fs from 'fs';
import * as path from 'path';
import pdfParse from 'pdf-parse';

/**
 * Extract PDF text using pdf-parse library (high quality extraction)
 */
export async function extractPDFText(filePath: string, maxChars: number = 50000): Promise<{
  text: string;
  extractedChunks: number;
  method: 'pdf-parse' | 'binary';
}> {
  try {
    // Try pdf-parse first (high quality, best extraction)
    const fileBuffer = fs.readFileSync(filePath);
    const pdfData = await (pdfParse as any)(fileBuffer);
    
    const text = pdfData.text || "";
    if (text.trim().length > 100) {
      return {
        text: text.slice(0, maxChars),
        extractedChunks: Math.ceil(text.length / 1000),
        method: 'pdf-parse',
      };
    }
  } catch (e) {
    console.warn(`PDF-parse extraction failed for ${filePath}: ${e}`);
  }

  try {
    // Fallback: Try binary parsing
    const text = extractPDFTextBinary(filePath, maxChars);
    if (text.trim().length > 100) {
      return {
        text,
        extractedChunks: Math.ceil(text.length / 1000),
        method: 'binary',
      };
    }
  } catch (e) {
    console.warn(`PDF binary parsing also failed for ${filePath}: ${e}`);
  }

  throw new Error('PDF parsing failed - no valid extraction method available');
}

/**
 * Binary-based PDF text extraction (fallback for pdf-parse failures)
 * Handles: BT/ET text blocks, Tj/TJ operators
 */
function extractPDFTextBinary(filePath: string, maxChars: number = 50000): string {
  const fileBuffer = fs.readFileSync(filePath);
  const content = fileBuffer.toString('latin1');

  const texts: string[] = [];
  let charCount = 0;

  // Pattern 1: Text within (parentheses) after Tj operator
  const tjPattern1 = /\(([^)]*)\)\s*Tj/g;
  let match1;
  while ((match1 = tjPattern1.exec(content)) && charCount < maxChars) {
    const text = match1[1];
    texts.push(decodeURI(text));
    charCount += text.length;
  }

  // Pattern 2: Array format [(...) Tj (...) Tj ...]
  const tjPattern2 = /\[\s*(\([^)]*\)|<[^>]*>)\s*\]/g;
  let match2;
  while ((match2 = tjPattern2.exec(content)) && charCount < maxChars) {
    const text = match2[1].replace(/[()/<>]/g, '');
    texts.push(text);
    charCount += text.length;
  }

  // Pattern 3: Text after TJ operator (array version)
  const tjPattern3 = /\(\s*([^)]+?)\s*\)\s*TJ/g;
  let match3;
  while ((match3 = tjPattern3.exec(content)) && charCount < maxChars) {
    texts.push(match3[1]);
    charCount += match3[1].length;
  }

  // Clean and deduplicate
  const cleaned = texts
    .map(t => t
      .replace(/\\/g, '') // Remove escape chars
      .replace(/\n+/g, ' ') // Normalize whitespace
      .trim()
    )
    .filter((t, i, arr) => t.length > 0 && arr.indexOf(t) === i) // Unique + non-empty
    .slice(0, Math.ceil(maxChars / 100)); // Limit entries

  let result = cleaned.join('\n');

  // Cleanup
  result = result
    .replace(/[^\x20-\x7E\n]/g, '') // Remove non-ASCII (mostly noise)
    .replace(/\s{2,}/g, ' ') // Collapse spaces
    .slice(0, maxChars); // Enforce max length

  return result;
}

/**
 * Extract text from DOCX files
 */
export async function extractDOCXText(filePath: string, maxChars: number = 50000): Promise<string> {
  // This uses mammoth if available
  try {
    const mammoth = (await import('mammoth')).default;
    const result = await mammoth.extractRawText({ path: filePath });
    return result.value.slice(0, maxChars);
  } catch (e) {
    console.warn(`DOCX extraction failed: ${e}`);
    return '';
  }
}

/**
 * Extract text from plain text files
 */
export function extractTXTText(filePath: string, maxChars: number = 50000): string {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    return content.slice(0, maxChars).trim();
  } catch (e) {
    console.warn(`TXT extraction failed: ${e}`);
    return '';
  }
}

/**
 * Extract text from PowerPoint files (basic)
 */
export function extractPPTXText(filePath: string, maxChars: number = 50000): string {
  try {
    const buffer = fs.readFileSync(filePath);
    const content = buffer.toString('latin1');

    // Look for text content in XML
    const matches = content.match(/<a:t>([^<]+)<\/a:t>/g) || [];
    const texts = matches
      .map(m => m.replace(/<[^>]+>/g, '').trim())
      .filter(t => t.length > 0);

    return texts.join('\n').slice(0, maxChars);
  } catch (e) {
    console.warn(`PPTX extraction failed: ${e}`);
    return '';
  }
}

/**
 * Detect and extract appropriate format based on file type
 */
export async function extractDocument(
  filePath: string,
  fileType?: string,
  maxChars?: number
): Promise<string> {
  const ext = path.extname(filePath).toLowerCase();
  const type = (fileType || ext).toLowerCase();

  if (type.includes('pdf')) {
    const result = await extractPDFText(filePath, maxChars);
    return result.text;
  } else if (type.includes('docx') || type.includes('word')) {
    return await extractDOCXText(filePath, maxChars);
  } else if (type.includes('txt') || type.includes('text') || ext === '.txt' || ext === '.md') {
    return extractTXTText(filePath, maxChars);
  } else if (type.includes('ppt') || type.includes('powerpoint')) {
    return extractPPTXText(filePath, maxChars);
  } else {
    // Fallback to text reading for unknown types
    return extractTXTText(filePath, maxChars);
  }
}

/**
 * Parse document with chapter detection
 */
export async function parseDocumentWithChapters(
  filePath: string,
  fileType?: string
): Promise<{
  fullText: string;
  chapters: string[];
  summary?: string;
}> {
  const text = await extractDocument(filePath, fileType);

  // Detect chapter structure
  const chapterPattern = /^(Chapter|Section|Module|Part|Unit)\s+\d+[:\s]+(.+)$/gim;
  const chapters: string[] = [];
  let match;

  while ((match = chapterPattern.exec(text))) {
    chapters.push(match[0]);
  }

  // If no chapter structure, try H1/H2 patterns
  if (chapters.length === 0) {
    const headerPattern = /^#{1,2}\s+(.+)$/gm;
    while ((match = headerPattern.exec(text))) {
      chapters.push(match[1]);
    }
  }

  // Generate summary from first 500 words
  const summary = text
    .split(/\s+/)
    .slice(0, 100)
    .join(' ')
    .slice(0, 300);

  return {
    fullText: text,
    chapters: chapters.slice(0, 20),
    summary: summary + '...',
  };
}
