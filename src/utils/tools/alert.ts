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
