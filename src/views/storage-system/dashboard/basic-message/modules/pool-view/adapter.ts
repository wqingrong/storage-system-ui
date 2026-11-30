import type { LvmStoragePool, PoolView } from '@/entity/dashboard'
import type { VdevNode, ZFSPool } from '@/entity/zfs'
import type {
  AlertVM,
  CapacityVM,
  MetaVM,
  PoolKind,
  PoolVM,
  ProgressVM,
  StatusInfo,
  StatusLevel,
  StatusTag,
  VolumeVM
} from './types'

/* ============================== 基础工具 ============================== */

/** 状态色，沿用系统既有的告警配色 */
export const STATUS_COLOR: Record<StatusLevel, string> = {
  ok: '#4caf50',
  warn: '#e6a23c',
  error: '#f56c6c',
  idle: '#909399'
}

export function statusColor(level: StatusLevel): string {
  return STATUS_COLOR[level] ?? STATUS_COLOR.idle
}

/** 容量条配色：70% 以下正常，70~90 关注，90 以上告警 */
export function ratioColor(ratio: number): string {
  if (ratio >= 90) return STATUS_COLOR.error
  if (ratio >= 70) return STATUS_COLOR.warn
  return STATUS_COLOR.ok
}

/**
 * 容量水位阈值，与后端 poolSpaceWarnPct 对齐。
 * 它只决定"空间算不算告警"，不参与池健康等级判定——池的故障由后端 Health.Level 给。
 */
export const SPACE_WARN_PCT = 95

/**
 * 容量水位标记。
 * 池健康与容量是两条独立的判断线：一个池可能既降级又写满，
 * 主状态只显示更严重的那一个（降级/故障），容量用并列的小标记补出来，两者不互相覆盖。
 */
function spaceTag(over: boolean, ratio: number): StatusTag | undefined {
  if (!over) return undefined
  return { level: 'warn', text: `空间 ${ratio}%` }
}

/** 空间是否超阈值：后端标记优先，缺标记时按使用率兜底 */
function isSpaceOver(flag: boolean | undefined, ratio: number, limit = SPACE_WARN_PCT): boolean {
  return Boolean(flag) || ratio >= limit
}

/** 本池生效的容量告警阈值：后端随池返回，老数据缺失时回落默认值 */
function poolWarnPct(pool: ZFSPool): number {
  return pool.space_warn_pct || SPACE_WARN_PCT
}

/** 判定为异常的 zpool 原始状态：池不可用或已降级 */
const ZFS_ABNORMAL_STATES = new Set(['DEGRADED', 'FAULTED', 'UNAVAIL', 'SUSPENDED', 'REMOVED'])

/**
 * 是否为异常池（容量水位不算）。
 * 优先用后端健康等级：前端算的 WARNING 只代表容量提示，这里必须排除掉，
 * 否则"空间 96%"会把池算进"异常 N 个"里。
 */
function zfsAbnormal(pool: ZFSPool): boolean {
  const level = pool.health?.level
  if (level) return level === 'DEGRADED' || level === 'FAULTED'
  return ZFS_ABNORMAL_STATES.has(pool.health_state)
}

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const

/** 字节数格式化，ZFS 侧全是 uint64 原始字节，必须前端算 */
export function formatBytes(bytes?: number | null): string {
  if (bytes === 0) return '0 B'
  if (!bytes || !Number.isFinite(bytes) || bytes < 0) return '—'
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024
    unit += 1
  }
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2
  return `${value.toFixed(digits)} ${BYTE_UNITS[unit]}`
}

const SIZE_PATTERN = /^\s*([\d.]+)\s*([KMGTP]?)\s*I?B?\s*$/i

/** 解析后端已格式化的容量字符串（如 1.82T、500.00G），仅用于汇总合计 */
export function parseSizeToBytes(text?: string | null): number | null {
  if (!text) return null
  const matched = SIZE_PATTERN.exec(text)
  if (!matched) return null
  const value = Number.parseFloat(matched[1])
  if (!Number.isFinite(value)) return null
  const suffix = matched[2] ? matched[2].toUpperCase() : ''
  const exponent = suffix ? 'KMGTP'.indexOf(suffix) + 1 : 0
  return value * Math.pow(1024, exponent)
}

