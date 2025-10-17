class CustomError<C extends string> extends Error {
  message: string;
  statusCode: number;
  code?: C;

  constructor({
    message,
    statusCode,
    code,
  }: {
    message: string;
    statusCode: number;
    code?: C;
  }) {
    super();
    this.message = message;
    this.statusCode = statusCode;
    this.code = code;
  }
}
// src/errors/ErrorCode.ts
export enum ErrorCode {
  ENTITY_NOT_FOUND = "ENTITY_NOT_FOUND",
  VALIDATION_ERROR = "VALIDATION_ERROR",
}

export default CustomError;
