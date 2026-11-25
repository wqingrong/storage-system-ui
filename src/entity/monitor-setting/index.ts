// 监控设置（告警规则 / 触发日志 / 采集设置）的实体定义
//
// 说明：当前页面接口全部走 mock（见 views/.../monitor-setting/mock.ts），
// 这里的数据结构按「将来对接后端时不需要改前端」来设计：
// 字段一律 snake_case，与后端 entity 的 json tag 保持一致。

/** 告警级别 */
export type MonitorLevel = 'info' | 'warning' | 'error'

/** 规则类别：决定阈值上下文的取值范围 */
export type MonitorCategory = 'system' | 'service' | 'lvm' | 'storage'

/** 记录级别下限：all 表示提示及以上都记 */
export type MonitorRecordLevel = MonitorLevel | 'all'

/** 条件运算符 */
export type MonitorOperator = '>' | '>=' | '<' | '<=' | '=='

/** 一条告警日志（规则命中时写入） */
export interface MonitorLog {
  id: string
  /** 命中时间，YYYY-MM-DD HH:mm:ss */
  time: string
  level: MonitorLevel
  /** 事件描述，如「系统 CPU 利用率高于 60%」 */
  event: string
  /** 命中时的实际值，如 "72.4%" */
  value: string
  /**
   * 触发规则名称。
   * 存的是快照而不是规则 id：规则被改名或删除后，历史日志仍然可读。
   */
  rule_name: string
  category: MonitorCategory
  /** 监控对象，如「整机」「tank」「sdb」 */
  target: string
  /** 是否已读 */
  read: boolean
}

/** 一条告警规则 */
export interface MonitorRule {
  id: string
  enabled: boolean
  name: string
  category: MonitorCategory
  /** 监控对象，如「整机」「全部磁盘」「tank」 */
  target: string
  /** 指标，如 cpu_usage / mem_usage / pool_usage / disk_temp */
  metric: string
  operator: MonitorOperator
  threshold: number
  /** 阈值单位，如 % / ℃ / MB */
  unit: string
  /** 检测周期文案，如「1 分钟」 */
  period: string
  level: MonitorLevel
  /** 最近触发时间文案，空字符串表示从未触发 */
  last_trigger: string
}

/** 采集 / 记录设置 */
export interface MonitorSetting {
  /** 历史记录开关：关闭后规则仍实时检测，但命中结果不落库 */
  history_enabled: boolean
  /** 采样间隔（秒） */
  sample_interval_sec: number
  /** 历史保留天数，0 表示永久 */
  keep_days: number
  /** 记录级别下限 */
  record_level: MonitorRecordLevel
  /** 同一规则的静默期（分钟），避免同一问题刷屏 */
  silence_minutes: number
  /** 是否把严重级别推送到消息中心 */
  notify_enabled: boolean
  /** 上次保存时间，空字符串表示从未保存 */
  updated_at: string
}

/** 日志列表查询参数 */
export interface MonitorLogQuery {
  current: number
  size: number
  level?: string
  rule_name?: string
  /** 时间范围：24h / 7d / 30d */
  range?: string
  keyword?: string
}

/** 规则列表查询参数 */
export interface MonitorRuleQuery {
  current: number
  size: number
  /** enabled / disabled */
  status?: string
  category?: string
  keyword?: string
}

/** 分页返回，与后端既有列表接口形状一致 */
export interface MonitorPageResult<T> {
  records: T[]
  total: number
  current: number
  size: number
}

/** 级别展示文案与标签色 */
export const MONITOR_LEVEL_MAP: Record<
  MonitorLevel,
  { label: string; type: 'info' | 'warning' | 'danger' }
> = {
  info: { label: '提示', type: 'info' },
  warning: { label: '警告', type: 'warning' },
  error: { label: '严重', type: 'danger' }
}

/** 类别展示文案 */
export const MONITOR_CATEGORY_MAP: Record<MonitorCategory, string> = {
  system: '系统',
  service: '服务',
  lvm: 'LVM',
  storage: '存储空间'
}

/** 指标展示文案，规则表格的「触发条件」列用它拼装 */
export const MONITOR_METRIC_MAP: Record<string, string> = {
  cpu_usage: 'CPU 使用率',
  mem_usage: '内存使用率',
  disk_temp: '磁盘温度',
  pool_usage: '容量使用率',
  vg_free: '卷组剩余空间',
  raid_status: 'RAID 阵列状态',
  io_util: '磁盘 I/O 利用率',
  service_status: '服务运行状态'
}