/** 使用率统一收敛到 0~100，保留一位小数 */
function clampRatio(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.round(Math.min(100, Math.max(0, value)) * 10) / 10
}

function shortUuid(uuid?: string): string {
  if (!uuid) return ''
  return uuid.length > 8 ? `${uuid.slice(0, 8)}…` : uuid
}

/* ============================== ZFS ============================== */

/** 健康等级(后端算好的一眼结论) */
const ZFS_LEVEL: Record<string, StatusInfo> = {
  HEALTHY: { level: 'ok', text: '健康' },
  WARNING: { level: 'warn', text: '警告' },
  DEGRADED: { level: 'warn', text: '已降级' },
  FAULTED: { level: 'error', text: '故障' },
  UNKNOWN: { level: 'idle', text: '未知' }
}

/** 健康等级缺失时回落到 zpool 原始状态 */
const ZFS_STATE: Record<string, StatusInfo> = {
  ONLINE: { level: 'ok', text: '在线' },
  DEGRADED: { level: 'warn', text: '已降级' },
  FAULTED: { level: 'error', text: '故障' },
  SUSPENDED: { level: 'error', text: 'IO 挂起' },
  UNAVAIL: { level: 'error', text: '不可用' },
  REMOVED: { level: 'error', text: '已移除' },
  UNKNOWN: { level: 'idle', text: '未知' }
}

const VDEV_LABEL: Record<string, string> = {
  root: 'ROOT',
  mirror: 'MIRROR',
  raidz: 'RAIDZ',
  raidz1: 'RAIDZ1',
  raidz2: 'RAIDZ2',
  raidz3: 'RAIDZ3',
  draid: 'DRAID',
  disk: '单盘',
  log: 'LOG',
  cache: 'CACHE',
  spare: 'SPARE',
  special: 'SPECIAL',
  unknown: 'VDEV'
}

/** 每种 vdev 能容忍几张盘同时故障，单盘为 0 表示无冗余 */
const VDEV_REDUNDANCY: Record<string, number> = {
  mirror: 1,
  raidz: 1,
  raidz1: 1,
  raidz2: 2,
  raidz3: 3,
  draid: 1
}

function vdevLabel(type: string): string {
  return VDEV_LABEL[type] ?? type.toUpperCase()
}

function countLeaves(node?: VdevNode | null): number {
  if (!node) return 0
  const children = node.children ?? []
  if (!children.length) return 1
  return children.reduce((sum, child) => sum + countLeaves(child), 0)
}

/** 把 vdev 树压成一句人话：2 × RAIDZ2 · 12 盘 */
function describeLayout(root?: VdevNode | null): {
  layout: string
  disks: number
  redundancy: number
} {
  if (!root) return { layout: '', disks: 0, redundancy: 0 }
  const disks = countLeaves(root)
  const groups = (root.children ?? []).filter((child) => child.vdev_type !== 'spare')
  if (!groups.length) return { layout: '', disks, redundancy: 0 }

  const counts = new Map<string, number>()
  let redundancy = 0
  for (const group of groups) {
    const type = group.vdev_type ?? 'unknown'
    counts.set(type, (counts.get(type) ?? 0) + 1)
    redundancy = Math.max(redundancy, VDEV_REDUNDANCY[type] ?? 0)
  }
  const layout = [...counts.entries()]
    .map(([type, n]) => (n > 1 ? `${n} × ${vdevLabel(type)}` : vdevLabel(type)))
    .join(' + ')
  return { layout, disks, redundancy }
}

/**
 * 池健康结论：优先用后端算好的 Health.Level，缺失时才回落 zpool 原始状态。
 * 容量水位不参与这里——它是独立维度，通过 tag 并列展示。
 */
function zfsStatus(pool: ZFSPool, ratio: number): StatusInfo {
  const fromLevel = pool.health?.level ? ZFS_LEVEL[pool.health.level] : undefined
  const info = fromLevel ?? ZFS_STATE[pool.health_state] ?? { level: 'idle', text: '未知' }
  const flags = pool.health?.flags ?? pool.abnormal_flags
  return {
    ...info,
    tag: spaceTag(isSpaceOver(flags?.pool_space_critical, ratio, poolWarnPct(pool)), ratio)
  }
}

