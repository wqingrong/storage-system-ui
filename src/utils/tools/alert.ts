/**
 * 告警展示层的格式化工具。
 *
 * 只处理"给人看"的转换，不掺业务判断：级别含义在 backend 的注册表里，
 * 这里只负责把字符串变成人能一眼扫过的时间和标签。
 */

/**
 * 时间显示。
 *
 * 巡检时间是后端本地时间字符串（YYYY-MM-DD HH:MM:SS），不带时区，
 * 直接 new Date() 在各浏览器上解析行为不一致，所以这里手工切字符串，
 * 不做时区换算——展示的就是服务器时间，和日志能对上。
 */
export function formatAlertTime(value?: string): string {
  if (!value) {
    return '—'
  }
  // 兼容 "2026-01-02T03:04:05Z" 与 "2026-01-02 03:04:05" 两种写法
  const text = value.replace('T', ' ').replace('Z', '')
  return text.slice(0, 19)
}

/**
 * 相对时间：告警列表里"多久之前"比绝对时间更有信息量。
 *
 * 超过一天就直接给日期——"27 小时前"没人愿意换算。
 */
export function fromNowText(value?: string): string {
  if (!value) {
    return '—'
  }
  const text = value.replace('T', ' ').replace('Z', '').slice(0, 19)
  const ts = Date.parse(text.replace(/-/g, '/'))
  if (Number.isNaN(ts)) {
    return text
  }
  const diff = Date.now() - ts
  if (diff < 0) {
    return '刚刚'
  }
  const min = Math.floor(diff / 60000)
  if (min < 1) {
    return '刚刚'
  }
  if (min < 60) {
    return `${min} 分钟前`
  }
  const hour = Math.floor(min / 60)
  if (hour < 24) {
    return `${hour} 小时前`
  }
  const day = Math.floor(hour / 24)
  if (day < 30) {
    return `${day} 天前`
  }
  return text.slice(0, 10)
}

/** 存储池类型的中文名，前端多处要用，统一在这里 */
export function poolTypeText(poolType?: string): string {
  switch (poolType) {
    case 'SOFT_LVM':
      return '软 RAID'
    case 'ZFS':
      return 'ZFS'
    default:
      return poolType || '未知类型'
  }
}

/** 把后端时间字符串转成时间戳，解析失败返回 null（不抛错，交给调用方降级展示） */
export function parseAlertTime(value?: string): number | null {
  if (!value) {
    return null
  }
  const text = value.replace('T', ' ').replace('Z', '').slice(0, 19)
  const ts = Date.parse(text.replace(/-/g, '/'))
  return Number.isNaN(ts) ? null : ts
}

/**
 * 持续时长：从首次发现到恢复（未恢复则算到现在）。
 *
 * 这是判断"异常处理完了还是一直挂着"的唯一依据：
 * 未恢复的告警持续越久，越可能已经被人忽略；已恢复的告警则能看出这次处理得快不快。
 */
export function durationText(from?: string, to?: string): string {
  const start = parseAlertTime(from)
  if (start === null) {
    return '—'
  }
  const end = to ? parseAlertTime(to) : Date.now()
  if (end === null) {
    return '—'
  }
  const diff = end - start
  if (diff < 0) {
    return '—'
  }
  const min = Math.floor(diff / 60000)
  if (min < 1) {
    return '不到 1 分钟'
  }
  if (min < 60) {
    return `${min} 分钟`
  }
  const hour = Math.floor(min / 60)
  if (hour < 24) {
    return `${hour} 小时`
  }
  const day = Math.floor(hour / 24)
  const restHour = hour % 24
  return restHour > 0 ? `${day} 天 ${restHour} 小时` : `${day} 天`
}

/**
 * 是否已长时间未处理。
 *
 * 阈值 24 小时是刻意选的：一轮巡检 5 分钟，坏 2 轮确认也就 10 分钟出告警，
 * 一天还没恢复基本可以断定"没人管"或"恢复失败没人跟进"，需要主动顶到最前面。
 */
export function isStaleAlert(firstSeen?: string, status?: string, hours = 24): boolean {
  if (status === 'RESOLVED') {
    return false
  }
  const start = parseAlertTime(firstSeen)
  if (start === null) {
    return false
  }
  return Date.now() - start > hours * 3600 * 1000
}

/** 告警域的中文名 */
export function alertDomainText(domain?: string): string {
  switch (domain) {
    case 'lvm':
      return '软 RAID'
    case 'zfs':
      return 'ZFS'
    default:
      return domain || '—'
  }
}
