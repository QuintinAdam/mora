// SPDX-License-Identifier: MIT

export class MoraSpeechError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoraSpeechError";
  }
}

export class MoraSpeechConnectionError extends MoraSpeechError {
  constructor(message: string, options?: ErrorOptions) {
    super(message);
    this.name = "MoraSpeechConnectionError";
    if (options?.cause !== undefined) {
      this.cause = options.cause;
    }
  }
}

export class MoraSpeechApiError extends MoraSpeechError {
  readonly status: number;
  readonly code: string | null;
  readonly body: string;

  constructor(message: string, status: number, code: string | null = null, body = "") {
    super(message);
    this.name = "MoraSpeechApiError";
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

export class MoraSpeechValidationError extends MoraSpeechApiError {
  constructor(message: string, status: number, code: string | null = null, body = "") {
    super(message, status, code, body);
    this.name = "MoraSpeechValidationError";
  }
}

export class MoraSpeechNotFoundError extends MoraSpeechApiError {
  constructor(message: string, status: number, code: string | null = null, body = "") {
    super(message, status, code, body);
    this.name = "MoraSpeechNotFoundError";
  }
}

export class MoraSpeechServiceUnavailableError extends MoraSpeechApiError {
  constructor(message: string, status: number, code: string | null = null, body = "") {
    super(message, status, code, body);
    this.name = "MoraSpeechServiceUnavailableError";
  }
}
