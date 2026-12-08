// 存储池告警中心实体定义。
//
// 字段一律 snake_case，与后端 entity/model_alert.go 的 json tag 保持一致，
// 避免前端再做一层字段映射。

/** 告警级别：OFF 只记流水不推送 */
export type AlertLevel = 'OFF' | 'INFO' | 'WARN' | 'CRITICAL'

/** 告警生命周期 */
export type AlertStatus = 'OPEN' | 'ACKED' | 'RESOLVED'

/** 级别可配档位 */
export type AlertPolicy = 'free' | 'no_off' | 'locked'

/** 事件作用范围 */
export type AlertScope = 'pool' | 'device' | 'job' | 'capacity'

/** 存储池告警域 */
export type AlertDomain = 'lvm' | 'zfs'

/**
 * 状态管理表格的一行。
 *
 * event_type 是后端事件注册表的键，前端只负责把它和用户选的级别提交回去，
 * 不允许前端自造事件类型。
 */
export interface AlertRuleView {
  event_type: string
  domain: AlertDomain
  scope: AlertScope
  /** 分组标题：池状态 / 成员盘 / 作业与容量 */
  group: string
  /** 中文状态名 */
  label: string
  /** 这个状态对数据意味着什么 */
  meaning: string
  /** 什么情况下会进入这个状态 */
  trigger: string
  default_level: AlertLevel
  /** 当前生效级别（未覆盖时等于默认值） */
  level: AlertLevel
  /** 是否被用户改过 */
  overridden: boolean
  policy: AlertPolicy
  /** 近 7 天触发次数 */
  recent_count: number
}

/** 一条告警消息 */
export interface AlertRecord {
  id: number
  alert_key: string
  alert_type: string
  domain: AlertDomain
  pool_type: string
  pool_name: string
  pool_uuid: string
  level: AlertLevel
  title: string
  summary: string
  detail: string
  status: AlertStatus
  is_read: number
  read_at: string
  read_by: string
  from_state: string
  to_state: string
  raw_state: string
  first_seen_at: string
  last_seen_at: string
  resolved_at: string
  acked_at: string
  acked_by: string
  notify_count: number
  last_notify_at: string
  next_notify_at: string
  extra: string
  create_at: string
  update_at: string
}

/** 一条状态迁移流水 */
export interface AlertEvent {
  id: number
  event_id: string
  alert_key: string
  event_type: string
  domain: AlertDomain
  pool_type: string
  pool_name: string
  scope: AlertScope
  from_state: string
  to_state: string
  raw_before: string
  raw_after: string
  level: string
  message: string
  snapshot: string
  occurred_at: string
  create_at: string
}

/** 巡检抑制参数 */
export interface AlertConfig {
  confirm_rounds: number
  recover_rounds: number
  capacity_hysteresis: number
  collect_fail_rounds: number
  missing_rounds: number
  /** 重提醒按级别拆开：间隔（分钟，0=该级别不重提醒）+ 首次之外的重复次数 */
  repeat_info_min: number
  repeat_info_max: number
  repeat_warn_min: number
  repeat_warn_max: number
  repeat_critical_min: number
  repeat_critical_max: number
  op_silence_min: number
  global_rate_limit: number
  updated_at?: string
}

/** 成员盘 / vdev 快照 */
export interface DeviceSnapshot {
  name: string
  path: string
  serial: string
  state: string
  raw_state: string
}

/** 作业快照 */
export interface JobSnapshot {
  kind: string
  state: string
  progress_pct: number
  errors: number
}

/** 容量快照 */
export interface CapacitySnapshot {
  total_bytes: number
  used_bytes: number
  used_pct: number
  warn_pct: number
  over: boolean
}

/** 存储空间（软 RAID 上的 LV）容量快照：容量告警的真实判定对象，ZFS 没有这一层 */
export interface VolumeSnapshot {
  name: string
  volume_name: string
  vg_name: string
  mount_path: string
  file_system: string
  mounted: boolean
  total_bytes: number
  used_bytes: number
  used_pct: number
  warn_pct: number
  over: boolean
}

/** 单个池当前状态（四层 + 存储空间） */
export interface PoolStateSnapshot {
  domain: AlertDomain
  pool_type: string
  pool_name: string
  pool_uuid: string
  state: string
  raw_state: string
  registered: boolean
  devices: DeviceSnapshot[]
  job: JobSnapshot
  capacity: CapacitySnapshot
  /** 只有 LVM 池有值 */
  volumes?: VolumeSnapshot[]
  collect_err: string
}

export interface ScanReport {
  started_at: string
  duration_ms: number
  pools: number
  changed: number
  events: number
  notified: number
  baseline: boolean
  /** 是否由界面手动触发（会忽略重提醒节拍，把当前异常告警重推一遍） */
  manual: boolean
  errors: string[] | null
}

export interface AlertListResult {
  records: AlertRecord[]
  total: number
  page: number
  page_size: number
}

/**
 * 告警闭环概览。
 *
 * 和"未读数"是两个维度：已读只说明有人点开看过，不代表问题解决了。
 * 一条降级告警可能被读了很多次却一直没换盘，stale 就是专门盯这种情况的。
 */
export interface AlertSummary {
  open: number
  acked: number
  stale: number
  resolved_24h: number
  unread: number
}

export interface AlertEventListResult {
  records: AlertEvent[]
  total: number
  page: number
  page_size: number
}

/** 级别展示配置：颜色与文案统一在这里，避免各页面各写一套 */
export const ALERT_LEVEL_META: Record<AlertLevel, { label: string; color: string; type: string }> =
  {
    OFF: { label: '关闭', color: '#909399', type: 'info' },
    INFO: { label: '提示', color: '#409eff', type: 'info' },
    WARN: { label: '警告', color: '#e6a23c', type: 'warning' },
    CRITICAL: { label: '严重', color: '#f56c6c', type: 'danger' }
  }
