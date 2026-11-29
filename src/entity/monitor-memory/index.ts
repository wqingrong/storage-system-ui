// 内存监控的实体定义。
//
// 数据来自调度服务写入的 memory.db，主服务只读后原样下发：
// 字段与 memory_samples 表一一对应，没有"均值/峰值"这类派生字段——
// 每个点就是某一时刻 /proc/meminfo 的一次快照，需要极值前端自己算即可。
//
// 单位：所有容量字段都是 **byte**，展示时用 formatBytes() / toGB() 换算。
//
// 口径（最容易搞混，改动前先读）：
//   used = total - free - buffers - cached，与 free(1) 的 used 一致；
//   available 是内核估算的"真正可用"，含可回收缓存，所以 available > free 是常态；
//   usage_pct 基于 used，因此它不等于 (total - available) / total。

/** 一个内存采样点 */
export interface MemorySample {
  /** 采样时刻，Unix 毫秒 */
  ts: number
  /** 可读时间（后端按本地时区格式化） */
  time: string
  total_bytes: number
  /** 已用（free 口径，不含可回收缓存） */
  used_bytes: number
  /** 完全空闲 */
  free_bytes: number
  /** 内核估算可用（含可回收缓存） */
  available_bytes: number
  buffers_bytes: number
  /** Cached + SReclaimable - Shmem，与 free(1) 的 buff/cache 对齐 */
  cached_bytes: number
  swap_total_bytes: number
  swap_used_bytes: number
  /** 使用率 = used / total × 100 */
  usage_pct: number
  /** Swap 使用率；没有 swap 时为 0 */
  swap_usage_pct: number
}

/** 一段时间的原始采样点（单序列，时间升序） */
export interface MemoryHistory {
  series: MemorySample[]
  /** 实际返回的第一条节点时间 */
  from: string
  /** 实际返回的最后一条节点时间 */
  to: string
  /** 请求的起始时间；与 from 不同即表示被截断 */
  requested_from: string
  point_count: number
  /**
   * 是否被截断（单次上限 10000 点）。
   * point_count === 0 且 truncated === true 表示"这段时间没有采集记录"。
   */
  truncated: boolean
  schema_version: number
}

/** 采集侧现状 */
export interface MemoryStatus {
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

/** 内存曲线的四个视图，与页头维度里的"规划指标"对应 */
export type MemoryMetricKey = 'usage' | 'capacity' | 'cache' | 'swap'

const GIB = 1024 ** 3

/** 字节 → GiB，保留 2 位小数（曲线用它当 Y 轴数值） */
export function toGB(bytes: number): number {
  return Math.round((bytes / GIB) * 100) / 100
}

/** 字节 → 可读文本：容量类一律按 1024 进制，与 free -h 的口径一致 */
export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 0) {
    return '0 B'
  }
  if (bytes >= GIB) {
    return `${(bytes / GIB).toFixed(2)} GB`
  }
  const mib = bytes / 1024 ** 2
  if (mib >= 1) {
    return `${mib.toFixed(0)} MB`
  }
  return `${(bytes / 1024).toFixed(0)} KB`
}
