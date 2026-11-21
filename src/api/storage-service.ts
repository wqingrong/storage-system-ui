import request from '@/utils/http'
import { Api } from '@/typings/api'

export function fetchReloadSoftRaid(data: Api.Dto.ReloadSoftRaidParams) {
  return request.post<any>({
    url: 'storage/reloadSoftRaid',
    data
  })
}

export function fetchStopSoftRaid(data: Api.Dto.StopSoftRaidParams) {
  return request.post<any>({
    url: 'storage/stopSoftRaid',
    data
  })
}

export function fetchDestroySoftRaid(data: Api.Dto.DestroySoftRaidParams) {
  return request.post<any>({
    url: 'storage/destroySoftRaid',
    data
  })
}

export function fetchImportZPool(data: Api.Dto.ZPoolOperationParams) {
  return request.post<any>({
    url: 'storage/importZPool',
    data
  })
}

export function fetchStopZPool(data: Api.Dto.StopZPool) {
  return request.post<any>({
    url: 'storage/stopZPool',
    data
  })
}

export function fetchDestroyZPool(data: Api.Dto.DestroyZPool) {
  return request.post<any>({
    url: 'storage/destroyZPool',
    data
  })
}
// 踢盘
export function fetchPoolKickDisk(data: any) {
  return request.post<any>({
    url: 'storage/poolKickDisk',
    data
  })
}
// 引入磁盘
export function fetchPoolImportDisk(data: any) {
  return request.post<any>({
    url: 'storage/poolImportDisk',
    data
  })
}

export function fetchPoolReplaceDisk(data: any) {
  return request.post<any>({
    url: 'storage/poolReplaceDisk',
    data
  })
}
