import { IsOptional, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

/**
 * Standardized Pagination Request DTO
 * Use in all list endpoints for consistency
 *
 * Query params:
 *  ?limit=20&offset=0     - Get items 0-19
 *  ?limit=20&offset=20    - Get items 20-39
 */
export class PaginationDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100) // Max 100 items per request for performance
  limit?: number = 20;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number = 0;

  @IsOptional()
  sort?: string; // e.g., '-created_at' (desc) or 'title' (asc)

  @IsOptional()
  search?: string; // Full-text search term
}

/**
 * Standardized Pagination Response
 * All list endpoints return this format
 */
export interface PaginatedResponse<T> {
  data: T [];
  pagination: {
    limit: number;
    offset: number;
    total: number;
    hasMore: boolean;
    pages: number;
  };
  timestamp: string;
}

/**
 * Helper to create paginated response
 */
export function createPaginatedResponse<T>(
  data: T[],
  total: number,
  limit: number,
  offset: number,
): PaginatedResponse<T> {
  return {
    data,
    pagination: {
      limit,
      offset,
      total,
      hasMore: offset + limit < total,
      pages: Math.ceil(total / limit),
    },
    timestamp: new Date().toISOString(),
  };
}

/**
 * Sort parser - converts URL param to SQL ORDER BY clause
 *
 * Examples:
 *  'created_at'     → ORDER BY created_at ASC
 *  '-created_at'    → ORDER BY created_at DESC
 *  'title,author'   → ORDER BY title ASC, author ASC
 *  '-updated_at,id' → ORDER BY updated_at DESC, id ASC
 */
export function parseSortParam(sort?: string): { field: string; direction: 'ASC' | 'DESC' }[] {
  if (!sort) {
    return []; // No sorting
  }

  return sort.split(',').map((s) => {
    const field = s.startsWith('-') ? s.slice(1) : s;
    const direction = s.startsWith('-') ? 'DESC' : 'ASC';
    return { field, direction };
  });
}

/**
 * Pagination Middleware
 * Adds parsePagination() method to request
 */
export function paginationMiddleware(req: any, res: any, next: any) {
  req.pagination = {
    limit: Math.min(parseInt(req.query.limit) || 20, 100),
    offset: Math.max(parseInt(req.query.offset) || 0, 0),
    sort: req.query.sort || '-created_at', // Default: newest first
    search: req.query.search,
  };
  next();
}

/**
 * Example Controller Usage
 */
/*
@Controller('doubts')
export class DoubtsController {
  @Get()
  async listDoubts(
    @Query() paginationDto: PaginationDto,
    @Query('subject_id') subjectId?: string,
    @Query('status') status?: string,
  ): Promise<PaginatedResponse<DoubtDto>> {
    const limit = paginationDto.limit || 20;
    const offset = paginationDto.offset || 0;
    const sort = parseSortParam(paginationDto.sort || '-created_at');

    // Build query
    const [data, total] = await Promise.all([
      this.doub btsService.list({
        limit,
        offset,
        sort,
        search: paginationDto.search,
        filters: { subjectId, status },
      }),
      this.doub btsService.count({ subjectId, status }),
    ]);

    return createPaginatedResponse(data, total, limit, offset);
  }
}
*/
