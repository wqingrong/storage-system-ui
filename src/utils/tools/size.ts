/**
 * 容量数值换算。
 *
 * 后端 LVM 侧返回的是已格式化字符串（1.82T / 500.00G），ZFS 侧返回原始字节，
 * 两页展示都要在字节与字符串之间来回换，集中在这里避免各页面各写一套解析规则。
 */

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const

/** 字节数格式化 */
export function formatBytes(bytes?: number | null): string {
  if (bytes === 0) return '0 B'
  if (!bytes || !Number.isFinite(bytes) || bytes < 0) return '—'
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024
    unit += 1
  }
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2
  return `${value.toFixed(digits)} ${BYTE_UNITS[unit]}`
}

const SIZE_PATTERN = /^\s*([\d.]+)\s*([KMGTP]?)\s*I?B?\s*$/i

/** 解析后端已格式化的容量字符串（如 1.82T、500.00G），无效时返回 null */
export function parseSizeToBytes(text?: string | null): number | null {
  if (!text) return null
  const matched = SIZE_PATTERN.exec(text)
  if (!matched) return null
  const value = Number.parseFloat(matched[1])
  if (!Number.isFinite(value)) return null
  const suffix = matched[2] ? matched[2].toUpperCase() : ''
  const exponent = suffix ? 'KMGTP'.indexOf(suffix) + 1 : 0
  return value * Math.pow(1024, exponent)
}
