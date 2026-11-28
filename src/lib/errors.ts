export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: Record<string, string[] | string>;

  constructor(
    message: string,
    code = "INTERNAL_ERROR",
    statusCode = 500,
    details?: Record<string, string[] | string>
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, string[] | string>) {
    super(message, "VALIDATION_ERROR", 400, details);
    this.name = "ValidationError";
  }
}

export class AuthenticationError extends AppError {
  constructor(
    message = "Valid salesman authentication is required.",
    code = "AUTHENTICATION_REQUIRED"
  ) {
    super(message, code, 401);
    this.name = "AuthenticationError";
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = "You are not authorized to perform this action.",
    code = "FORBIDDEN",
    details?: Record<string, string[] | string>
  ) {
    super(message, code, 403, details);
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends AppError {
  constructor(resourceName = "Resource") {
    super(`${resourceName} was not found.`, "NOT_FOUND", 404);
    this.name = "NotFoundError";
  }
}

export class ConflictError extends AppError {
  constructor(
    message: string,
    code = "CONFLICT_ERROR",
    details?: Record<string, string[] | string>
  ) {
    super(message, code, 409, details);
    this.name = "ConflictError";
  }
}

export class DatabaseServiceError extends AppError {
  constructor(message = "A database operation failed.") {
    super(message, "DATABASE_ERROR", 500);
    this.name = "DatabaseServiceError";
  }
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: Record<string, string[] | string>;
  };
  timestamp: string;
}

export function apiSuccess<T>(data: T, status = 200): Response {
  const payload: ApiResponse<T> = {
    success: true,
    data,
    timestamp: new Date().toISOString(),
  };
  return Response.json(payload, { status });
}

export function apiError(error: unknown): Response {
  if (error instanceof AppError) {
    const payload: ApiResponse<never> = {
      success: false,
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
      timestamp: new Date().toISOString(),
    };
    return Response.json(payload, { status: error.statusCode });
  }

  const message =
    error instanceof Error ? error.message : "An unexpected server error occurred.";

  const payload: ApiResponse<never> = {
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message,
    },
    timestamp: new Date().toISOString(),
  };
  return Response.json(payload, { status: 500 });
}
