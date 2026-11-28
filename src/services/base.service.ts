import { db } from "@/db";
import { APP_CONFIG } from "@/config/app.config";
import { AppError, DatabaseServiceError } from "@/lib/errors";
import { getErrorMessage } from "@/lib/utils";

export interface PaginationParams {
  page?: number;
  pageSize?: number;
  search?: string;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code: string };

export function normalizePagination(params?: PaginationParams) {
  const page = Math.max(1, Number(params?.page ?? 1) || 1);
  const rawPageSize =
    Number(params?.pageSize ?? APP_CONFIG.pagination.defaultPageSize) ||
    APP_CONFIG.pagination.defaultPageSize;
  const pageSize = Math.min(100, Math.max(1, rawPageSize));
  const offset = (page - 1) * pageSize;

  return {
    page,
    pageSize,
    offset,
    search: params?.search?.trim() ?? "",
  };
}

export function buildPaginatedResult<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number
): PaginatedResult<T> {
  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function executeDbOperation<T>(
  operationName: string,
  fn: () => Promise<T>
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    const message = getErrorMessage(error, `Failed during ${operationName}`);
    console.error(`[DatabaseService:${operationName}]`, error);
    throw new DatabaseServiceError(message);
  }
}

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function withTransaction<T>(
  operationName: string,
  fn: (tx: DbTransaction) => Promise<T>
): Promise<T> {
  return executeDbOperation(operationName, () => db.transaction(fn));
}
