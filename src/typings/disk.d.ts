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
      raid_met_data: RaidMetData
      disk_health: DiskHealth
    }

    interface DiskHealth {
      health_status: string
      temperature: string
      running_time: string
      health_value: string
    }

    interface RaidMetData {
      StoragePool: string
      Status: string
      grade: string
      order_number: number
      RaidClass: string
    }
    type DiskDeviceList = Api.Common.PaginatedResponse<DiskDeviceDetail>
    type DiskDeviceSimpleList = Api.Common.PaginatedResponse<DeviceMessage>

    // 创建存储池的请求参数
    interface CreateStoragePoolDto {
      grade: RaidGrade
      disk_device_list: Device.DeviceMessage[] // 创建raid的磁盘列表
      spare_device_list: Device.DeviceMessage[] // 热备盘磁盘列表
      storage_pool_desc: string
      chunk_size: string
    }

    interface CreateZPoolDto {
      grade: RaidGrade
      disk_device_list: Device.DeviceMessage[]
      spare_device_list: Device.DeviceMessage[]
      storage_pool_desc: string
      chunk_size: string
    }

    interface RaidStatusInfo {
      status: string
      device_path: string
      device: string
      chunk_size: string
      grade: string
      disk_device_list: Disk.Device.DeviceMessage[]
    }

    interface CreateStoragePoolSuccessResponse {
      raidStatusInfo: RaidStatusInfo
      pool_size: string
      pool_name: string
      vg_name: string
      storage_pool_desc: string
    }

    interface CreateZPoolSuccessResponse {
      zpoolStatusInfo: RaidStatusInfo
      pool_size: string
      pool_name: string
      storage_pool_desc: string
    }

    interface RaidDetailInfo {
      status: string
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
      use_size: string
      free_size: string
      use_ratio: number
    }

    interface StoragePoolSimpleInfo {
      pool_name: string
      pool_type: string
      vg_name: string
      storage_size: string
      free_size: string
      grad: string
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
    }

    type StoragePoolList = Api.Common.PaginatedResponse<StoragePool>

    type StoragePoolSimpleList = Api.Common.PaginatedResponse<StoragePoolSimpleInfo>

    type StorageSpaceList = Api.Common.PaginatedResponse<StorageSpace>
  }
}