function zfsCapacity(pool: ZFSPool): CapacityVM {
  const ratio = pool.total_bytes > 0 ? clampRatio((pool.used_bytes / pool.total_bytes) * 100) : 0
  return {
    total: formatBytes(pool.total_bytes),
    used: formatBytes(pool.used_bytes),
    free: formatBytes(pool.free_bytes),
    ratio
  }
}

function zfsMeta(pool: ZFSPool): MetaVM[] {
  const { layout, disks, redundancy } = describeLayout(pool.root_vdev)
  const meta: MetaVM[] = []
  if (layout) {
    meta.push({ label: '数据布局', value: disks ? `${layout} · ${disks} 盘` : layout })
    meta.push({
      label: '单组容错',
      value: redundancy > 0 ? `${redundancy} 盘` : '无冗余',
      tone: redundancy > 0 ? undefined : 'warn'
    })
  }
  // 「数据集 N 个」不重复放在属性里：行尾已有卷计数
  const hitRate = pool.arc_stat?.hit_rate_pct
  if (hitRate && hitRate > 0) meta.push({ label: 'ARC 命中', value: `${hitRate.toFixed(1)}%` })
  return meta
}

/** 重建优先于扫描：两者同时在跑时，用户更关心重建 */
function zfsProgress(pool: ZFSPool): ProgressVM | undefined {
  if (pool.resilver?.state === 'RUNNING') {
    return { label: '磁盘重建中', percent: clampRatio(pool.resilver.progress_pct) }
  }
  if (pool.scrub?.state === 'SCRUBBING') {
    return { label: '数据扫描中', percent: clampRatio(pool.scrub.progress_pct) }
  }
  return undefined
}

function zfsAlerts(pool: ZFSPool, ratio: number): AlertVM[] {
  const flags = pool.health?.flags ?? pool.abnormal_flags
  const alerts: AlertVM[] = []
  const push = (level: StatusLevel, text: string) => alerts.push({ level, text })

  if (flags?.has_suspended) push('error', '存储池 IO 已挂起，写入被阻塞')
  if (flags?.txg_hang_detected) push('error', '事务组提交阻塞')
  if (flags?.resilver_failed) push('error', '磁盘重建失败')
  if (flags?.slog_damaged) push('error', 'SLOG 日志设备损坏')
  if (flags?.has_permanent_damaged) {
    const count = pool.damaged_files?.length ?? 0
    push('error', count > 0 ? `存在 ${count} 个永久损坏文件` : '存在永久损坏文件')
  }
  if (flags?.any_cksum_error) push('warn', '存在数据校验(CKSUM)错误')
  if (flags?.slow_io_detected) push('warn', '检测到慢 IO 设备')

  // 后端已把具体故障设备整理成 problems，只取前两条，避免卡片被日志淹没
  for (const problem of (pool.health?.problems ?? []).slice(0, 2)) {
    const level: StatusLevel =
      problem.issue_type === 'FAULTED' || problem.issue_type === 'UNAVAIL' ? 'error' : 'warn'
    push(level, `${problem.device}：${problem.message || problem.issue_type}`)
  }

  // 容量水位只是提示，不是故障：超过该池的阈值统一用 warn，不用 error
  const warnPct = poolWarnPct(pool)
  if (isSpaceOver(flags?.pool_space_critical, ratio, warnPct)) {
    push('warn', `空间使用率 ${ratio}%，已超过 ${warnPct}% 阈值`)
  } else if (ratio >= 90) {
    push('warn', `空间使用率 ${ratio}%，建议扩容`)
  }

  // problems 与 flags 可能描述同一件事，按文案去重
  return alerts.filter(
    (alert, index) => alerts.findIndex((item) => item.text === alert.text) === index
  )
}

function zfsVolumes(pool: ZFSPool): VolumeVM[] {
  return (pool.data_sets ?? []).map((dataSet) => {
    const ratio =
      dataSet.total_bytes > 0
        ? clampRatio((dataSet.used_bytes / dataSet.total_bytes) * 100)
        : clampRatio(dataSet.use_ratio)
    return {
      name: dataSet.name,
      ratio,
      capacity: `${formatBytes(dataSet.used_bytes)} / ${formatBytes(dataSet.total_bytes)}`,
      // 只放可用空间与类型，挂载路径太长会把表格撑乱，路径信息留给详情页
      detail: `可用 ${formatBytes(dataSet.free_bytes)} · zfs`,
      mountAlert: dataSet.is_mount ? undefined : '未挂载'
    }
  })
}

