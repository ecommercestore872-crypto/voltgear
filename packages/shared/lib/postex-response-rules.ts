/** Small helpers for reading PostEx API answers. Shared by the booking, tracking, cancel, pickup and connectivity code. */

export function asNullableString(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value).trim();
  return s.length ? s : null;
}

export function postExStatusOk(statusCode: unknown): boolean {
  return statusCode === "200" || statusCode === 200 || statusCode === "201" || statusCode === 201;
}

export function parsePostExBodyFields(body: unknown): {
  statusCode: string | null;
  statusMessage: string | null;
  message: string | null;
  error: string | null;
} {
  if (!body || typeof body !== "object") {
    return { statusCode: null, statusMessage: null, message: null, error: null };
  }
  const record = body as Record<string, unknown>;
  return {
    statusCode: asNullableString(record.statusCode),
    statusMessage: asNullableString(record.statusMessage),
    message: asNullableString(record.message),
    error: asNullableString(record.error),
  };
}
