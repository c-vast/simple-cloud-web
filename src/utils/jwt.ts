import { parseJsonSafely } from './safeJson'
import type { LongId } from '@/api/types'

export interface JwtClaims {
  userId?: LongId
  sub?: string
  type?: string
  exp?: number
  iat?: number
}

/** 解析 JWT payload（仅读取明文 claims，不校验签名，签名由网关校验） */
export function parseJwtClaims(token: string): JwtClaims | null {
  try {
    const parts = token.split('.')
    if (parts.length < 2 || !parts[1]) return null
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    const json = decodeURIComponent(
      atob(padded)
        .split('')
        .map((char) => `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`)
        .join(''),
    )
    return parseJsonSafely<JwtClaims>(json)
  } catch {
    return null
  }
}
