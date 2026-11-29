import request from '@utils/http'
import type { NetworkHistory, NetworkSample, NetworkStatus } from '@/entity/monitor-network'

/**
 * 网络曲线节点，按网口分组返回。
 *
 * 没有 step 参数：选时间段就是筛选这段时间里的原始节点，不做聚合。
 * from/to 为 Unix 毫秒，省略则默认最近 12 小时；iface 为空表示全部网口。
 */
export function fetchNetworkHistory(params?: { from?: number; to?: number; iface?: string }) {
  return request.get<NetworkHistory>({
    url: '/monitor/network/history',
    params,
    loading: false
  })
}

/** 每个网口最近一个采样点（网口选择器与首屏大数字的数据源） */
export function fetchNetworkLatest() {
  return request.get<NetworkSample[]>({
    url: '/monitor/network/latest',
    loading: false
  })
}

/** 采集现状：最后采样时间、断采判定、网口数、行数、库大小 */
export function fetchNetworkStatus() {
  return request.get<NetworkStatus>({
    url: '/monitor/network/status',
    loading: false
  })
}
