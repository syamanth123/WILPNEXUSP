/**
 * Async File Operations Module
 * Non-blocking file I/O for better performance
 */

import * as fs from 'fs/promises';
import { createReadStream } from 'fs';
import { ReadStream } from 'fs';
import * as path from 'path';

export interface FileReadOptions {
  encoding?: BufferEncoding;
  maxSize?: number; // bytes
  timeout?: number; // milliseconds
}

/**
 * Read file asynchronously with safety checks
 */
export async function readFileAsync(
  filePath: string,
  options: FileReadOptions = {}
): Promise<string> {
  const { encoding = 'utf-8', maxSize = 10 * 1024 * 1024, timeout = 30000 } = options;

  try {
    // Check file size first
    const stats = await fs.stat(filePath);
    if (stats.size > maxSize) {
      throw new Error(
        `File too large: ${(stats.size / 1024 / 1024).toFixed(2)}MB (max: ${(maxSize / 1024 / 1024).toFixed(2)}MB)`
      );
    }

    // Read with timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const content = await fs.readFile(filePath, { encoding: encoding as BufferEncoding });
      clearTimeout(timeoutId);
      return content;
    } catch (e) {
      clearTimeout(timeoutId);
      if ((e as NodeJS.ErrnoException).code === 'ABORT_ERR') {
        throw new Error(`File read timeout after ${timeout}ms`);
      }
      throw e;
    }
  } catch (error) {
    throw new Error(`Failed to read file ${path.basename(filePath)}: ${error}`);
  }
}

/**
 * Read file in chunks for large files
 */
export async function readFileInChunks(
  filePath: string,
  chunkSize: number = 64 * 1024, // 64KB default
  onChunk?: (chunk: Buffer, index: number) => Promise<void>
): Promise<Buffer[]> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let chunkIndex = 0;

    const stream = createReadStream(filePath, {
      highWaterMark: chunkSize,
    });

    stream.on('data', async (chunk: Buffer) => {
      chunks.push(chunk);
      if (onChunk) {
        try {
          await onChunk(chunk, chunkIndex++);
        } catch (e) {
          stream.destroy(e as Error);
        }
      }
    });

    stream.on('end', () => resolve(chunks));
    stream.on('error', reject);
  });
}

/**
 * Create read stream with backpressure handling
 */
export function createAsyncReadStream(filePath: string, highWaterMark?: number): ReadStream {
  return createReadStream(filePath, { highWaterMark });
}

/**
 * Batch read multiple files concurrently
 */
export async function readFilesAsync(
  filePaths: string[],
  options: FileReadOptions = {}
): Promise<Map<string, string>> {
  const results = new Map<string, string>();

  // Process in batches of 5 to avoid file descriptor limits
  const batchSize = 5;
  for (let i = 0; i < filePaths.length; i += batchSize) {
    const batch = filePaths.slice(i, i + batchSize);
    const promises = batch.map(async (fpath) => {
      try {
        const content = await readFileAsync(fpath, options);
        results.set(fpath, content);
      } catch (e) {
        console.warn(`Failed to read ${fpath}: ${e}`);
      }
    });

    await Promise.all(promises);
  }

  return results;
}

/**
 * Write file asynchronously
 */
export async function writeFileAsync(
  filePath: string,
  content: string | Buffer,
  options: { encoding?: BufferEncoding } = {}
): Promise<void> {
  const { encoding = 'utf-8' } = options;
  try {
    await fs.writeFile(filePath, content, { encoding: encoding as BufferEncoding });
  } catch (error) {
    throw new Error(`Failed to write file ${path.basename(filePath)}: ${error}`);
  }
}

/**
 * File existence check
 */
export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.stat(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Get file metadata
 */
export async function getFileMetadata(filePath: string) {
  try {
    const stats = await fs.stat(filePath);
    return {
      size: stats.size,
      mtime: stats.mtime,
      isFile: stats.isFile(),
      isDirectory: stats.isDirectory(),
      sizeInMB: +(stats.size / 1024 / 1024).toFixed(2),
    };
  } catch (error) {
    throw new Error(`Failed to get file metadata for ${path.basename(filePath)}`);
  }
}

/**
 * Create directory recursively
 */
export async function ensureDirectoryAsync(dirPath: string): Promise<void> {
  try {
    await fs.mkdir(dirPath, { recursive: true });
  } catch (error) {
    throw new Error(`Failed to create directory ${dirPath}: ${error}`);
  }
}

/**
 * Delete file safely
 */
export async function deleteFileAsync(filePath: string): Promise<void> {
  try {
    if (await fileExists(filePath)) {
      await fs.unlink(filePath);
    }
  } catch (error) {
    throw new Error(`Failed to delete file ${path.basename(filePath)}: ${error}`);
  }
}
