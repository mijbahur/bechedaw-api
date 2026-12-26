export type ErrorCode =
    | "VALIDATION_ERROR"
    | "UNAUTHENTICATED"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "CONFLICT"
    | "RATE_LIMITED"
    | "INTERNAL";

export class ApiError extends Error {
    statusCode: number;
    code: ErrorCode;
    details?: unknown;

    constructor(
        statusCode: number,
        code: ErrorCode,
        message: string,
        details?: unknown,
    ) {
        super(message);
        this.name = "ApiError";
        this.statusCode = statusCode;
        this.code = code;
        this.details = details;
    }

    static badRequest(message = "Invalid request", details?: unknown) {
        return new ApiError(400, "VALIDATION_ERROR", message, details);
    }
    static unauthenticated(message = "Please log in") {
        return new ApiError(401, "UNAUTHENTICATED", message);
    }
    static forbidden(message = "You do not have access to this resource") {
        return new ApiError(403, "FORBIDDEN", message);
    }
    static notFound(message = "Not found") {
        return new ApiError(404, "NOT_FOUND", message);
    }
    static conflict(message = "Conflict") {
        return new ApiError(409, "CONFLICT", message);
    }
    static tooMany(message = "Too many requests, try again later") {
        return new ApiError(429, "RATE_LIMITED", message);
    }
}
