// 仪表盘的实体类变量数据结构
import type { ZFSPool } from '@/entity/zfs'

export type BuildType = 'release' | 'beta' | 'dev'

export interface VersionView {
  /** 语义化版本 主.次.补丁，升级比对核心 */
  version: string
  /** 产品名称 */
  product_name: string
  /** 硬件型号，升级时用来做固件兼容性校验 */
  product_model: string
  /** 序列号,唯一表示 */
  serial: string
  /** 版本别名，给人看 */
  version_alias: string
  /** 构建类型 */
  build_type: BuildType
  /** 编译时间 */
  build_time: string
}

// ============ 存储池视图 GET /dashboard/poolView ============

/** 软 RAID 明细(后端 entity.RaidDetailInfo)，仪表盘只取用得到的字段 */
export interface LvmRaidDetailInfo {
  uuid: string
  /** raid 类型: soft / hard */
  type: string
  /** 阵列运行状态，与 pool_status 同源 */
  status: string
  /**
   * 同步 / 重建 / 校验进度 0~100（后端 status_progress）。
   * 0 表示当前没有进行中的操作；只有大于 0 才需要在界面上展示进度。
   */
  status_progress?: number
  /** 阵列设备路径，如 /dev/md1 */
  device_path: string
  /** 阵列设备名，如 md1 */
  device: string
  /** 条带大小 */
  chunk_size: string
  /** RAID 级别，如 RAID5 */
  grade: string
  /** 成员磁盘明细，仪表盘只用到数量 */
  disk_device_list: unknown[]
}

/** LVM 存储空间(卷) */
export interface LvmStorageSpace {
  /** 存储空间名称，如 存储空间1 */
  space_name: string
  /** 逻辑卷名，如 volume1 */
  volume_name: string
  mount_path: string
  vg_name: string
  /** 文件系统，如 ext4 */
  file_system: string
  /** 总容量，后端已格式化，如 1.82T */
  space_size: string
  /** 已使用容量 */
  use_size: string
  /** 剩余容量 */
  free_size: string
  /** 使用率 0~100 */
  use_ratio: number
  /** MOUNTED / UNMOUNTED */
  mount_status: string
}

/** LVM / 软 RAID 存储池(后端 entity.StoragePool 的运行时视图) */
export interface LvmStoragePool {
  uuid: string
  /** SOFT_LVM(软RAID+LVM) / ZFS */
  pool_type: string
  pool_name: string
  /**
   * 池状态。软 RAID 场景取自阵列状态：
   * ACTIVE / ONLINE / STOP / DEGRADED / FAULTED / OFFLINE / UNAVAIL ...
   */
  pool_status: string
  /** 卷组名，LVM 独有 */
  vg_name: string
  raid_detail_info: LvmRaidDetailInfo
  storage_space_list: LvmStorageSpace[]
  /** 总容量，后端已格式化 */
  storage_size: string
  /** 已分配给存储空间的容量（pvs 的 VSize-VFree，即"切出去多少"） */
  use_size: string
  /** 卷组未分配容量 */
  free_size: string
  /** 已分配比例 0~100 */
  use_ratio: number
  /**
   * 已挂载存储空间的实际已用容量之和（后端汇总 df，「真正写进去多少」）。
   * 池容量水位按它判，不能用 use_size——切出去多但写得少不该算写满。
   */
  used_fs_size?: string
  /** 已使用率 0~100 */
  used_fs_ratio?: number
  /** 参与已使用统计的已挂载存储空间个数 */
  mounted_space_count?: number
}

/** 存储池面板：ZFS 与 LVM 两种阵列类型并存 */
export interface PoolView {
  /** 池名 → ZFS 存储池完整模型(含 vdev 树、健康报告、scrub 等) */
  z_pools: Record<string, ZFSPool>
  /** LVM / 软 RAID 存储池列表 */
  vg_pools: LvmStoragePool[]
}

// ============ 首页健康摘要 GET /dashboard/getHealthSummary ============

/** 健康等级：healthy 正常 / warning 有告警 / error 有异常 */
export type HealthLevel = 'healthy' | 'warning' | 'error'

/** 全系统容量汇总，原始字节，格式化交给前端 */
export interface CapacitySummary {
  total_bytes: number
  used_bytes: number
  free_bytes: number
  /** 使用率 0~100，保留一位小数 */
  used_percent: number
}

/** 首页健康摘要：池的健康分级 + 容量水位 */
export interface HealthSummary {
  level: HealthLevel
  healthy_pools: number
  warning_pools: number
  error_pools: number
  /** 已停止/未启用的池，已包含在 warning_pools 内 */
  stopped_pools: number
  capacity: CapacitySummary
  /** 开机时长，后端原始文案「系统已运行：0天 2小时 13分钟 45秒」 */
  system_run_time: string
  /** 采集时间，后端格式化好的字符串 */
  checked_at: string
}

// ============ 首页实时负载 GET /dashboard/getRealtimeMetrics ============

/**
 * 实时负载采样：一次一个瞬时点，历史曲线由前端累积。
 * 后端不存时序数据，刷新页面曲线会重新开始累积。
 */
export interface RealtimeMetrics {
  /** CPU 使用率 0~100，保留一位小数 */
  cpu_percent: number
  /** 内存占用率 0~100，按 MemTotal-MemAvailable 计算 */
  memory_percent: number
  /** 已用内存，原始字节 */
  memory_used: number
  /** 物理内存总量，原始字节 */
  memory_total: number
  /** 下行速率 KB/s */
  net_rx_kbps: number
  /** 上行速率 KB/s */
  net_tx_kbps: number
  /** 采样的网口（默认路由出口），可能为空 */
  net_interface: string
  /** 采样时间 */
  checked_at: string
}
