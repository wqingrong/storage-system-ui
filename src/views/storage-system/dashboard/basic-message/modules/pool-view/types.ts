/**
 * 存储池卡片视图模型
 *
 * ZFS 与 LVM 的原始字段差异很大（字节数 vs 已格式化字符串、健康等级 vs 阵列状态、
 * vdev 树 vs 软 RAID 明细），但"人要看的信息"是一致的：
 * 名字、是否正常、容量与占用、几个关键属性、有没有告警、下面挂了哪些卷。
 * 因此先在 adapter 里把两者归一成 PoolVM，卡片只认这一种结构。
 */

/** 阵列类型 */
export type PoolKind = 'ZFS' | 'LVM'

/** 状态语义级别，决定配色与排序权重 */
export type StatusLevel = 'ok' | 'warn' | 'error' | 'idle'

/** 池状态：级别 + 文案，文案直接给用户看 */
export interface StatusInfo {
  level: StatusLevel
  text: string
}

/** 容量概览，字符串都已格式化，ratio 为 0~100 */
export interface CapacityVM {
  total: string
  used: string
  free: string
  ratio: number
}

/** 关键属性，label 在上 value 在下 */
export interface MetaVM {
  label: string
  value: string
  /** 值需要强调时的语义色，如容错 0 盘 */
  tone?: StatusLevel
}

/** 告警条 */
export interface AlertVM {
  level: StatusLevel
  text: string
}

/** 长耗时动作进度（ZFS 重建 / 扫描），只有进行中才出现 */
export interface ProgressVM {
  label: string
  percent: number
}

/** 卷（ZFS 数据集 / LVM 存储空间） */
export interface VolumeVM {
  name: string
  /** 使用率 0~100 */
  ratio: number
  /** 容量，「已用 / 共」，两类阵列都是已格式化字符串 */
  capacity: string
  /** 副信息，如「可用 1.2 TB · ext4」 */
  detail: string
  /** 未挂载时显示警示角标 */
  mountAlert?: string
}

/** 一张存储池卡片所需的全部数据 */
export interface PoolVM {
  /** 唯一 key，ZFS 用池名、LVM 用 UUID */
  key: string
  kind: PoolKind
  name: string
  /** 名称下方的弱化信息：卷组名 / 设备名 / UUID 短码 */
  subtitle: string
  status: StatusInfo
  capacity: CapacityVM
  meta: MetaVM[]
  progress?: ProgressVM
  alerts: AlertVM[]
  volumes: VolumeVM[]
  /** 卷的叫法：ZFS 数据集 / LVM 存储空间 */
  volumeLabel: string
}