function buildZfsPool(key: string, pool: ZFSPool): PoolVM {
  const capacity = zfsCapacity(pool)
  return {
    key: `zfs-${key}`,
    kind: 'ZFS',
    name: pool.pool_name || key,
    subtitle: pool.uuid ? `UUID ${shortUuid(pool.uuid)}` : 'ZFS 存储池',
    status: zfsStatus(pool, capacity.ratio),
    abnormal: zfsAbnormal(pool),
    capacity,
    meta: zfsMeta(pool),
    progress: zfsProgress(pool),
    alerts: zfsAlerts(pool, capacity.ratio),
    volumes: zfsVolumes(pool),
    volumeLabel: '数据集'
  }
}

/* ============================== LVM ============================== */

/** 软 RAID 状态 → 语义。PoolStatus 枚举值很多，未知值统一降级为「未知」 */
const LVM_STATUS: Record<string, StatusInfo> = {
  ACTIVE: { level: 'ok', text: '已启动' },
  ONLINE: { level: 'ok', text: '在线' },
  CLEAN: { level: 'ok', text: '正常' },
  // 后端枚举是 RESYNCING / RECOVERING，SYNC / RECOVER 是旧值，一并保留
  RESYNCING: { level: 'warn', text: '同步中' },
  RECOVERING: { level: 'warn', text: '重建中' },
  SYNC: { level: 'warn', text: '同步中' },
  RECOVER: { level: 'warn', text: '重建中' },
  DEGRADED: { level: 'warn', text: '已降级' },
  DEGRADATION: { level: 'warn', text: '已降级' },
  WARRING: { level: 'warn', text: '告警' },
  STOP: { level: 'warn', text: '已停止' },
  INACTIVE: { level: 'warn', text: '未激活' },
  FAULTED: { level: 'error', text: '故障' },
  FAILED: { level: 'error', text: '失效' },
  UNAVAIL: { level: 'error', text: '不可用' },
  OFFLINE: { level: 'error', text: '离线' },
  REMOVED: { level: 'error', text: '已移除' },
  SUSPENDED: { level: 'error', text: 'IO 挂起' },
  UNKNOWN: { level: 'idle', text: '未知' }
}

/**
 * 阵列同步 / 重建进度，0 表示空闲。
 * 只有后端明确返回大于 0 才展示；小于 0.1% 的极小值也抬到 0.1，
 * 避免出现「进度条在渲染但数字显示 0%」的矛盾画面。
 */
function lvmStatusProgress(pool: LvmStoragePool): number {
  const raw = pool.raid_detail_info?.status_progress
  if (!raw || !Number.isFinite(raw) || raw <= 0) return 0
  return Math.max(clampRatio(raw), 0.1)
}

function isRecovering(pool: LvmStoragePool): boolean {
  return (pool.pool_status ?? '').toUpperCase().includes('RECOVER')
}

function lvmStatus(pool: LvmStoragePool, capacity: CapacityVM): StatusInfo {
  const raw = (pool.pool_status ?? '').toUpperCase()
  const mapped = LVM_STATUS[raw]
  // mdadm 同步/重建时 State 会带百分比（clean, degraded, recovering (12.3%)），
  // 后端 ConvertRaidStatus 是精确匹配，匹配不到会回落 UNKNOWN。
  // 此时若已有进度却显示「未知」，状态与进度条会互相矛盾，用进度兜底。
  let info: StatusInfo
  if (lvmStatusProgress(pool) > 0 && (!mapped || mapped.level === 'idle')) {
    info = { level: 'warn', text: isRecovering(pool) ? '重建中' : '同步中' }
  } else {
    info = mapped ?? { level: 'idle', text: raw || '未知' }
  }
  // 阵列告警与容量水位并行展示：已降级的阵列写满时，两个结论都要看得见
  return {
    ...info,
    tag: spaceTag(isSpaceOver(undefined, capacity.ratio), capacity.ratio)
  }
}

