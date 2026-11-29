import request from '@utils/http'
import type { MemoryHistory, MemorySample, MemoryStatus } from '@/entity/monitor-memory'

/**
 * 内存曲线节点（单序列，时间升序）。
 *
 * 没有 step 参数：选时间段就是筛选这段时间里的原始节点，不做聚合。
 * from/to 为 Unix 毫秒，省略则默认最近 12 小时。
 */
export function fetchMemoryHistory(params?: { from?: number; to?: number }) {
  return request.get<MemoryHistory>({
    url: '/monitor/memory/history',
    params,
    loading: false
  })
}

/** 最近一个采样点（首屏大数字），没有数据时返回 null */
export function fetchMemoryLatest() {
  return request.get<MemorySample | null>({
    url: '/monitor/memory/latest',
    loading: false
  })
}

/** 采集现状：最后采样时间、断采判定、行数、库大小 */
export function fetchMemoryStatus() {
  return request.get<MemoryStatus>({
    url: '/monitor/memory/status',
    loading: false
  })
}
