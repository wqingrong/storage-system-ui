<template>
  <div class="card health-card">
    <!-- 头部：标题 + 采集时间 + 刷新 -->
    <div class="card-header hc-head">
      <div class="hc-title">
        <p class="title">系统状态</p>
        <span class="hc-sub">存储池健康 · 容量水位 · 实时负载</span>
      </div>
      <div class="hc-actions">
        <span v-if="data?.checked_at" class="hc-time">采集于 {{ data.checked_at }}</span>
        <ElButton link type="primary" :loading="loading" @click="refreshAll">
          <ElIcon v-if="!loading"><Refresh /></ElIcon>
          刷新
        </ElButton>
      </div>
    </div>

    <!-- 请求失败 -->
    <div v-if="error" class="hc-error">
      <ElIcon><WarningFilled /></ElIcon>
      <span>{{ error }}</span>
      <ElButton link type="primary" @click="refreshAll">重试</ElButton>
    </div>

    <!-- 首次加载 -->
    <ElSkeleton v-else-if="loading && !data" :rows="2" animated />

    <div v-else-if="data" class="hc-body">
      <!-- 左：容量环形进度 -->
      <section class="hc-capacity">
        <ElProgress
          class="hc-ring-progress"
          type="circle"
          :percentage="capacityPercent"
          :width="104"
          :stroke-width="9"
          :color="progressColor"
        >
          <template #default>
            <div class="hc-ring">
              <span class="hc-ring-value" :class="`tone-${capacityTone}`">
                {{ hasCapacity ? capacityPercentText : '—' }}<i v-if="hasCapacity">%</i>
              </span>
              <span class="hc-ring-label">已用</span>
            </div>
          </template>
        </ElProgress>

        <div class="hc-capacity-meta">
          <p class="hc-capacity-total">{{ hasCapacity ? `共 ${capacityTotal}` : '暂无容量数据' }}</p>
          <p v-if="hasCapacity" class="hc-capacity-free">可用 {{ capacityFree }}</p>
        </div>
      </section>

      <i class="hc-divider"></i>

      <!-- 中：系统运行状态 -->
      <section class="hc-verdict" :class="`tone-${level}`">
        <div class="hc-verdict-head">
          <div class="hc-badge">
            <ElIcon><component :is="verdictIcon" /></ElIcon>
          </div>
          <div class="hc-verdict-text">
            <p class="hc-verdict-label">{{ verdictText }}</p>
            <p class="hc-verdict-desc">{{ verdictDesc }}</p>
          </div>
        </div>

        <!-- 指标平铺：按可用宽度均匀分布，避免宽屏下中间留一大片空白 -->
        <div class="hc-stats">
          <div class="hc-stat">
            <span class="hc-stat-value is-text">{{ runTimeText || '—' }}</span>
            <span class="hc-stat-label">运行时长</span>
          </div>
          <div
            v-for="item in countItems"
            :key="item.key"
            class="hc-stat"
            :class="`tone-${item.tone}`"
          >
            <span class="hc-stat-value">{{ item.value }}</span>
            <span class="hc-stat-label">{{ item.label }}</span>
          </div>
        </div>
      </section>

      <i class="hc-divider"></i>

      <!-- 右：CPU / 内存 / 网络 实时曲线 -->
      <section class="hc-load">
        <div v-for="item in loadItems" :key="item.key" class="hc-load-row">
          <span class="hc-load-label">{{ item.label }}</span>
          <span
            class="hc-load-value"
            :class="{ 'is-net': item.key === 'net' }"
            :title="item.title"
          >
            {{ item.value }}
          </span>
          <MetricSparkline
            v-if="item.series.length > 1"
            class="hc-load-chart"
            :data="item.series"
            :color="item.color"
            :min-max="item.minMax"
          />
          <span v-else class="hc-load-pending">采集中</span>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
  import { CircleCheckFilled, CircleCloseFilled, Refresh, WarningFilled } from '@element-plus/icons-vue'
  import { fetchGetHealthSummary, fetchGetRealtimeMetrics } from '@/api/dashboard-service'
  import type { HealthLevel, HealthSummary, RealtimeMetrics } from '@/entity/dashboard'
  import { formatBytes } from './pool-view/adapter'
  import MetricSparkline from './metric-sparkline.vue'

  defineOptions({ name: 'HealthStatus' })

  /** 存储池/容量属于低频变化数据，30s 足够，避免 dev 模式下反复触发远端采集 */
  const SUMMARY_INTERVAL = 30_000
  /**
   * 实时负载间隔。后端每次采样要跑一个 1s 窗口，5s 一次既能画出趋势，
   * 又不会让 dev 模式（走 SSH）的命令调用过于密集。
   */
  const REALTIME_INTERVAL = 5_000
  /** 曲线保留的采样点数，5s × 40 ≈ 最近 200 秒 */
  const HISTORY_SIZE = 40

  /** 曲线配色取项目图表色板，本身是中间调，明暗主题下都成立 */
  const LOAD_COLORS = {
    cpu: '#409eff',
    memory: '#14deba',
    net: '#ffaf20'
  }

  const data = ref<HealthSummary>()
  const realtime = ref<RealtimeMetrics>()
  const loading = ref(false)
  const error = ref('')

  /** 曲线历史：后端只给瞬时点，历史在前端累积（刷新页面即清空） */
  const history = reactive({ cpu: [] as number[], memory: [] as number[], net: [] as number[] })
  const netInterface = ref('')

  let summaryTimer: ReturnType<typeof setInterval> | undefined
  let realtimeTimer: ReturnType<typeof setInterval> | undefined

  const load = async () => {
    // 已有数据时的静默刷新不再显示骨架屏，避免整块区域闪烁
    if (!data.value) loading.value = true
    error.value = ''
    try {
      data.value = await fetchGetHealthSummary()
    } catch (err: any) {
      // 首次加载失败才占位提示；已有旧数据时保留旧值，等下次轮询自愈
      if (!data.value) error.value = err?.message || '系统状态获取失败'
    } finally {
      loading.value = false
    }
  }

  const pushHistory = (key: 'cpu' | 'memory' | 'net', value: number) => {
    const next = [...history[key], value]
    // 整体替换而不是 push：数组身份变化能可靠地驱动子组件重绘，也避免残留引用被改写
    history[key] = next.length > HISTORY_SIZE ? next.slice(next.length - HISTORY_SIZE) : next
  }

  const loadRealtime = async () => {
    // 后台标签页不采样：曲线在用户切回来时才需要延续，切走时白跑命令没有意义
    if (document.hidden) return
    try {
      const metrics = await fetchGetRealtimeMetrics()
      realtime.value = metrics
      netInterface.value = metrics.net_interface || ''
      pushHistory('cpu', metrics.cpu_percent)
      pushHistory('memory', metrics.memory_percent)
      pushHistory('net', metrics.net_rx_kbps + metrics.net_tx_kbps)
    } catch {
      // 实时数据是锦上添花，取不到就保留旧值，不打断整张卡片
    }
  }

  const refreshAll = () => {
    load()
    loadRealtime()
  }

  onMounted(() => {
    load()
    loadRealtime()
    summaryTimer = setInterval(load, SUMMARY_INTERVAL)
    realtimeTimer = setInterval(loadRealtime, REALTIME_INTERVAL)
  })
  onBeforeUnmount(() => {
    clearInterval(summaryTimer)
    clearInterval(realtimeTimer)
  })

  const level = computed<HealthLevel>(() => data.value?.level ?? 'healthy')

  const poolTotal = computed(() => {
    const d = data.value
    return d ? d.healthy_pools + d.warning_pools + d.error_pools : 0
  })

  /** 后端给的是「系统已运行：1天 6小时 6分钟 34.81秒」，这里转成更适合卡片宽度的短文案 */
  const runTimeText = computed(() => {
    const raw = (data.value?.system_run_time ?? '').replace(/^系统已运行[：:]\s*/, '').trim()
    if (!raw) return ''

    const matched = raw.match(/^(?:(\d+)天\s*)?(?:(\d+)小时\s*)?(?:(\d+)分钟\s*)?([\d.]+)秒$/)
    if (matched) {
      const [, days, hours, minutes, seconds] = matched
      const parts: string[] = []
      if (days && days !== '0') parts.push(`${days}天`)
      if (hours && hours !== '0') parts.push(`${hours}小时`)
      if (minutes && minutes !== '0') parts.push(`${minutes}分钟`)
      // 秒只在不足一分钟时出现：30s 轮询下它能体现精度，超过一分钟就只是跳动的噪声
      if (!parts.length) parts.push(`${Math.round(Number(seconds))}秒`)
      return parts.join(' ')
    }

    return raw.replace(/(\d+)\.\d+秒/, '$1秒')
  })

  const hasCapacity = computed(() => (data.value?.capacity.total_bytes ?? 0) > 0)
  const capacityPercent = computed(() => {
    const pct = data.value?.capacity.used_percent ?? 0
    return Math.round(Math.min(100, Math.max(0, pct)) * 10) / 10
  })
  /** 环内文字：整数不补小数位，避免出现「0.0%」这种噪声 */
  const capacityPercentText = computed(() =>
    Number.isInteger(capacityPercent.value)
      ? String(capacityPercent.value)
      : capacityPercent.value.toFixed(1)
  )
  const capacityTotal = computed(() => formatBytes(data.value?.capacity.total_bytes))
  const capacityFree = computed(() => formatBytes(data.value?.capacity.free_bytes))

  /** 容量配色与存储池卡片保持一致：70% 关注，90% 告警 */
  const capacityTone = computed(() => {
    if (capacityPercent.value >= 90) return 'error'
    if (capacityPercent.value >= 70) return 'warn'
    return 'ok'
  })
  const progressColor = computed(() => {
    if (capacityPercent.value >= 90) return 'var(--el-color-danger)'
    if (capacityPercent.value >= 70) return 'var(--el-color-warning)'
    return 'var(--el-color-success)'
  })

  const verdictIcon = computed(() => {
    if (!poolTotal.value && !hasCapacity.value) return CircleCheckFilled
    if (level.value === 'error') return CircleCloseFilled
    if (level.value === 'warning') return WarningFilled
    return CircleCheckFilled
  })

  const verdictText = computed(() => {
    if (!data.value) return ''
    if (!poolTotal.value && !hasCapacity.value) return '尚未创建存储池'
    if (level.value === 'error') return '存在异常'
    if (level.value === 'warning') return '需要关注'
    return '系统正常'
  })

  /** 结论下面的一句人话：把计数翻译成「是什么在报」 */
  const verdictDesc = computed(() => {
    const d = data.value
    if (!d) return ''
    if (!poolTotal.value) return '在存储管理中创建存储池后可在这里查看状态'

    const parts: string[] = []
    if (d.error_pools) parts.push(`${d.error_pools} 个池故障`)
    if (d.warning_pools) {
      parts.push(
        d.stopped_pools === d.warning_pools
          ? `${d.warning_pools} 个池已停止`
          : `${d.warning_pools} 个池告警`
      )
    }
    if (d.capacity.used_percent >= 90) parts.push(`容量已用 ${d.capacity.used_percent}%`)
    if (!parts.length) return `${poolTotal.value} 个存储池全部正常`
    return parts.join(' · ')
  })

  const countItems = computed(() => {
    const d = data.value
    return [
      { key: 'healthy', label: '正常', value: d?.healthy_pools ?? 0, tone: 'ok' },
      { key: 'warning', label: '告警', value: d?.warning_pools ?? 0, tone: 'warn' },
      { key: 'error', label: '异常', value: d?.error_pools ?? 0, tone: 'error' }
    ]
  })

  /** 百分比：整数不补小数位 */
  const formatPercent = (value?: number) => {
    if (value === undefined) return '—'
    return Number.isInteger(value) ? String(value) : value.toFixed(1)
  }

  /** 速率压缩成 4 个字符内，给曲线让出宽度；完整数值放在 title 里 */
  const formatCompactRate = (kbps: number) => {
    if (kbps >= 1024 * 1024) return `${(kbps / 1024 / 1024).toFixed(1)}G`
    if (kbps >= 1024) return `${(kbps / 1024).toFixed(1)}M`
    if (kbps >= 10) return `${Math.round(kbps)}K`
    return `${kbps.toFixed(1)}K`
  }

  const formatFullRate = (kbps: number) => {
    if (kbps >= 1024 * 1024) return `${(kbps / 1024 / 1024).toFixed(2)} GB/s`
    if (kbps >= 1024) return `${(kbps / 1024).toFixed(2)} MB/s`
    return `${kbps.toFixed(1)} KB/s`
  }

  const loadItems = computed(() => {
    const rt = realtime.value
    const rx = rt?.net_rx_kbps ?? 0
    const tx = rt?.net_tx_kbps ?? 0
    const ifaceText = netInterface.value ? `（网口 ${netInterface.value}）` : ''

    return [
      {
        key: 'cpu',
        label: 'CPU',
        value: rt ? `${formatPercent(rt.cpu_percent)}%` : '—',
        title: '采样窗口内的 CPU 使用率',
        series: history.cpu,
        color: LOAD_COLORS.cpu,
        minMax: 10
      },
      {
        key: 'memory',
        label: '内存',
        value: rt ? `${formatPercent(rt.memory_percent)}%` : '—',
        title: rt ? `已用 ${formatBytes(rt.memory_used)} / 共 ${formatBytes(rt.memory_total)}` : '',
        series: history.memory,
        color: LOAD_COLORS.memory,
        minMax: 10
      },
      {
        key: 'net',
        label: '网络',
        value: rt ? `↓${formatCompactRate(rx)} ↑${formatCompactRate(tx)}` : '—',
        title: rt ? `下行 ${formatFullRate(rx)} · 上行 ${formatFullRate(tx)}${ifaceText}` : '',
        series: history.net,
        color: LOAD_COLORS.net,
        minMax: 64
      }
    ]
  })
