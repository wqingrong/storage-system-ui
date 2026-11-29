// 性能采集（CPU / 内存 / 网络）的设置实体。
//
// 三个域各自独立：各有自己的采集周期、保留天数与启停状态，
// 对应调度服务里三个独立的 function 计划（cpu_monitor / memory_monitor / network_monitor）。
// 字段名与后端 entity.MonitorDomainSetting 的 json tag 一一对应。

/** 采集域标识，顺序即页面渲染顺序 */
export type PerformanceDomain = 'cpu' | 'memory' | 'network'

export const PERFORMANCE_DOMAINS: PerformanceDomain[] = ['cpu', 'memory', 'network']

/** 单个采集域的计划侧设置 */
export interface MonitorDomainSetting {
  domain: PerformanceDomain
  /** 后端给的展示名，前端只作兜底，实际文案用 PERFORMANCE_DOMAIN_META */
  label: string
  /** 启停状态（等价于该域计划的启用状态） */
  history_enabled: boolean
  /** 采集周期，只支持 5/10/20/30/60 */
  sample_interval_sec: number
  /** 保留天数，1~30 */
  keep_days: number
  /** 计划是否存在；false 时打开开关会按默认参数重建 */
  plan_exists: boolean
  next_execute_time?: string
  last_execute_time?: string
  last_err?: string
}

/** 三个域的完整设置 */
export interface MonitorSettings {
  cpu: MonitorDomainSetting
  memory: MonitorDomainSetting
  network: MonitorDomainSetting
}

/**
 * 单个域的数据侧现状。
 *
 * 不走 /monitor/setting：那里只回计划配置，行数、库体积、断采判定要开库文件，
 * 由各域的 /status 接口提供（cpu/memory/network 字段形状一致）。
 */
export interface DomainRuntimeStatus {
  row_count: number
  file_size_bytes: number
  last_sample_time: string
  age_seconds: number
  stale: boolean
  /** 仅网络域有：当前采集了几个网口，估算占用时按它乘 */
  iface_count?: number
}

/** 域展示元信息：标题、采集范围、各字段的说明文案 */
export const PERFORMANCE_DOMAIN_META: Record<
  PerformanceDomain,
  { label: string; desc: string; intervalHint: string; sizeHint: string }
> = {
  cpu: {
    label: 'CPU 采集',
    desc: '按周期记录 CPU 使用率、用户态/内核态/等 IO 占比与系统负载，写入 cpu.db。「历史监控曲线」的 CPU 维度读这份数据。',
    intervalHint: '采集窗口固定 1 秒，周期决定多久采一次。',
    sizeHint: '按单条约 170 字节估算，实际以库文件大小为准。'
  },
  memory: {
    label: '内存采集',
    desc: '按周期记录内存总量、已用、可用、缓存与 Swap 占用，写入 memory.db。内存变化比 CPU 慢，周期可以放宽。',
    intervalHint: '内存是瞬时快照，周期越短越能抓到短时峰值。',
    sizeHint: '按单条约 170 字节估算，实际以库文件大小为准。'
  },
  network: {
    label: '网络采集',
    desc: '按周期记录各网口的上下行带宽、包速率、错误与丢包，写入 network.db。回环、容器与网桥虚拟口会被过滤。',
    intervalHint: '采集内部固定 sleep 1 秒算速率，周期需大于该窗口。',
    sizeHint: '按每网口一条、单条约 170 字节估算，实际以库文件大小为准。'
  }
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
