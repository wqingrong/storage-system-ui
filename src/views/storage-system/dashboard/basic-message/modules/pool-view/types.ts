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

/** 主状态之外的独立维度标记（如容量水位），与主状态并存展示 */
export interface StatusTag {
  level: StatusLevel
  text: string
}

/**
 * 池状态：级别 + 文案，文案直接给用户看。
 * tag 用于"降级 + 容量告警"这类并存场景：主状态只表达最严重的那一个，
 * 容量这类独立维度放进 tag，避免一个池只能显示一个结论。
 */
export interface StatusInfo {
  level: StatusLevel
  text: string
  tag?: StatusTag
}

/** 容量概览，字符串都已格式化，ratio 为 0~100 */
export interface CapacityVM {
  total: string
  /** 已用。LVM 用各存储空间 df 的实际使用量，不是已分配量 */
  used: string
  /** ZFS：可用容量；LVM：卷组里还没分配出去的容量 */
  free: string
  /** 已用率 0~100：容量条、百分比、告警判定都用它 */
  ratio: number
  /**
   * 仅 LVM：已分配给存储空间的容量。
   * 与 used 分开是因为两者语义不同——"切出去多少"不代表"用了多少"。
   */
  allocated?: string
  /** 仅 LVM：已分配占比 0~100，容量条第二段（已分配未使用）的长度 */
  allocRatio?: number
  /** 仅 LVM：未挂载的存储空间个数，已用统计不含它们 */
  unmounted?: number
  /** 仅 LVM：可分配空间所剩无几（已分配 ≥ 90%），提示扩容而不是染红 */
  allocTight?: boolean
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
  /**
   * 是否为异常池：只统计池本身的故障/降级（硬件、数据、阵列层面）。
   * 容量超过水位阈值属于"警告"，不算异常——两者在运维上是不同量级的事，
   * 混在一个计数里会让"异常 N 个"长期亮着，反而失去提示意义。
   */
  abnormal: boolean
  capacity: CapacityVM
  meta: MetaVM[]
  progress?: ProgressVM
  alerts: AlertVM[]
  volumes: VolumeVM[]
  /** 卷的叫法：ZFS 数据集 / LVM 存储空间 */
  volumeLabel: string
}