/** 判定为异常的阵列状态：故障类 + 已降级/告警 */
const LVM_ABNORMAL_STATES = new Set([
  'DEGRADED',
  'DEGRADATION',
  'WARRING',
  'FAULTED',
  'FAILED',
  'UNAVAIL',
  'OFFLINE',
  'REMOVED',
  'SUSPENDED'
])

/**
 * 是否为异常池（容量水位不算）。
 * 同步中/重建中虽然显示为黄色，但那是正在进行的运维动作，阵列本身没坏，不计入异常。
 */
function lvmAbnormal(pool: LvmStoragePool): boolean {
  const raw = (pool.pool_status ?? '').toUpperCase()
  if (LVM_ABNORMAL_STATES.has(raw)) return true
  // mdadm 复合状态（clean, degraded, recovering 12.3%）命中不了枚举，按关键字兜底
  return raw.includes('DEGRAD') || raw.includes('WARRING')
}

function lvmProgress(pool: LvmStoragePool): ProgressVM | undefined {
  const percent = lvmStatusProgress(pool)
  if (percent <= 0) return undefined
  // 状态胶囊已经说明「重建中 / 同步中」，这里只标注进度含义，避免同一句话出现两次
  return { label: isRecovering(pool) ? '重建进度' : '同步进度', percent }
}

function lvmCapacity(pool: LvmStoragePool): CapacityVM {
  const totalBytes = parseSizeToBytes(pool.storage_size)
  const freeBytes = parseSizeToBytes(pool.free_size)
  let ratio = clampRatio(pool.use_ratio)
  if (!ratio && totalBytes && freeBytes !== null) {
    ratio = clampRatio(((totalBytes - freeBytes) / totalBytes) * 100)
  }
  const used =
    pool.use_size || (totalBytes && freeBytes !== null ? formatBytes(totalBytes - freeBytes) : '—')
  return {
    total: pool.storage_size || '—',
    used,
    free: pool.free_size || '—',
    ratio
  }
}

function lvmMeta(pool: LvmStoragePool): MetaVM[] {
  const raid = pool.raid_detail_info
  // 「存储空间 N 个」不重复放在属性里：行尾已有卷计数
  return [
    { label: 'RAID 级别', value: raid?.grade || '—' },
    { label: '卷组', value: pool.vg_name || '—' },
    { label: '成员盘', value: `${raid?.disk_device_list?.length ?? 0} 块` }
  ]
}

function lvmVolumes(pool: LvmStoragePool): VolumeVM[] {
  return (pool.storage_space_list ?? []).map((space) => ({
    name: space.space_name || space.volume_name,
    ratio: clampRatio(space.use_ratio),
    capacity: `${space.use_size || '—'} / ${space.space_size || '—'}`,
    detail: `可用 ${space.free_size || '—'} · ${space.file_system || '未知文件系统'}`,
    mountAlert: space.mount_status === 'MOUNTED' ? undefined : '未挂载'
  }))
}

function lvmAlerts(pool: LvmStoragePool, capacity: CapacityVM): AlertVM[] {
  const alerts: AlertVM[] = []
  const spaces = pool.storage_space_list ?? []
  const unMounted = spaces.filter((space) => space.mount_status !== 'MOUNTED').length
  if (unMounted > 0) alerts.push({ level: 'warn', text: `${unMounted} 个存储空间未挂载` })
  if (capacity.ratio >= SPACE_WARN_PCT)
    alerts.push({ level: 'warn', text: `空间使用率 ${capacity.ratio}%，已接近写满` })
  else if (capacity.ratio >= 90)
    alerts.push({ level: 'warn', text: `空间使用率 ${capacity.ratio}%，建议扩容` })
  return alerts
}

function buildLvmPool(pool: LvmStoragePool, index: number): PoolVM {
  const capacity = lvmCapacity(pool)
  const raid = pool.raid_detail_info
  const identity = [pool.vg_name ? `卷组 ${pool.vg_name}` : '', raid?.device || '']
    .filter(Boolean)
    .join(' · ')
  return {
    key: `lvm-${pool.uuid || pool.pool_name || index}`,
    kind: 'LVM',
    name: pool.pool_name || `存储池${index + 1}`,
    subtitle: identity || 'LVM 存储池',
    status: lvmStatus(pool, capacity),
    abnormal: lvmAbnormal(pool),
    capacity,
    meta: lvmMeta(pool),
    // status_progress > 0 时渲染同步/重建进度，0 时整条不出现
    progress: lvmProgress(pool),
    alerts: lvmAlerts(pool, capacity),
    volumes: lvmVolumes(pool),
    volumeLabel: '存储空间'
  }
}

