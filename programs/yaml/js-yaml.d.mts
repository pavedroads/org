// The little of js-yaml that our programs use.
export const CORE_SCHEMA: unknown
export function load(text: string, options?: { schema?: unknown, filename?: string }): unknown
export class YAMLException extends Error {
  reason: string
  mark?: { line: number, column: number }
}
