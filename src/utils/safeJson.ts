/** simple-cloud 雪花/长整型 ID 可能超过 JS Number.MAX_SAFE_INTEGER，需在 JSON.parse 前转为字符串 */
const STRING_LITERAL_OR_INTEGER = /("(?:\\.|[^"\\])*")|(-?\d+)(?=\s*[,}\]])/g

/**
 * 安全解析后端 JSON：将超出安全整数范围的整数字面量转为字符串，
 * 避免 JSON.parse 先转成 Number 时造成 Long 精度丢失；小整数保持 number 不影响分页与状态字段。
 */
export function parseJsonSafely<T = unknown>(text: string): T {
  const normalized = text.replace(
    STRING_LITERAL_OR_INTEGER,
    (match, stringLiteral: string | undefined, integer: string | undefined) => {
      if (stringLiteral !== undefined) return stringLiteral
      if (integer !== undefined && !Number.isSafeInteger(Number(integer))) {
        return `"${integer}"`
      }
      return match
    },
  )
  return JSON.parse(normalized) as T
}
