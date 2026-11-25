// 监控设置页的临时数据源（不接后端）
//
// 约定：
//   1. 每个方法都返回 Promise，参数与返回结构与将来的 HTTP 接口形状一致，
//      对接时只改这里的实现，页面组件不用动；
//   2. 内部加 200~400ms 延迟，让 loading 与空态在开发时就能看到真实效果；
//   3. 数据是模块级内存态，刷新页面即复位（规则开关、设置改动会短暂保留）。
//
// 对接后端时把每个方法体换成 `return request.get(...)` 即可，签名保持不变。

import type {
  MonitorLog,
  MonitorLogQuery,
  MonitorPageResult,
  MonitorRule,
  MonitorRuleQuery,
  MonitorSetting
} from '@/entity/monitor-setting'

/** 模拟网络延迟，让骨架屏 / loading 有可见效果 */
const delay = (ms = 260) => new Promise((resolve) => setTimeout(resolve, ms))

/** 相对当前时间生成 "YYYY-MM-DD HH:mm:ss"，让 mock 数据看起来是新鲜的 */
function timeAgo(minutes: number): string {
  const d = new Date(Date.now() - minutes * 60 * 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

/** 日志种子数据：事件、当前值、规则名、来源，一一对应 */
const LOG_SEEDS: Array<Omit<MonitorLog, 'id' | 'time' | 'read'>> = [
  {
    level: 'warning',
    event: '系统 CPU 利用率高于 60%',
    value: '72.4%',
    rule_name: 'CPU 使用率告警',
    category: 'system',
    target: '整机'
  },
  {
    level: 'error',
    event: '存储池 tank 容量使用率高于 90%',
    value: '93.6%',
    rule_name: '存储池容量告警',
    category: 'storage',
    target: 'tank'
  },
  {
    level: 'info',
    event: '硬盘 sdb 温度高于 45℃',
    value: '47℃',
    rule_name: '磁盘温度告警',
    category: 'system',
    target: 'sdb'
  },
  {
    level: 'warning',
    event: '内存使用率高于 80%',
    value: '84.1%',
    rule_name: '内存使用率告警',
    category: 'system',
    target: '整机'
  },
  {
    level: 'error',
    event: 'RAID 阵列 md0 处于降级状态',
    value: 'degraded',
    rule_name: 'RAID 阵列状态异常',
    category: 'storage',
    target: 'md0'
  },
  {
    level: 'info',
    event: '卷组 vg_data 剩余空间低于 15%',
    value: '12.3%',
    rule_name: '卷组剩余空间告警',
    category: 'lvm',
    target: 'vg_data'
  }
]

/** 26 条日志，跨最近三天，前 3 条未读 */
const logs: MonitorLog[] = Array.from({ length: 26 }, (_, i) => {
  const seed = LOG_SEEDS[i % LOG_SEEDS.length]
  return {
    ...seed,
    id: `log-${i + 1}`,
    time: timeAgo(8 + i * 97),
    read: i > 2
  }
})

/** 规则种子：与后端将来的 monitor_rule 表字段对齐 */
const rules: MonitorRule[] = [
  {
    id: 'rule-1',
    enabled: true,
    name: 'CPU 使用率告警',
    category: 'system',
    target: '整机',
    metric: 'cpu_usage',
    operator: '>',
    threshold: 60,
    unit: '%',
    period: '1 分钟',
    level: 'warning',
    last_trigger: timeAgo(8)
  },
  {
    id: 'rule-2',
    enabled: true,
    name: '内存使用率告警',
    category: 'system',
    target: '整机',
    metric: 'mem_usage',
    operator: '>',
    threshold: 80,
    unit: '%',
    period: '1 分钟',
    level: 'warning',
    last_trigger: timeAgo(120)
  },
  {
    id: 'rule-3',
    enabled: true,
    name: '存储池容量告警',
    category: 'storage',
    target: 'tank',
    metric: 'pool_usage',
    operator: '>',
    threshold: 90,
    unit: '%',
    period: '5 分钟',
    level: 'error',
    last_trigger: timeAgo(26)
  },
  {
    id: 'rule-4',
    enabled: true,
    name: '磁盘温度告警',
    category: 'system',
    target: '全部磁盘',
    metric: 'disk_temp',
    operator: '>',
    threshold: 45,
    unit: '℃',
    period: '5 分钟',
    level: 'info',
    last_trigger: timeAgo(300)
  },
  {
    id: 'rule-5',
    enabled: false,
    name: 'LVM I/O 利用率',
    category: 'lvm',
    target: 'vg_data',
    metric: 'io_util',
    operator: '>',
    threshold: 85,
    unit: '%',
    period: '1 分钟',
    level: 'warning',
    last_trigger: ''
  },
  {
    id: 'rule-6',
    enabled: true,
    name: 'RAID 阵列状态异常',
    category: 'storage',
    target: '全部阵列',
    metric: 'raid_status',
    operator: '==',
    threshold: 1,
    unit: '',
    period: '1 分钟',
    level: 'error',
    last_trigger: timeAgo(46)
  }
]

/** 设置项：默认与原型一致，接后端后由 GET 接口覆盖 */
let setting: MonitorSetting = {
  history_enabled: true,
  sample_interval_sec: 30,
  keep_days: 30,
  record_level: 'warning',
  silence_minutes: 15,
  notify_enabled: true,
  updated_at: timeAgo(180)
}

/** 按关键字在若干字段里做包含匹配 */
function includesAny(keyword: string | undefined, ...fields: string[]): boolean {
  if (!keyword) {
    return true
  }
  const k = keyword.trim().toLowerCase()
  if (!k) {
    return true
  }
  return fields.some((f) => f.toLowerCase().includes(k))
}

/** 时间范围过滤：把 YYYY-MM-DD HH:mm:ss 解析成时间戳再比 */
function inRange(time: string, range: string | undefined): boolean {
  if (!range) {
    return true
  }
  const hours: Record<string, number> = { '24h': 24, '7d': 24 * 7, '30d': 24 * 30 }
  const limit = hours[range]
  if (!limit) {
    return true
  }
  const t = new Date(time.replace(/-/g, '/')).getTime()
  if (Number.isNaN(t)) {
    return true
  }
  return Date.now() - t <= limit * 60 * 60 * 1000
}

/** 通用分页切片 */
function paginate<T>(list: T[], current: number, size: number): MonitorPageResult<T> {
  const start = (current - 1) * size
  return {
    records: list.slice(start, start + size),
    total: list.length,
    current,
    size
  }
}

/** 未读条数：Tab 徽标与工具栏都用它 */
export function countUnreadLogs(): number {
  return logs.filter((l) => !l.read).length
}

/** 规则总数与启用数 */
export function countRules(): { total: number; enabled: number } {
  return { total: rules.length, enabled: rules.filter((r) => r.enabled).length }
}

/** 日志列表 */
export async function fetchMonitorLogList(
  query: MonitorLogQuery
): Promise<MonitorPageResult<MonitorLog>> {
  await delay()
  const filtered = logs.filter(
    (l) =>
      (!query.level || l.level === query.level) &&
      (!query.rule_name || l.rule_name === query.rule_name) &&
      inRange(l.time, query.range) &&
      includesAny(query.keyword, l.event, l.value, l.rule_name, l.target)
  )
  return paginate(filtered, query.current, query.size)
}

/** 规则列表 */
export async function fetchMonitorRuleList(
  query: MonitorRuleQuery
): Promise<MonitorPageResult<MonitorRule>> {
  await delay()
  const filtered = rules.filter(
    (r) =>
      (!query.status || (query.status === 'enabled' ? r.enabled : !r.enabled)) &&
      (!query.category || r.category === query.category) &&
      includesAny(query.keyword, r.name, r.target)
  )
  return paginate(filtered, query.current, query.size)
}

/** 规则名列表：日志页的「全部规则」下拉用它，避免写死选项 */
export async function fetchMonitorRuleNames(): Promise<string[]> {
  await delay(120)
  return rules.map((r) => r.name)
}

/** 读取设置 */
export async function fetchMonitorSetting(): Promise<MonitorSetting> {
  await delay(180)
  return { ...setting }
}

/** 保存设置 */
export async function saveMonitorSetting(data: MonitorSetting): Promise<MonitorSetting> {
  await delay(320)
  setting = { ...data, updated_at: timeAgo(0) }
  return { ...setting }
}

/** 历史记录开关（单独一个方法：设置页与日志页横幅都会调它） */
export async function toggleMonitorHistory(enabled: boolean): Promise<MonitorSetting> {
  await delay(220)
  setting = { ...setting, history_enabled: enabled, updated_at: timeAgo(0) }
  return { ...setting }
}

/** 规则启停 */
export async function toggleMonitorRule(id: string, enabled: boolean): Promise<void> {
  await delay(200)
  const target = rules.find((r) => r.id === id)
  if (target) {
    target.enabled = enabled
  }
}

/** 保存规则（id 为空表示新增） */
export async function saveMonitorRule(data: MonitorRule): Promise<MonitorRule> {
  await delay(300)
  if (data.id) {
    const index = rules.findIndex((r) => r.id === data.id)
    if (index >= 0) {
      rules[index] = { ...data }
    }
    return { ...data }
  }
  const created: MonitorRule = { ...data, id: `rule-${Date.now()}`, last_trigger: '' }
  rules.unshift(created)
  return { ...created }
}

/** 删除规则 */
export async function deleteMonitorRule(id: string): Promise<void> {
  await delay(220)
  const index = rules.findIndex((r) => r.id === id)
  if (index >= 0) {
    rules.splice(index, 1)
  }
}

/** 标记单条已读 */
export async function markMonitorLogRead(id: string): Promise<void> {
  await delay(120)
  const target = logs.find((l) => l.id === id)
  if (target) {
    target.read = true
  }
}

/** 全部标记已读 */
export async function markAllMonitorLogsRead(): Promise<void> {
  await delay(200)
  logs.forEach((l) => {
    l.read = true
  })
}

/** 清空日志 */
export async function clearMonitorLogs(): Promise<void> {
  await delay(260)
  logs.splice(0, logs.length)
}
