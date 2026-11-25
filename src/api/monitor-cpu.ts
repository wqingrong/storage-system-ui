import request from '@utils/http'
import type { CpuHistory, CpuSample, CpuStatus, MonitorSetting } from '@/entity/monitor-cpu'

/**
 * CPU 曲线节点。
 *
 * 没有 step 参数：选时间段就是筛选这段时间里的原始节点，不做聚合。
 * from/to 为 Unix 毫秒，省略则默认最近 12 小时。
 */
export function fetchCpuHistory(params?: { from?: number; to?: number }) {
  return request.get<CpuHistory>({
    url: '/monitor/cpu/history',
    params,
    loading: false
  })
}

/** 最近一个采样点，没有数据时返回 null */
export function fetchCpuLatest() {
  return request.get<CpuSample | null>({
    url: '/monitor/cpu/latest',
    loading: false
  })
}

/** 采集现状：最后采样时间、断采判定、行数、库大小、当前周期 */
export function fetchCpuStatus() {
  return request.get<CpuStatus>({
    url: '/monitor/cpu/status',
    loading: false
  })
}

/** 监控设置回显 */
export function fetchMonitorSetting() {
  return request.get<MonitorSetting>({
    url: '/monitor/setting',
    loading: false
  })
}

/** 保存采集周期与保留天数（不改启停状态） */
export function saveMonitorSetting(data: { interval_sec: number; keep_days: number }) {
  return request.post<MonitorSetting>({
    url: '/monitor/setting',
    data
  })
}

/** 启停采集（独立接口，避免"只想改周期却把已暂停的采集重新启起来"） */
export function setMonitorHistoryEnabled(data: { enabled: boolean }) {
  return request.post<MonitorSetting>({
    url: '/monitor/setting/history',
    data
  })
}
