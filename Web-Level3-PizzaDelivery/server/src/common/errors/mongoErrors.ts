export interface MongoDuplicateKeyError extends Error {
  code: number;
  keyPattern?: Record<string, unknown>;
  keyValue?: Record<string, unknown>;
}

export function isMongoDuplicateKeyError(err: unknown): err is MongoDuplicateKeyError {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; cause?: { code?: unknown } };
  return record.code === 11000 || record.cause?.code === 11000;
}

export function getDuplicateKeyFields(err: MongoDuplicateKeyError): string[] {
  if (err.keyPattern && typeof err.keyPattern === 'object') {
    return Object.keys(err.keyPattern);
  }
  if (err.keyValue && typeof err.keyValue === 'object') {
    return Object.keys(err.keyValue);
  }
  return [];
}

export function isDuplicateKeyOnField(err: unknown, field: string): boolean {
  if (!isMongoDuplicateKeyError(err)) return false;
  const fields = getDuplicateKeyFields(err);
  if (fields.some((f) => f === field || f.endsWith(`.${field}`))) {
    return true;
  }
  return typeof err.message === 'string' && err.message.includes(field);
}
