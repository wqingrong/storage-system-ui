import request from '@utils/http'
import type {
  AlertConfig,
  AlertDomain,
  AlertEvent,
  AlertEventListResult,
  AlertLevel,
  AlertListResult,
  AlertRuleView,
  AlertRecord,
  AlertSummary,
  PoolStateSnapshot,
  ScanReport
} from '@/entity/alert'

/**
 * 状态清单 + 当前级别，前端「状态管理」表格直接用。
 *
 * domain 传 lvm / zfs，两者状态域完全独立，不做合并。
 */
export function fetchAlertRules(domain: AlertDomain) {
  return request.get<AlertRuleView[]>({
    url: '/alert/rules',
    params: { domain },
    loading: false
  })
}

/** 修改单个状态的告警级别（保存即生效，下一轮巡检使用） */
export function updateAlertRule(eventType: string, level: AlertLevel) {
  return request.put<{ event_type: string; level: AlertLevel }>({
    url: '/alert/rule',
    data: { event_type: eventType, level }
  })
}

/**
 * 恢复某个域的全部默认级别。
 *
 * domain 走 query 而不是 body：http 封装会把 POST 的 params 折进 data，
 * 后端这里是 c.Query("domain")，塞进 body 会取不到。
 */
export function resetAlertRules(domain: AlertDomain) {
  return request.post({
    url: `/alert/rules/reset?domain=${encodeURIComponent(domain)}`
  })
}

/** 巡检抑制参数（确认轮数、滞回、重提醒等） */
export function fetchAlertConfig() {
  return request.get<AlertConfig>({
    url: '/alert/config',
    loading: false
  })
}

export function saveAlertConfig(cfg: AlertConfig) {
  return request.put<AlertConfig>({
    url: '/alert/config',
    data: cfg
  })
}

/** 告警列表 */
export function fetchAlerts(params: {
  domain?: string
  pool_type?: string
  pool_name?: string
  level?: string
  status?: string
  is_read?: number
  keyword?: string
  page?: number
  page_size?: number
}) {
  return request.get<AlertListResult>({
    url: '/alert/list',
    params,
    loading: false
  })
}

/** 未读数，顶栏角标用 */
export function fetchAlertUnreadCount() {
  return request.get<{ count: number }>({
    url: '/alert/unreadCount',
    loading: false
  })
}

/** 单条详情，附带该池最近的状态流水（events 是流水，不是告警） */
export function fetchAlertDetail(id: number) {
  return request.get<{ alert: AlertRecord; events: AlertEvent[] }>({
    url: '/alert/detail',
    params: { id },
    loading: false
  })
}

export function markAlertsRead(ids: number[]) {
  return request.post({ url: '/alert/read', data: { ids } })
}

export function markAllAlertsRead() {
  return request.post({ url: '/alert/readAll' })
}

/** 确认告警：停止重提醒，但巡检继续跟踪到恢复 */
export function ackAlert(id: number) {
  return request.post({ url: '/alert/ack', data: { id } })
}

/**
 * 删除告警记录（可批量）。
 *
 * 只删 sys_alert，状态流水不受影响，详情抽屉里的时间线仍然完整。
 * 删未恢复的告警要谨慎：下一轮巡检会重新检出并再推一次。
 */
export function deleteAlerts(ids: number[]) {
  return request.post<{ deleted: number }>({ url: '/alert/delete', data: { ids } })
}

/** 清理已恢复的告警；beforeDays=0 表示清空全部已恢复 */
export function clearResolvedAlerts(beforeDays = 0) {
  return request.post<{ deleted: number }>({
    url: '/alert/clear',
    data: { before_days: beforeDays }
  })
}

/** 最近一轮巡检的池状态快照 */
export function fetchPoolStates() {
  return request.get<{ records: PoolStateSnapshot[]; last_report: ScanReport | null }>({
    url: '/alert/states',
    loading: false
  })
}

/** 状态迁移流水 */
export function fetchAlertEvents(params: {
  domain?: string
  pool_type?: string
  pool_name?: string
  event_type?: string
  page?: number
  page_size?: number
}) {
  return request.get<AlertEventListResult>({
    url: '/alert/events',
    params,
    loading: false
  })
}

/**
 * 手动触发一轮巡检。
 *
 * manual=true 时后端会把"当前仍然异常"的告警全部重推一遍，忽略重提醒间隔
 * 与次数上限（只广播不落库），用于"我现在就想看系统有哪些问题"。
 * 关闭全局错误弹框：并发保护（上一轮未完成）要展示成轻提示，不是"操作失败"。
 */
export function triggerPoolScan(manual = true) {
  return request.post<ScanReport>({
    // 必须拼进 url：http 封装会把 POST 的 params 折进 data，
    // 而后端手动巡检开关读的是查询串（同 /alert/rules/reset 的坑）。
    url: manual ? '/alert/scan?manual=1' : '/alert/scan',
    showErrorMessage: false
  })
}

/** 闭环概览：未处理 / 处理中 / 超期未处理 / 24h 内已恢复 */
export function fetchAlertSummary() {
  return request.get<AlertSummary>({
    url: '/alert/summary',
    loading: false
  })
}
