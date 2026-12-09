<template>
  <div class="card pool-view">
    <!-- 卡片头：标题 + 刷新 -->
    <div class="card-header pv-head">
      <div class="pv-title">
        <p class="title">存储池</p>
        <span class="pv-sub">ZFS 与 LVM 阵列概览</span>
      </div>
      <div class="pv-actions">
        <span v-if="updatedAt" class="pv-time">更新于 {{ updatedAt }}</span>
        <ElButton link type="primary" :loading="loading" @click="load(true)">
          <ElIcon v-if="!loading"><Refresh /></ElIcon>
          刷新
        </ElButton>
      </div>
    </div>

    <!-- 汇总条：压成单行，先给结论，再看明细 -->
    <div v-if="pools.length" class="pv-stats">
      <template v-for="(item, index) in summaryItems" :key="item.key">
        <span v-if="index" class="pv-stat-sep"></span>
        <div class="pv-stat" :class="`tone-${item.tone}`">
          <span class="pv-stat-label">{{ item.label }}</span>
          <span class="pv-stat-value">
            {{ item.value }}<i v-if="item.unit">{{ item.unit }}</i>
          </span>
          <span class="pv-stat-sub">{{ item.sub }}</span>
        </div>
      </template>
    </div>

    <!-- 首次加载骨架 -->
    <ElSkeleton v-if="loading && !pools.length" class="pv-skeleton" :rows="6" animated />

    <!-- 请求失败 -->
    <div v-else-if="error" class="pv-error">
      <ElIcon><WarningFilled /></ElIcon>
      <span>{{ error }}</span>
      <ElButton link type="primary" @click="load(true)">重试</ElButton>
    </div>

    <!-- 空态 -->
    <ElEmpty v-else-if="!pools.length" :image-size="120" description="暂无存储池" />

    <!-- 分组明细：每种类型占一段，池各占一行，数据卷在行下方可收缩 -->
    <div v-else class="pv-body" :class="{ 'is-refreshing': loading }">
      <section v-for="group in groups" :key="group.kind" class="pv-group">
        <header class="pv-group-head">
          <span class="pv-group-badge" :class="group.kind.toLowerCase()">{{ group.kind }}</span>
          <span class="pv-group-title">{{ group.label }}</span>
          <span class="pv-group-meta">{{ groupMeta(group) }}</span>
          <span v-if="group.abnormal" class="pv-group-alert">{{ group.abnormal }} 个异常</span>
          <ElButton link class="pv-group-toggle" @click="toggleGroup(group)">
            {{ groupAllOpen(group) ? '全部收起' : '全部展开' }}
          </ElButton>
        </header>
        <div class="pv-list">
          <PoolRow
            v-for="pool in group.pools"
            :key="pool.key"
            v-model:open="openMap[pool.key]"
            :pool="pool"
            @detail="goDetail"
          />
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, reactive, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { Refresh, WarningFilled } from '@element-plus/icons-vue'
  import { fetchGetPoolView } from '@/api/dashboard-service'
  import type { PoolView } from '@/entity/dashboard'
  import PoolRow from './pool-row.vue'
  import { KIND_LABEL, formatBytes, parseSizeToBytes, summarizeView, toPoolVMs } from './adapter'
  import type { PoolKind, PoolVM, StatusLevel } from './types'

  const router = useRouter()

  const view = ref<PoolView>()
  const loading = ref(false)
  const error = ref('')
  const updatedAt = ref('')

  const pools = computed<PoolVM[]>(() => toPoolVMs(view.value))
  const summary = computed(() => summarizeView(view.value))

  /**
   * @param force 用户主动刷新时传 true，跳过后端 5s 缓存拿最新状态；
   *              首次挂载走缓存，与首页顶部状态条共用同一次采集
   */
  const load = async (force = false) => {
    loading.value = true
    error.value = ''
    try {
      view.value = await fetchGetPoolView(force)
      updatedAt.value = new Date().toLocaleTimeString('zh-CN', { hour12: false })
    } catch (err: any) {
      error.value = err?.message || '存储池信息获取失败'
    } finally {
      loading.value = false
    }
  }

  onMounted(() => load())

  interface GroupVM {
    kind: PoolKind
    label: string
    pools: PoolVM[]
    totalText: string
    abnormal: number
  }

  /**
   * 每个池的展开状态。
   * 首次拿到数据时只展开每组第一个池——足够让人知道卷列表长什么样，
   * 又不会让几个池的卷表格把页面撑得很长；刷新后保留用户的展开选择。
   */
  const openMap = reactive<Record<string, boolean>>({})
  let openInitialized = false

  watch(
    pools,
    (list) => {
      if (!list.length) return
      for (const pool of list) {
        if (pool.key in openMap) continue
        const first = list.find((item) => item.kind === pool.kind)
        openMap[pool.key] = !openInitialized && first?.key === pool.key
      }
      openInitialized = true
    },
    { immediate: true }
  )

  const groupAllOpen = (group: GroupVM) => group.pools.every((pool) => openMap[pool.key])

  const groupMeta = (group: GroupVM) =>
    group.totalText
      ? `${group.pools.length} 个 · 合计 ${group.totalText}`
      : `${group.pools.length} 个`

  const toggleGroup = (group: GroupVM) => {
    const next = !groupAllOpen(group)
    for (const pool of group.pools) openMap[pool.key] = next
  }

  /** 按阵列类型分组：ZFS 与 LVM 的运维语义不同，混排会让人误读状态 */
  const groups = computed<GroupVM[]>(() => {
    const build = (kind: PoolKind, items: PoolVM[], totalText: string): GroupVM => ({
      kind,
      label: KIND_LABEL[kind],
      pools: items,
      totalText,
      abnormal: items.filter((item) => item.abnormal).length
    })

    const zfsPools = pools.value.filter((pool) => pool.kind === 'ZFS')
    const lvmPools = pools.value.filter((pool) => pool.kind === 'LVM')

    const zfsBytes = Object.values(view.value?.z_pools ?? {}).reduce(
      (sum, pool) => sum + (pool.total_bytes || 0),
      0
    )
    const lvmBytes = (view.value?.vg_pools ?? []).reduce(
      (sum, pool) => sum + (parseSizeToBytes(pool.storage_size) ?? 0),
      0
    )

    return [
      build('ZFS', zfsPools, zfsBytes > 0 ? formatBytes(zfsBytes) : ''),
      build('LVM', lvmPools, lvmBytes > 0 ? formatBytes(lvmBytes) : '')
    ].filter((group) => group.pools.length > 0)
  })

  interface SummaryItem {
    key: string
    label: string
    value: string
    unit?: string
    sub: string
    tone: StatusLevel | 'default'
  }

  const summaryItems = computed<SummaryItem[]>(() => {
    const data = summary.value
    return [
      {
        key: 'pools',
        label: '存储池',
        value: String(data.pools),
        unit: '个',
        sub: `ZFS ${data.zfsCount} · LVM ${data.lvmCount}`,
        tone: 'default'
      },
      {
        key: 'volumes',
        label: '卷',
        value: String(data.volumes),
        unit: '个',
        sub: `数据集 ${data.zfsVolumes} · 存储空间 ${data.lvmVolumes}`,
        tone: 'default'
      },
      {
        key: 'capacity',
        label: '容量合计',
        value: data.totalText,
        sub:
          data.totalText === '—' ? '暂无容量数据' : `已用 ${data.usedText}（${data.usedRatio}%）`,
        tone: 'default'
      },
      {
        key: 'abnormal',
        label: '异常',
        value: data.abnormal === 0 ? '0' : String(data.abnormal),
        unit: '个',
        // 容量超阈值只是警告，不能混进"异常"里，否则这个数字会长期亮着失去意义
        sub:
          data.abnormal > 0
            ? '存在降级或故障，需处理'
            : data.capacityWarn > 0
              ? `无降级或故障，${data.capacityWarn} 个池容量告警`
              : '所有存储池运行正常',
        tone: data.abnormal === 0 ? 'ok' : 'error'
      }
    ]
  })

  /** ZFS 与 LVM 各有一套管理页，详情跳到对应模块 */
  const goDetail = (pool: PoolVM) => {
    router.push(
      pool.kind === 'ZFS' ? '/storage-manager/zpool-manager' : '/storage-manager/storage-space'
    )
  }
