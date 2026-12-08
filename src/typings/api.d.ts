import { NFSShareFolderConfig } from '@/entity/share-folder'

/**
 * namespace: Api
 *
 * 所有接口相关类型定义
 * 在.vue文件使用会报错，需要在 eslint.config.mjs 中配置 globals: { Api: 'readonly' }
 */
declare namespace Api {
  //  接口参数实体类型的包装
  namespace Dto {
    interface MountStorageSpaceParams {
      file_system: string
      vg_name: string
      volume_name: string
    }

    interface UmountStorageSpaceParams {
      file_system: string
      vg_name: string
      volume_name: string
    }

    interface DestroyStorageSpaceParams {
      file_system: string
      vg_name: string
      volume_name: string
    }

    /** 修改软 RAID 存储空间的容量预警阈值；space_warn_pct 传 0 表示恢复默认 */
    interface UpdateSpaceWarnParams {
      vg_name: string
      volume_name: string
      space_warn_pct: number
    }

    //  获取用户组列表的请求参数
    interface GetGroupListDto {
      current: number
      size: number
      gid: number
      group_name: string
      sort: string // 排序的字段
      order_by: string // 升序asc 还是降序 desc
    }

    interface QueryUserListDto {
      user_name: string
      user_alias: string
      current: number
      size: number
      order_by: string
      sort: string
    }

    // 添加用户组的参数信息
    interface SysGroupParams {
      group_name: string
      group_alias: string
      group_desc: string
    }
    // 系统用户的表单信息
    interface SysUserFormParams {
      uid: number
      user_name: string
      user_alias: string
      user_desc: string
      password: string
      master_group: Sys.SysGroup
      slave_group_list: Sys.SysGroup[]
    }

    // 删除用户信息的参数
    interface DeleteUserDto {
      uid: number
      user_name: string
    }

    // 删除用户组参数信息
    interface DeleteSysGroupParams {
      gid: number
      group_name: string
    }

    // 创建共享目录的dto
    interface NewShareFolderParams {
      mount_path: string
      folder_name: string
      folder_path: string
    }

    interface ReloadSoftRaidParams {
      uuid: string
      device_path: string
      disk_device_list: Disk.Device.DiskDeviceDetail[]
    }
    interface ZPoolOperationParams {
      uuid: string
      device_path: string
      pool_name: string
    }

    interface StopZPool {
      uuid: string
      device_path: string
      pool_name: string
    }

    interface DestroyZPool {
      uuid: string
      device_path: string
      pool_name: string
    }

    interface StopSoftRaidParams {
      uuid: string
      device_path: string
    }
    interface DestroySoftRaidParams {
      uuid: string
      device_path: string
      disk_device_list: Disk.Device.DiskDeviceDetail[]
    }
  }
  namespace Sys {
    // 基本权限
    interface BasicPermission {
      ro: string
      rw: string
      fb: string
    }
    // 自定权限
    // interface CustomPermission {}

    interface Folder {
      mount_path: string
      folder_name: string
      folder_path: string
      modify_time: string
      owner_user: string
      owner_group: string
    }
    interface SambaRecycle {
      recycle_path: string
    }
    interface SambaPermission {
      write_user_list: string[]
      write_group_list: string[]
      read_user_list: string[]
      read_group_list: string[]
    }
    interface SambaShareFolderConfig {
      folder_path: string
      recycle: SambaRecycle
      share_name: string
      permission: SambaPermission
    }
    interface ShareFolder {
      storage_space: Disk.Device.StorageSpace
      folder: Folder
      samba_share_folder_config: SambaShareFolderConfig
      nfs_share_folder_config: NFSShareFolderConfig
      folderDesc: string
      share_protocol: string
      is_expanded: boolean
    }

    type ShareFolderList = Api.Common.PaginatedResponse<ShareFolder>

    interface SysUser {
      user_name: string
      user_alias: string
      uid: number
      master_group: Api.Sys.SysGroup
      user_desc: string
      shell: string
      password: string
      create_time: string
      slave_group_list: Api.Sys.SysGroup[]
      basic_permission: BasicPermission
    }