</script>

<style lang="scss" scoped>
  .health-card {
    box-sizing: border-box;
  }

  .hc-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .hc-title {
    display: flex;
    align-items: baseline;
    gap: 10px;
    min-width: 0;
  }

  .hc-sub {
    font-size: 13px;
    color: var(--art-gray-500);
  }

  .hc-actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .hc-time {
    font-size: 12px;
    color: var(--art-gray-500);
  }

  /* 三段式：容量环 / 运行状态 / 实时曲线 */
  .hc-body {
    display: flex;
    align-items: center;
    gap: 20px;
  }

  /* 分区竖线：比加边框更轻，且不会在换行时留下半截 */
  .hc-divider {
    flex: 0 0 auto;
    width: 1px;
    height: 84px;
    background-color: var(--el-border-color-lighter);
  }

  .hc-capacity {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    flex: 0 0 auto;
    min-width: 112px;
  }

  .hc-ring {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
  }

  .hc-ring-value {
    font-size: 24px;
    font-weight: 600;
    line-height: 1;
    color: var(--tone);

    i {
      margin-left: 1px;
      font-size: 12px;
      font-style: normal;
    }
  }

  .hc-ring-label {
    font-size: 11px;
    color: var(--art-gray-500);
  }

  .hc-capacity-meta {
    text-align: center;
    white-space: nowrap;
  }

  .hc-capacity-total {
    margin: 0;
    font-size: 14px;
    line-height: 1.4;
    color: var(--art-gray-900, #303133);
  }

  .hc-capacity-free {
    margin: 0;
    font-size: 12px;
    line-height: 1.4;
    color: var(--art-gray-500);
  }

  .hc-verdict {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 14px 20px;
    flex: 1 1 340px;
    min-width: 0;
  }

  .hc-verdict-head {
    display: flex;
    align-items: center;
    gap: 14px;
    flex: 0 0 auto;
    min-width: 0;
  }

  .hc-badge {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 auto;
    width: 48px;
    height: 48px;
    font-size: 26px;
    border-radius: 50%;
    color: var(--tone);
    background-color: var(--tone-bg);
  }

  .hc-verdict-text {
    min-width: 0;
  }

  .hc-verdict-label {
    margin: 0;
    font-size: 26px;
    font-weight: 600;
    line-height: 1.15;
  }

  .hc-verdict-desc {
    margin: 6px 0 0;
    font-size: 14px;
    color: var(--art-gray-500);
    line-height: 1.4;
  }

  /* 指标平铺：占满剩余宽度并均匀分布，宽屏下也不会剩一大片空白 */
  .hc-stats {
    display: flex;
    align-items: center;
    justify-content: space-evenly;
    flex-wrap: wrap;
    gap: 8px 16px;
    flex: 1 1 auto;
    min-width: 0;
    padding-left: 20px;
    border-left: 1px dashed var(--el-border-color-lighter);
  }

  .hc-stat {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }

  .hc-stat-value {
    font-size: 22px;
    font-weight: 600;
    line-height: 1.1;
    color: var(--tone);

    /* 运行时长是文本，字号略降才能和数字块视觉等重 */
    &.is-text {
      font-size: 17px;
      color: var(--art-gray-900, #303133);
      white-space: nowrap;
    }
  }

  .hc-stat-label {
    font-size: 12px;
    color: var(--art-gray-500);
  }

  /* 右侧实时负载：三行等宽，曲线占据剩余空间。
     视觉重量交给曲线，因此宽度按容器 40% 取（窄屏有 min-width 兜底），
     比固定 px 更能在宽屏上把曲线拉长，读数也更好辨认 */
  .hc-load {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 6px;
    flex: 0 1 40%;
    min-width: 300px;
  }

  .hc-load-row {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 30px;
  }

  .hc-load-label {
    flex: 0 0 auto;
    width: 30px;
    font-size: 12px;
    color: var(--art-gray-500);
  }

  .hc-load-value {
    flex: 0 0 auto;
    width: 84px;
    font-size: 14px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--art-gray-900, #303133);

    &.is-net {
      font-size: 12px;
      letter-spacing: -0.2px;
    }
  }

  .hc-load-chart {
    flex: 1 1 auto;
    min-width: 0;
  }

  .hc-load-pending {
    flex: 1 1 auto;
    font-size: 11px;
    color: var(--art-gray-500);
  }

  .hc-error {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    color: var(--el-color-danger);
  }

  /* 三色语义做成 CSS 变量：结论、计数、环形百分比各自在自己的容器上带 tone-*，
     内部元素统一通过 var(--tone) 取色，避免多处重复写选择器 */
  .tone-ok {
    --tone: var(--el-color-success);
    --tone-bg: var(--el-color-success-light-9);
  }

  .tone-warn {
    --tone: var(--el-color-warning);
    --tone-bg: var(--el-color-warning-light-9);
  }

  .tone-error {
    --tone: var(--el-color-danger);
    --tone-bg: var(--el-color-danger-light-9);
  }

  @media (max-width: 1100px) {
    .hc-load {
      flex: 1 1 100%;
      min-width: 0;
    }

    .hc-body {
      flex-wrap: wrap;
      gap: 16px 24px;
    }

    .hc-divider {
      display: none;
    }
  }

  /* 更窄时指标块整体换到第二行，避免「运行时长」被挤成两行 */
  @media (max-width: 768px) {
    .hc-verdict {
      flex-wrap: wrap;
      gap: 14px;
    }

    .hc-stats {
      flex: 1 1 100%;
      padding-top: 14px;
      padding-left: 0;
      border-top: 1px dashed var(--el-border-color-lighter);
      border-left: none;
    }

    .hc-verdict-label {
      font-size: 22px;
    }

    .hc-stat-value {
      font-size: 19px;

      &.is-text {
        font-size: 15px;
      }
    }
  }
</style>