</script>

<style scoped>
  .pv-head {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
  }

  .pv-title {
    display: flex;
    gap: 10px;
    align-items: baseline;
  }

  .pv-sub {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  .pv-actions {
    display: flex;
    gap: 12px;
    align-items: center;
  }

  .pv-time {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    font-variant-numeric: tabular-nums;
  }

  /* ===== 汇总条：单行统计，不再占四张卡片的高度 ===== */
  .pv-stats {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
    align-items: center;
    padding: 8px 14px;
    margin-bottom: 14px;
    background: var(--el-fill-color-lighter);
    border-radius: 8px;
  }

  .pv-stat {
    display: flex;
    gap: 6px;
    align-items: baseline;
    min-width: 0;
  }

  .pv-stat-label {
    font-size: 12.5px;
    color: var(--el-text-color-secondary);
  }

  .pv-stat-value {
    font-size: 19px;
    font-weight: 700;
    line-height: 24px;
    color: var(--el-text-color-primary);
    font-variant-numeric: tabular-nums;
  }

  .pv-stat-value i {
    margin-left: 2px;
    font-size: 12px;
    font-style: normal;
    font-weight: 500;
    color: var(--el-text-color-secondary);
  }

  .pv-stat-sub {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .pv-stat-sep {
    width: 1px;
    height: 14px;
    background: var(--el-border-color);
  }

  .pv-stat.tone-ok .pv-stat-value {
    color: #3d9b43;
  }

  .pv-stat.tone-error .pv-stat-value {
    color: #d94444;
  }

  .pv-stat.tone-error .pv-stat-sub {
    color: #b9761a;
  }

  /* ===== 分组 ===== */
  .pv-body {
    transition: opacity 0.2s;
  }

  .pv-body.is-refreshing {
    opacity: 0.6;
  }

  .pv-group + .pv-group {
    margin-top: 18px;
  }

  .pv-group-head {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    padding: 0 2px;
    margin-bottom: 8px;
  }

  .pv-group-badge {
    padding: 1px 7px;
    font-size: 11px;
    font-weight: 700;
    line-height: 16px;
    letter-spacing: 0.5px;
    border-radius: 4px;
  }

  .pv-group-badge.zfs {
    color: #2f6fed;
    background: rgb(47 111 237 / 10%);
  }

  .pv-group-badge.lvm {
    color: #7a5af8;
    background: rgb(122 90 248 / 10%);
  }

  .pv-group-title {
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .pv-group-meta {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .pv-group-alert {
    padding: 0 6px;
    font-size: 11px;
    line-height: 18px;
    color: #d94444;
    background: rgb(245 108 108 / 12%);
    border-radius: 3px;
  }

  .pv-group-toggle {
    padding: 0;
    margin-left: auto;
    font-size: 12px;
  }

  /* 行式列表：整体一个容器 + 行间分隔线，比一张张独立卡片紧凑得多 */
  .pv-list {
    overflow: hidden;
    background: var(--el-bg-color);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 10px;
  }

  .pv-list > * + * {
    border-top: 1px solid var(--el-border-color-lighter);
  }

  /* ===== 状态占位 ===== */
  .pv-skeleton {
    padding: 12px 0;
  }

  .pv-error {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: center;
    padding: 32px 0;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  .pv-error .el-icon {
    font-size: 16px;
    color: #e6a23c;
  }

  @media (width <= 768px) {
    .pv-stats {
      gap: 4px 12px;
      padding: 8px 12px;
    }

    .pv-stat-sep {
      display: none;
    }

    .pv-group-toggle {
      margin-left: 0;
    }
  }

  @media (width <= 640px) {
    /* 超窄屏只留「标签 + 数值」，说明文字会把汇总条挤成三四行 */
    .pv-stat-sub {
      display: none;
    }
  }
</style>