    interface SysGroup {
      group_name: string
      group_alias: string
      create_time: string
      group_desc: string
      gid: number
      total_people: number
      basic_permission: BasicPermission
    }
    // 操作日志的基本格式
    interface OperationLogger {
      id: number
      log_type: string
      operation_owner: string
      operation_message_zh: string
      operation_message_en: string
      operation_time: string
    }
    // 搜索日志的参数的数据结构
    interface SearchOperationLoggerParams {
      log_type: string
      operation_owner: string
      operation_message_zh: string
      operation_message_en: string
      operation_time: string
    }

    /** 用户搜索日志的参数*/
    type OperationLoggerSearchParams = Partial<SearchOperationLoggerParams> &
      Api.Common.CommonSearchParams

    type OperationLoggerList = Api.Common.PaginatedResponse<OperationLogger>

    interface NFSServerConfig {
      running: boolean
      enabled: boolean
      threads: number
      support_version: string
      lock_port: number
      mounted_port: number
      stat_port: number
    }
  }
  // 监控信息
  namespace Monitor {
    interface CPUItemStatusInfo {
      usage_rate: number
      idle_rate: number
      cpu_index: string
      current_time: string
    }
    // cpu监控信息
    interface CPUStatusInfo {
      avg_usage_rate: number
      avg_idle: number
      current_time: string
      cpu_item_status_info_list: CPUItemStatusInfo[]
    }
    interface SwapMemoryInfo {
      total_size: string
      used_size: string
      free_size: string
      available_size: string
      usage_rate: number
      current_time: string
    }
    interface MemoryInfo {
      total_size: string
      used_size: string
      free_size: string
      available_size: string
      usage_rate: number
      current_time: string
      swap_memory_info: SwapMemoryInfo
    }
  }
  // 仪表盘模块相关变量
  namespace Dashboard {
    interface GeneralView {
      system_run_time: string
      disk_number: number
      raid_number: number
      volume_number: number
    }
  }
  // 接口返回值定义的数据类型
  namespace result {
    type UserList = Api.Common.PaginatedResponse<Sys.SysUser>
    type GroupList = Api.Common.PaginatedResponse<Sys.SysGroup>
    type GroupEntity = Api.Sys.SysGroup
  }
  /** 通用类型 */
  namespace Common {
    /** 分页参数 */
    interface PaginationParams {
      /** 当前页码 */
      current: number
      /** 每页条数 */
      size: number
      /** 总条数 */
      total: number
    }

    /** 通用搜索参数 */
    type CommonSearchParams = Pick<PaginationParams, 'current' | 'size'>

    /** 分页响应基础结构 */
    interface PaginatedResponse<T = any> {
      records: T[]
      current: number
      size: number
      total: number
    }

    /** 启用状态 */
    type EnableStatus = '1' | '2'
  }

  /** 认证类型 */
  namespace Auth {
    /** 登录参数 */
    interface LoginParams {
      user_name: string
      password: string
    }

    /** 登录响应 */
    interface LoginResponse {
      token: string
      refreshToken: string
    }

    /** 用户信息 */
    interface UserInfo {
      buttons: string[]
      roles: string[]
      userId: number
      user_name: string
      user_alias: string
      email: string
      avatar?: string
    }
  }

  /** 系统管理类型 */
  namespace SystemManage {
    /** 用户列表 */
    type UserList = Api.Common.PaginatedResponse<UserListItem>

    /** 用户列表项 */
    interface UserListItem {
      id: number
      avatar: string
      status: string
      userName: string
      userGender: string
      nickName: string
      userPhone: string
      userEmail: string
      userRoles: string[]
      createBy: string
      createTime: string
      updateBy: string
      updateTime: string
    }

    /** 用户搜索参数 */
    type UserSearchParams = Partial<
      Pick<UserListItem, 'id' | 'userName' | 'userGender' | 'userPhone' | 'userEmail' | 'status'> &
        Api.Common.CommonSearchParams
    >

    /** 角色列表 */
    type RoleList = Api.Common.PaginatedResponse<RoleListItem>

    /** 角色列表项 */
    interface RoleListItem {
      roleId: number
      roleName: string
      roleCode: string
      description: string
      enabled: boolean
      createTime: string
    }

    /** 角色搜索参数 */
    type RoleSearchParams = Partial<
      Pick<RoleListItem, 'roleId' | 'roleName' | 'roleCode' | 'description' | 'enabled'> &
        Api.Common.CommonSearchParams
    >
  }
}
