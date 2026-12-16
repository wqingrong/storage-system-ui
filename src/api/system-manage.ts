import request from '@/utils/http'
import { AppRouteRecord } from '@/types/router'
import { Disk } from '@/typings/disk'
import { Api } from '@/typings/api'

// 获取用户列表
export function fetchGetUserList(params: Api.SystemManage.UserSearchParams) {
  return request.get<Api.SystemManage.UserList>({
    url: '/api/user/list',
    params
  })
}

// 获取角色列表
export function fetchGetRoleList(params: Api.SystemManage.RoleSearchParams) {
  return request.get<Api.SystemManage.RoleList>({
    url: '/api/role/list',
    params
  })
}

// 获取菜单列表
export function fetchGetMenuList() {
  return request.get<AppRouteRecord[]>({
    url: '/api/system/menus'
  })
}

// 获取操作日志信息
export function fetchGetOperationList(params: Api.Sys.OperationLoggerSearchParams) {
  return request.get<Api.Sys.OperationLoggerList>({
    url: '/system/getOperationLoggerList',
    params
  })
}
//  获取空闲磁盘
export function fetchGetFreeDiscDeviceList() {
  return request.get<Disk.Device.DiskDeviceSimpleList>({
    url: '/disk/getFreeDiskList'
  })
}

// 获取硬盘的详细信息列表
export function fetchGetDiscDeviceDetailList() {
  return request.get<Disk.Device.DiskDeviceList>({
    url: '/disk/getDiskDetailList'
  })
}

// 异步触发硬盘健康检测（后端加锁，检测中重复调用不会启动第二个任务）
export function fetchTriggerDiskHealthCheck() {
  return request.post<Disk.Device.DiskHealthCheckStatus>({
    url: '/disk/healthCheck',
    loading: false,
    showErrorMessage: false
  })
}

// 查询硬盘健康检测运行状态，供硬盘管理页面在检测中轮询
export function fetchGetDiskHealthCheckStatus() {
  return request.get<Disk.Device.DiskHealthCheckStatus>({
    url: '/disk/healthCheck/status',
    loading: false,
    showErrorMessage: false
  })
}

export function fetchCreateStoragePool(data: Disk.Device.PoolCreateParams) {
  return request.post<Disk.Device.PoolConfigInfo>({
    url: 'storage/createStoragePool',
    data
  })
}

// showLoading=false 用于轮询静默刷新，避免每次刷新都弹全屏 loading
export function fetchGetStoragePoolList(showLoading = true) {
  return request.get<Disk.Device.StoragePoolList>({
    url: 'storage/getStoragePoolList',
    loading: showLoading
  })
}

export function fetchGetStoragePoolSimpleList() {
  return request.get<Disk.Device.StoragePoolSimpleList>({
    url: 'storage/getStoragePoolSimpleList'
  })
}

export function fetchNewtStorageSpace(data: Disk.Device.StorageSpaceFormData) {
  return request.post<Disk.Device.NewStorageSpaceResult>({
    url: 'storage/newStorageSpace',
    data
  })
}

export function fetchMountStorageSpace(data: Api.Dto.MountStorageSpaceParams) {
  return request.post<Disk.Device.StorageSpace>({
    url: 'storage/mountStorageSpace',
    data
  })
}

export function fetchUmountStorageSpace(data: Api.Dto.UmountStorageSpaceParams) {
  return request.post<any>({
    url: 'storage/umountStorageSpace',
    data
  })
}

export function fetchDestroyStorageSpace(data: Api.Dto.DestroyStorageSpaceParams) {
  return request.post<any>({
    url: 'storage/destroyStorageSpace',
    data
  })
}

/** 修改软 RAID 存储空间的容量预警阈值 */
export function fetchUpdateSpaceWarn(data: Api.Dto.UpdateSpaceWarnParams) {
  return request.post<any>({
    url: 'storage/updateSpaceWarn',
    data
  })
}

// 获取用户组列表
export function fetchGetGroupList(params: Api.Dto.GetGroupListDto) {
  return request.get<Api.result.GroupList>({
    url: 'user/getGroupList',
    params
  })
}

// 添加用户组
export function fetchAddGroup(data: Api.Dto.SysGroupParams) {
  return request.post<Api.result.GroupEntity>({
    url: 'user/addGroup',
    data
  })
}

// 添加用户接口
export function fetchAddUser(data: Api.Dto.SysUserFormParams) {
  return request.post<Api.Sys.SysUser>({
    url: 'user/addUser',
    data
  })
}

// 查询用户列表接口
export function fetchQueryUserList(params: Api.Dto.QueryUserListDto) {
  return request.get<Api.result.UserList>({
    url: 'user/queryUserList',
    params
  })
}

export function fetchQueryUserListBuGroupName(params: Api.Dto.QueryUserListDto) {
  return request.get<Api.result.UserList>({
    url: 'user/queryUserListBuGroupName',
    params
  })
}

// 编辑用户信息
export function fetchEditUser(data: Api.Dto.SysUserFormParams) {
  return request.post<Api.Sys.SysUser>({
    url: 'user/editUser',
    data
  })
}

// 删除用户
export function fetchDeleteUsers(data: Api.Dto.DeleteUserDto[]) {
  return request.post<Api.Dto.DeleteUserDto>({
    url: 'user/delUsers',
    data
  })
}

//  编辑用户组
export function fetchEditGroup(data: Api.Dto.SysGroupParams) {
  return request.post<Api.Dto.SysGroupParams>({
    url: 'user/editGroup',
    data
  })
}

// 删除用户组
export function fetchDelGroups(data: Api.Dto.DeleteSysGroupParams[]) {
  return request.post<any>({
    url: 'user/delGroups',
    data
  })
}

//  获取存储空间列表
export function fetchGetStorageSpaceList() {
  return request.get<Disk.Device.StorageSpaceList>({
    url: 'storage/getStorageSpaceList'
  })
}

export function fetchCreateZPool(data: Disk.Device.PoolCreateParams) {
  return request.post<Disk.Device.PoolConfigInfo>({
    url: 'zfs/createZPool',
    data
  })
}

// 修改 ZFS 池的容量告警阈值，space_warn_pct 传 0 表示跟随系统默认
export function fetchUpdateZPoolAlert(data: { pool_name: string; space_warn_pct: number }) {
  return request.post<{ space_warn_pct: number; updated_at?: string }>({
    url: 'zfs/updatePoolAlert',
    data
  })
}

export function fetchCreateZfsDataSet(data: any) {
  return request.post<Disk.Device.PoolConfigInfo>({
    url: 'zfs/createZfsDataSet',
    data
  })
}
