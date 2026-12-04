import request from '@utils/http'
import { Api } from '@/typings/api'
import type { PortView } from '@/entity/monitor-port'
export function fetchGetCPUStatusInfo() {
  return request.get<Api.Monitor.CPUStatusInfo>({
    url: '/monitor/getCpuStatusInfo'
  })
}

export function fetchGetMemoryInfo() {
  return request.get<Api.Monitor.MemoryInfo>({
    url: '/monitor/getMemoryInfo'
  })
}

export function fetchGetSystemProgress(params: any) {
  return request.get<any>({
    url: '/monitor/getSystemProgress',
    params,
    loading: false
  })
}

/** 端口占用。页面 5 秒轮询一次，关掉全局 loading 遮罩，只由表格自身的 loading 呈现 */
export function fetchGetSystemPorts() {
  return request.get<PortView>({
    url: '/monitor/getSystemPorts',
    loading: false
  })
}
