import request from '@utils/http'
import type { MonitorSettings, PerformanceDomain } from '@/entity/monitor-performance'

/** 保存单个域的采集参数 */
export interface SaveDomainItem {
  domain: PerformanceDomain
  interval_sec: number
  keep_days: number
}

/**
 * 三个域的计划侧设置。
 *
 * 某个域的计划缺失时该域 plan_exists=false，不影响另外两个域返回。
 */
export function fetchMonitorSettings() {
  return request.get<MonitorSettings>({
    url: '/monitor/setting',
    loading: false
  })
}

/**
 * 保存采集周期与保留天数（不改启停状态）。
 *
 * 支持一次提交多个域：前端底部只有一个「保存设置」按钮，
 * 但三个域的参数在计划里是各自独立存储的。
 */
export function saveMonitorSettings(items: SaveDomainItem[]) {
  return request.post<MonitorSettings>({
    url: '/monitor/setting',
    data: { items }
  })
}

/**
 * 启停单个采集域（独立接口）。
 *
 * 与保存参数拆开：否则用户只想改周期，会把已暂停的采集重新启起来。
 */
export function setMonitorDomainEnabled(data: { domain: PerformanceDomain; enabled: boolean }) {
  return request.post<MonitorSettings>({
    url: '/monitor/setting/history',
    data
  })
}