/* ============================== 对外出口 ============================== */

const LEVEL_ORDER: Record<StatusLevel, number> = { error: 0, warn: 1, ok: 2, idle: 3 }

/** 接口数据 → 卡片列表。有问题的池排前面（故障 > 告警 > 正常），同级按名称排序 */
export function toPoolVMs(view?: PoolView | null): PoolVM[] {
  if (!view) return []
  const zfsPools = Object.entries(view.z_pools ?? {}).map(([key, pool]) => buildZfsPool(key, pool))
  const lvmPools = (view.vg_pools ?? []).map((pool, index) => buildLvmPool(pool, index))
  return [...zfsPools, ...lvmPools].sort(
    (a, b) =>
      LEVEL_ORDER[a.status.level] - LEVEL_ORDER[b.status.level] || a.name.localeCompare(b.name)
  )
}

/** 顶部汇总条，避免用户逐个卡片加总 */
export interface PoolSummary {
  /** 存储池总数 */
  pools: number
  zfsCount: number
  lvmCount: number
  /** 卷总数（ZFS 数据集 + LVM 存储空间） */
  volumes: number
  /** ZFS 数据集数量 */
  zfsVolumes: number
  /** LVM 存储空间数量 */
  lvmVolumes: number
  /** 异常池数量：只算降级/故障，容量超过水位阈值不算 */
  abnormal: number
  /** 容量水位超阈值的池数量：只提示，不计入异常 */
  capacityWarn: number
  totalText: string
  usedText: string
  usedRatio: number
}

export function summarizeView(view?: PoolView | null): PoolSummary {
  const summary: PoolSummary = {
    pools: 0,
    zfsCount: 0,
    lvmCount: 0,
    volumes: 0,
    zfsVolumes: 0,
    lvmVolumes: 0,
    abnormal: 0,
    capacityWarn: 0,
    totalText: '—',
    usedText: '—',
    usedRatio: 0
  }
  if (!view) return summary

  let totalBytes = 0
  let usedBytes = 0

  for (const pool of Object.values(view.z_pools ?? {})) {
    summary.zfsCount += 1
    const dataSets = pool.data_sets?.length ?? 0
    summary.zfsVolumes += dataSets
    summary.volumes += dataSets
    totalBytes += pool.total_bytes || 0
    usedBytes += pool.used_bytes || 0
    if (zfsAbnormal(pool)) summary.abnormal += 1
    const ratio = pool.total_bytes > 0 ? clampRatio((pool.used_bytes / pool.total_bytes) * 100) : 0
    const flags = pool.health?.flags ?? pool.abnormal_flags
    if (isSpaceOver(flags?.pool_space_critical, ratio, poolWarnPct(pool))) summary.capacityWarn += 1
  }

  for (const pool of view.vg_pools ?? []) {
    summary.lvmCount += 1
    const spaces = pool.storage_space_list?.length ?? 0
    summary.lvmVolumes += spaces
    summary.volumes += spaces
    totalBytes += parseSizeToBytes(pool.storage_size) ?? 0
    usedBytes += parseSizeToBytes(pool.use_size) ?? 0
    const capacity = lvmCapacity(pool)
    if (lvmAbnormal(pool)) summary.abnormal += 1
    if (isSpaceOver(undefined, capacity.ratio)) summary.capacityWarn += 1
  }

  summary.pools = summary.zfsCount + summary.lvmCount
  if (totalBytes > 0) {
    summary.totalText = formatBytes(totalBytes)
    summary.usedText = formatBytes(usedBytes)
    summary.usedRatio = clampRatio((usedBytes / totalBytes) * 100)
  }
  return summary
}

/** 分组标题与徽标文案 */
export const KIND_LABEL: Record<PoolKind, string> = {
  ZFS: 'ZFS 存储池',
  LVM: 'LVM 存储池'
}
