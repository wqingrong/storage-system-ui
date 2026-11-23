import request from '@utils/http'
import { Api } from '@/typings/api'
import { VersionView, PoolView, HealthSummary, RealtimeMetrics } from '@/entity/dashboard'

export function fetchGetGeneralView() {
  return request.get<Api.Dashboard.GeneralView>({
    url: '/dashboard/getGeneralView',
    loading: true
  })
}

/**
 * 首页健康摘要：池健康分级 + 容量水位
 * 后端与 poolView 共用一次采集（5s 缓存），因此这里关掉全屏 loading
 */
export function fetchGetHealthSummary() {
  return request.get<HealthSummary>({
    url: '/dashboard/getHealthSummary',
    loading: false
  })
}

/**
 * 首页实时负载采样（CPU / 内存 / 网络）
 * 每次调用后端要跑一个采样窗口（约 1 秒），轮询间隔不要低于 5 秒
 */
export function fetchGetRealtimeMetrics() {
  return request.get<RealtimeMetrics>({
    url: '/dashboard/getRealtimeMetrics',
    loading: false
  })
}

export function fetchGetVersionView() {
  return request.get<VersionView>({
    url: '/dashboard/version',
    loading: true
  })
}

/**
 * 获取存储池阵容信息（ZFS + LVM 两种阵列类型）
 * 仪表盘基本信息页用，数据量大且卡片自带骨架屏，因此关闭全屏 loading
 * @param refresh 是否跳过后端 5s 缓存，用户主动点刷新时传 true
 */
export function fetchGetPoolView(refresh = false) {
  return request.get<PoolView>({
    url: '/dashboard/poolView',
    params: refresh ? { refresh: 1 } : undefined,
    loading: false
  })
}

/**
 * 系统升级（在线）
 * @param params
 */
export function fetchVersionUpgrade(params: any) {
  return request.post<any>({
    url: '/dashboard/upgrade',
    params,
    loading: true
  })
}

/**
 * 系统升级（离线）
 * @param formData FormData，包含 upgradeFile 文件
 */
export function fetchVersionUpgradeOffline(formData: FormData) {
  return request.post<any>({
    url: '/dashboard/upgrade',
    data: formData,
    loading: true
  })
}
