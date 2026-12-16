import { RaidGrade } from '@/enums/formEnum'

declare namespace Disk {
  namespace Device {
    interface DeviceMessage {
      model: string
      vendor: string
      serial_number: string
      interface_type: string
      total_size: string
      device: string
      device_path: string
      format: boolean
      wwn: string
    }

    interface DiskDeviceDetail {
      model: string // 磁盘型号
      vendor: string // 磁盘厂商
      serial_number: string // 磁盘序列号
      interface_type: string // 磁盘接口类型
      total_size: string // 磁盘总大小
      device: string // 盘符
      device_path: string // 盘符路径
      use: string // 磁盘的用途
      wwn: string
      raid_met_data: RaidMetData
      disk_health: DiskHealth
    }

    interface DiskHealth {
      health_status: string
      temperature: string
      running_time: string
      health_value: string
      /** 最近一次健康检测时间 */
      last_check_time: string
    }

    interface RaidMetData {
      storage_pool: string
      status: string
      grade: string
      order_number: string
      raid_class: string
    }

    /** 硬盘健康检测运行状态（POST /disk/healthCheck、GET /disk/healthCheck/status） */
    interface DiskHealthCheckStatus {
      running: boolean
      started_at: string
      finished_at: string
      last_success_at: string
      last_error: string
      disk_count: number
    }
    type DiskDeviceList = Api.Common.PaginatedResponse<DiskDeviceDetail>
    type DiskDeviceSimpleList = Api.Common.PaginatedResponse<DeviceMessage>

    // 创建存储池的请求参数(对应后端 entity.PoolCreateParams,软raid与ZFS共用)
    interface PoolCreateParams {
      grade: RaidGrade
      disk_device_list: Device.DeviceMessage[] // 创建raid的磁盘列表
      spare_device_list: Device.DeviceMessage[] // 热备盘磁盘列表
      storage_pool_desc: string
      chunk_size: string
      // ZFS 池的容量告警阈值(70~99)，0 表示跟随系统默认(95%)；LVM 池忽略
      space_warn_pct: number
    }

    // raid阵列信息(对应后端 entity.RaidInfo)
    interface RaidInfo {
      status: string
      device_path: string
      device: string
      chunk_size: string
      grade: string
      uuid: string
      disk_device_list: Disk.Device.DeviceMessage[]
      spare_device_list: Disk.Device.DeviceMessage[]
    }

    // 存储池配置信息(对应后端 entity.PoolConfigInfo,软raid+LVM与ZFS创建共用;
    // 原 CreateStoragePoolSuccessResponse / CreateZPoolSuccessResponse 合并,ZFS侧字段 zpoolStatusInfo 已废弃)
    interface PoolConfigInfo {
      raid_info: RaidInfo
      pool_size: string
      pool_name: string
      vg_name: string
      storage_pool_desc: string
      /** ZFS 池专有参数，LVM 池没有这一段 */
      zfs_config?: {
        /** 容量告警阈值(70~99)，0 表示跟随系统默认 */
        space_warn_pct: number
        updated_at?: string
      }
    }

    interface RaidDetailInfo {
      type: string
      status: string
      /** 同步 / 重建 / 校验进度 0~100，0 表示无进行中的操作 */
      status_progress?: number
      device_path: string
      device: string
      chunk_size: string
      grade: string
      uuid: string
      disk_device_list: Device.DiskDeviceDetail[]
    }

    interface StorageSpace {
      space_name: string
      volume_name: string
      mount_path: string
      vg_name: string
      file_system: string
      space_size: string
      use_size: string
      free_size: string
      use_ratio: number
      mount_status: string
      /** 软 RAID 存储空间的容量预警阈值(70~99)；0 或缺失表示未单独配置，按默认 85% 处理 */
      space_warn_pct?: number
    }

    interface StoragePool {
      uuid: string
      pool_type: string
      pool_name: string
      pool_status: string
      vg_name: string
      raid_detail_info: Device.RaidDetailInfo
      storage_space_list: Device.StorageSpace[]
      storage_size: string
      /** 已分配给存储空间的容量（"切出去多少"） */
      use_size: string
      /** 卷组未分配容量 */
      free_size: string
      /** 已分配比例 0~100 */
      use_ratio: number
      /** 已挂载存储空间的实际已用容量之和；池容量水位按它判 */
      used_fs_size?: string
      /** 已使用率 0~100 */
      used_fs_ratio?: number
      /** 参与已使用统计的已挂载存储空间个数 */
      mounted_space_count?: number
    }

    interface StoragePoolSimpleInfo {
      pool_name: string
      pool_type: string
      vg_name: string
      storage_size: string
      free_size: string
      grade: string
      unit: string
    }

    interface StorageSpaceFormData {
      storage_pool_name: string
      pool_type: string
      vg_name: string
      desc_txt: string
      space_size: string
      file_system: string
      unit: string
      /** 按比例分配：1~100，unit 为 % 时生效，与 space_size 二选一（目前仅 LVM / ZFS 支持） */
      max_space_size?: string
      /** 软 RAID 存储空间的容量预警阈值(70~99)，仅 LVM 池生效 */
      space_warn_pct?: number
    }

    interface NewStorageSpaceResult {
      storage_pool_name: string
      storage_space_name: string
      unit: string
      vg_name: string
      desc_txt: string
      space_size: string
      file_system: string
      success: boolean
      mount_path: string
    }

    type StoragePoolList = Api.Common.PaginatedResponse<StoragePool>

    type StoragePoolSimpleList = Api.Common.PaginatedResponse<StoragePoolSimpleInfo>

    type StorageSpaceList = Api.Common.PaginatedResponse<StorageSpace>
  }
}
