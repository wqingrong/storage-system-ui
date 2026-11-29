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

/** 采集周期与保留时长的可选项见 entity/monitor-performance：设置页已按域拆分 */

/** 曲线时间范围快捷选项 */
export const HISTORY_RANGE_OPTIONS = [
  { label: '1 小时', value: 1 },
  { label: '6 小时', value: 6 },
  { label: '12 小时', value: 12 },
  { label: '24 小时', value: 24 },
  { label: '7 天', value: 168 }
]
