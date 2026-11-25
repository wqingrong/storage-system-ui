// CPU 监控的实体定义。
//
// 数据来自调度服务写入的 cpu.db，主服务只读后原样下发：
// 字段与 cpu_samples 表一一对应，没有"均值/最大值"这类派生字段——
// 每个点就是一次采样，需要极值前端自己算即可。

/** 一个 CPU 采样点 */
export interface CpuSample {
  /** 采样完成时刻，Unix 毫秒 */
  ts: number
  /** 可读时间（后端按本地时区格式化） */
  time: string
  /** 总使用率 = 100 - idle，单位 % */
  usage: number
  /** 用户态 % */
  usr: number
  /** 内核态 % */
  sys: number
  /** 等 IO % */
  iowait: number
  /** 被虚拟化宿主抢占 % */
  steal: number
  load1: number
  load5: number
  load15: number
  /** 逻辑核数，load 需要除以它才有意义 */
  cores: number
  /** vmstat r：可运行进程数 */
  run_queue: number
  /** vmstat b：阻塞进程数 */
  blocked: number
}

/** 一段时间的原始采样点 */
export interface CpuHistory {
  series: CpuSample[]
  /** 实际返回的第一条节点时间 */
  from: string
  /** 实际返回的最后一条节点时间 */
  to: string
  /** 请求的起始时间；与 from 不同即表示被截断 */
  requested_from: string
  point_count: number
  /**
   * 是否被截断（单次上限 10000 点）。
   * 注意 point_count === 0 且 truncated === true 表示"这段时间没有采集记录"，
   * 不是被截断，两者靠 point_count 区分。
   */
  truncated: boolean
  schema_version: number
}

/** 采集侧现状 */
export interface CpuStatus {
  db_path: string
  file_size_bytes: number
  schema_version: number
  row_count: number
  last_sample_ts: number
  last_sample_time: string
  /** 距最后一次采样的秒数 */
  age_seconds: number
  /** 超过 factor × 采集间隔没有新数据 */
  stale: boolean

  history_enabled: boolean
  plan_exists: boolean
  sample_interval_sec: number
  keep_days: number
  next_execute_time?: string
  last_execute_time?: string
  last_err?: string
}

/** 监控设置 */
export interface MonitorSetting {
  /** 采集开关（等价于计划的启用状态） */
  history_enabled: boolean
  /** 采集周期，只支持 5/10/20/30/60 */
  sample_interval_sec: number
  /** 保留天数，1~30 */
  keep_days: number
  /** 计划是否存在；false 时前端提示"点击重建" */
  plan_exists: boolean
  next_execute_time?: string
  last_execute_time?: string
  last_err?: string
}

/** 采集周期可选项：必须是 60 的约数，否则秒级 cron 表达不出等间隔 */
export const SAMPLE_INTERVAL_OPTIONS = [
  { label: '5 秒', value: 5 },
  { label: '10 秒', value: 10 },
  { label: '20 秒', value: 20 },
  { label: '30 秒', value: 30 },
  { label: '1 分钟', value: 60 }
]

/** 保留时长可选项，上限 30 天 */
export const KEEP_DAYS_OPTIONS = [
  { label: '7 天', value: 7 },
  { label: '15 天', value: 15 },
  { label: '30 天', value: 30 }
]

/** 曲线时间范围快捷选项 */
export const HISTORY_RANGE_OPTIONS = [
  { label: '1 小时', value: 1 },
  { label: '6 小时', value: 6 },
  { label: '12 小时', value: 12 },
  { label: '24 小时', value: 24 },
  { label: '7 天', value: 168 }
]
