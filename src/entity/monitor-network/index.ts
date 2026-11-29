// 网络监控的实体定义。
//
// 数据来自调度服务写入的 network.db，主服务只读后原样下发：
// 字段与 network_samples 表一一对应，没有"均值/峰值"这类派生字段——
// 每个点就是一个采样窗口的速率，需要极值前端自己算即可。
//
// 方向口径（最容易搞反，改动前先读）：
//   rx = 下行 / 接收，流量从网络进入主机；
//   tx = 上行 / 发送，流量从主机发往网络。
//
// 单位：bps 是**字节/秒**（与磁盘 IO 一致），展示带宽时用 toMbps() 换算；
// pps 是包/秒；err/drop 是该窗口内**新增**的计数，不是累计值。

/** 一个网口在一个采样窗口内的速率 */
export interface NetworkSample {
  /** 采样完成时刻，Unix 毫秒 */
  ts: number
  /** 可读时间（后端按本地时区格式化） */
  time: string
  /** 网口名：eth0 / ens192 / bond0 */
  iface: string
  /** 下行速率，字节/秒 */
  rx_bps: number
  /** 上行速率，字节/秒 */
  tx_bps: number
  /** 下行包速率 */
  rx_pps: number
  /** 上行包速率 */
  tx_pps: number
  /** 窗口内新增接收错误 */
  rx_err: number
  /** 窗口内新增发送错误 */
  tx_err: number
  /** 窗口内新增接收丢包 */
  rx_drop: number
  /** 窗口内新增发送丢包 */
  tx_drop: number
}

/** 一个网口在查询区间内的点（时间升序） */
export interface NetworkSeries {
  iface: string
  points: NetworkSample[]
}

/** 一段时间的网络采样，按网口分组 */
export interface NetworkHistory {
  series: NetworkSeries[]
  /** 实际返回的第一条节点时间 */
  from: string
  /** 实际返回的最后一条节点时间 */
  to: string
  /** 请求的起始时间；与 from 不同即表示被截断 */
  requested_from: string
  /** 所有网口加起来的点数 */
  point_count: number
  /**
   * 是否被截断（单次上限 10000 行，所有网口合计）。
   * point_count === 0 且 truncated === true 表示"这段时间没有采集记录"。
   */
  truncated: boolean
  schema_version: number
}

/** 采集侧现状 */
export interface NetworkStatus {
  db_path: string
  file_size_bytes: number
  schema_version: number
  row_count: number
  /** 当前库里有几个网口 */
  iface_count: number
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

/** 网络曲线的三个视图 */
export type NetworkMetricKey = 'bandwidth' | 'pps' | 'errors'

/** 字节/秒 → Mbps，保留 3 位小数（1 Gbps 以下看得清，10 Gbps 也不失真） */
export function toMbps(bytesPerSecond: number): number {
  return Math.round(((bytesPerSecond * 8) / 1e6) * 1000) / 1000
}

/** 速率文本：>= 1 Gbps 用 Gbps，其余用 Mbps */
export function formatMbps(bytesPerSecond: number): string {
  const mbps = toMbps(bytesPerSecond)
  if (mbps >= 1000) {
    return `${(mbps / 1000).toFixed(2)} Gbps`
  }
  return `${mbps.toFixed(mbps >= 100 ? 0 : 1)} Mbps`
}
