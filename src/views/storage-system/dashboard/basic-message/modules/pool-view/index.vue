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

    <!-- 空态：突出可创建 ZFS / LVM 两种存储池 -->
    <div v-else-if="!pools.length" class="pv-empty">
      <span class="pv-empty-pill">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.9"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M12 3 3 7.5 12 12l9-4.5L12 3Z" />
          <path d="m3 12 9 4.5 9-4.5" />
          <path d="m3 16.5 9 4.5 9-4.5" />
        </svg>
        暂无存储池 · 支持两种阵列
      </span>
      <h3 class="pv-empty-title">创建第一个存储池</h3>
      <p class="pv-empty-sub">
        ZFS 与 LVM 都能承载存储空间：重视 <b>快照与数据保护</b> 选 ZFS，重视
        <b class="is-lvm">灵活分区与扩容</b> 选 LVM。
      </p>

      <div class="pool-grid">
        <div class="pool-card zfs">
          <div class="pc-head">
            <span class="pc-icon zfs">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M12 3 3 7.5 12 12l9-4.5L12 3Z" />
                <path d="m3 12 9 4.5 9-4.5" />
                <path d="m3 16.5 9 4.5 9-4.5" />
              </svg>
            </span>
            <div>
              <div class="pc-name">
                ZFS 存储池
                <span class="pc-badge zfs">ZPOOL</span>
              </div>
              <div class="pc-en">池化文件系统 · 快照与校验</div>
            </div>
          </div>
          <p class="pc-desc">自带快照、写时复制与端到端数据校验，适合重视数据保护的业务。</p>
          <ul class="pc-feats zfs">
            <li>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="m5 12 5 5 9-10" />
              </svg>
              秒级快照与回滚
            </li>
            <li>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="m5 12 5 5 9-10" />
              </svg>
              写时复制省空间
            </li>
            <li>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="m5 12 5 5 9-10" />
              </svg>
              RAID-Z 冗余保护
            </li>
            <li>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="m5 12 5 5 9-10" />
              </svg>
              端到端数据校验
            </li>
          </ul>
          <button type="button" class="pool-btn zfs" @click="goCreatePool('ZFS')">
            创建 ZFS 存储池
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M5 12h14" />
              <path d="m13 6 6 6-6 6" />
            </svg>
          </button>
        </div>

        <div class="pool-card lvm">
          <div class="pc-head">
            <span class="pc-icon lvm">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <rect x="3" y="4" width="18" height="6" rx="2" />
                <rect x="3" y="14" width="18" height="6" rx="2" />
                <path d="M7 7h.01M7 17h.01" />
              </svg>
            </span>
            <div>
              <div class="pc-name">
                LVM 存储池
                <span class="pc-badge lvm">VOLUME GROUP</span>
              </div>
              <div class="pc-en">卷组（VG）· 灵活划分逻辑卷</div>
            </div>
          </div>
          <p class="pc-desc">
            将磁盘聚合成卷组，按需划分多个逻辑卷并在线扩容，适合通用块存储。
          </p>
          <ul class="pc-feats lvm">
            <li>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="m5 12 5 5 9-10" />
              </svg>
              灵活划分逻辑卷
            </li>
            <li>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="m5 12 5 5 9-10" />
              </svg>
              容量在线扩容
            </li>
            <li>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="m5 12 5 5 9-10" />
              </svg>
              条带 / 镜像冗余
            </li>
            <li>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="m5 12 5 5 9-10" />
              </svg>
              逻辑卷快照备份
            </li>
          </ul>
          <button type="button" class="pool-btn lvm" @click="goCreatePool('LVM')">
            创建 LVM 存储池
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M5 12h14" />
              <path d="m13 6 6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>

      <div class="pv-empty-foot">
        <span>要快照回滚与数据校验选 <b>ZFS</b></span>
        <i></i>
        <span>要灵活分区与在线扩容选 <b class="is-lvm">LVM</b></span>
      </div>
    </div>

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

  /** 空状态两个创建入口：带一次性参数跳到对应管理页并自动打开创建弹窗 */
  const goCreatePool = (kind: PoolKind) => {
    router.push({
      path: kind === 'ZFS' ? '/storage-manager/zpool-manager' : '/storage-manager/storage-space',
      query: { create: '1' }
    })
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

  /* ===== 空状态：ZFS / LVM 双存储池创建引导 ===== */
  .pv-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 26px 10px 8px;
    text-align: center;
  }

  .pv-empty-pill {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    height: 30px;
    padding: 0 14px;
    font-size: 12px;
    font-weight: 600;
    color: #2f7cf6;
    background: rgb(47 124 246 / 10%);
    border-radius: 999px;

    svg {
      width: 14px;
      height: 14px;
    }
  }

  .pv-empty-title {
    margin: 14px 0 0;
    font-size: 21px;
    font-weight: 700;
    line-height: 1.35;
    color: var(--el-text-color-primary);
  }

  .pv-empty-sub {
    max-width: 660px;
    margin: 9px 0 0;
    font-size: 14px;
    line-height: 1.7;
    color: var(--el-text-color-secondary);

    b {
      font-weight: 600;
      color: #2f7cf6;
    }

    b.is-lvm {
      color: #7a5af8;
    }
  }

  .pool-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 18px;
    width: 100%;
    max-width: 880px;
    margin-top: 24px;
    text-align: left;
  }

  .pool-card {
    position: relative;
    display: flex;
    flex-direction: column;
    padding: 20px 20px 18px;
    overflow: hidden;
    background: var(--el-bg-color);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 14px;
    box-shadow: 0 8px 22px rgb(31 45 61 / 5%);
    transition:
      transform 0.18s ease,
      box-shadow 0.18s ease,
      border-color 0.18s ease;

    &:hover {
      transform: translateY(-2px);
      box-shadow: 0 14px 30px rgb(31 45 61 / 9%);
    }

    &::before {
      position: absolute;
      top: 0;
      right: 0;
      left: 0;
      height: 3px;
      content: '';
    }

    &.zfs {
      background: linear-gradient(180deg, rgb(47 124 246 / 6%) 0%, var(--el-bg-color) 46%);
      border-color: rgb(47 124 246 / 22%);

      &:hover {
        border-color: rgb(47 124 246 / 40%);
      }

      &::before {
        background: linear-gradient(90deg, #5aa2ff, #2f7cf6);
      }
    }

    &.lvm {
      background: linear-gradient(180deg, rgb(122 90 248 / 6%) 0%, var(--el-bg-color) 46%);
      border-color: rgb(122 90 248 / 22%);

      &:hover {
        border-color: rgb(122 90 248 / 40%);
      }

      &::before {
        background: linear-gradient(90deg, #a58fff, #7a5af8);
      }
    }
  }

  .pc-head {
    display: flex;
    gap: 12px;
    align-items: center;
  }

  .pc-icon {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border-radius: 12px;

    svg {
      width: 23px;
      height: 23px;
    }

    &.zfs {
      color: #2f7cf6;
      background: rgb(47 124 246 / 12%);
    }

    &.lvm {
      color: #7a5af8;
      background: rgb(122 90 248 / 12%);
    }
  }

  .pc-name {
    display: flex;
    gap: 8px;
    align-items: center;
    font-size: 16px;
    font-weight: 700;
    color: var(--el-text-color-primary);
  }

  .pc-badge {
    padding: 1px 7px;
    font-size: 10.5px;
    font-weight: 700;
    line-height: 16px;
    letter-spacing: 0.4px;
    border-radius: 4px;

    &.zfs {
      color: #2f6fed;
      background: rgb(47 111 237 / 10%);
    }

    &.lvm {
      color: #7a5af8;
      background: rgb(122 90 248 / 10%);
    }
  }

  .pc-en {
    margin-top: 3px;
    font-size: 11px;
    letter-spacing: 0.3px;
    color: var(--el-text-color-placeholder);
  }

  .pc-desc {
    margin: 13px 0 0;
    font-size: 13px;
    line-height: 1.7;
    color: var(--el-text-color-secondary);
  }

  .pc-feats {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px 10px;
    padding: 0;
    margin: 14px 0 16px;
    list-style: none;

    li {
      display: flex;
      gap: 6px;
      align-items: center;
      font-size: 12.5px;
      color: var(--el-text-color-regular);
    }

    svg {
      flex-shrink: 0;
      width: 14px;
      height: 14px;
    }

    &.zfs li svg {
      color: #2f7cf6;
    }

    &.lvm li svg {
      color: #7a5af8;
    }
  }

  .pool-btn {
    display: inline-flex;
    gap: 7px;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 40px;
    padding: 0 20px;
    margin-top: auto;
    font-family: inherit;
    font-size: 14px;
    font-weight: 600;
    line-height: 1;
    cursor: pointer;
    border: 1px solid transparent;
    border-radius: 8px;
    transition:
      transform 0.16s ease,
      box-shadow 0.16s ease,
      background 0.16s ease;

    svg {
      width: 15px;
      height: 15px;
    }

    &:hover {
      transform: translateY(-1px);
    }

    &.zfs {
      color: #fff;
      background: linear-gradient(135deg, #3d8bff 0%, #2563eb 100%);
      box-shadow: 0 6px 14px rgb(47 124 246 / 28%);

      &:hover {
        background: linear-gradient(135deg, #3482f5 0%, #1f57d6 100%);
      }
    }

    &.lvm {
      color: #6b48f5;
      background: rgb(122 90 248 / 10%);
      border-color: rgb(122 90 248 / 28%);

      &:hover {
        background: rgb(122 90 248 / 16%);
      }
    }
  }

  .pv-empty-foot {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: center;
    margin-top: 18px;
    font-size: 12px;
    color: var(--el-text-color-secondary);

    i {
      width: 4px;
      height: 4px;
      background: var(--el-border-color);
      border-radius: 50%;
    }

    b {
      font-weight: 600;
      color: #2f7cf6;
    }

    b.is-lvm {
      color: #7a5af8;
    }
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

  @media (width <= 960px) {
    .pool-grid {
      grid-template-columns: 1fr;
      max-width: 480px;
    }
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
