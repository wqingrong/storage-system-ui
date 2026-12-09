<!-- 历史监控曲线 -->
<!-- 一个页面装多个监控维度：CPU 已接入（调度服务 cpu.db，主服务只读）， -->
<!-- 其余四个维度的采集链路还没做，进去是明确的"待接入"说明，而不是空图。 -->
<!-- 这里没有"采样粒度"选择器：选时间段就是筛选这段时间里的原始节点，不做聚合。 -->
<template>
  <div class="monitor-history">
    <!-- 页头：维度 tab 贴顶横排，标题在 tab 下方 -->
    <div class="page-head">
      <nav class="dim-tabs" role="tablist" aria-label="监控维度">
        <button
          v-for="item in DIMENSIONS"
          :key="item.key"
          type="button"
          role="tab"
          class="dim-tabs__item"
          :class="{ 'is-active': dimension === item.key }"
          :aria-selected="dimension === item.key"
          @click="switchDimension(item.key)"
        >
          {{ item.label }}
        </button>
      </nav>
      <div class="page-head__text">
        <h2>历史监控曲线</h2>
        <p>{{ subtitle }}</p>
      </div>
    </div>

    <!-- 时间范围：所有维度共用一套筛选，切维度不会重置用户选的时间 -->
    <div class="chart-filter range-bar">
      <ElRadioGroup v-model="rangeHours" @change="handlePreset">
        <ElRadioButton v-for="item in HISTORY_RANGE_OPTIONS" :key="item.value" :value="item.value">
          {{ item.label }}
        </ElRadioButton>
      </ElRadioGroup>

      <div class="filter-right">
        <ElDatePicker
          v-model="customRange"
          type="datetimerange"
          range-separator="至"
          start-placeholder="开始时间"
          end-placeholder="结束时间"
          :shortcuts="dateShortcuts"
          @change="handleCustomRange"
        />
        <ElButton :loading="refreshing" @click="reload">刷新</ElButton>
      </div>
    </div>

    <template v-if="dimension === 'cpu'">
      <!-- 顶部状态条 -->
      <div class="stat-row">
        <div class="stat-card">
          <span class="stat-card__label">当前使用率</span>
          <span class="stat-card__value">
            {{ latest ? `${latest.usage.toFixed(1)}%` : '—' }}
            <small v-if="latest">平均负载 {{ latest.load1.toFixed(2) }}</small>
          </span>
        </div>
        <div class="stat-card">
          <span class="stat-card__label">采集间隔</span>
          <span class="stat-card__value">
            {{ status.sample_interval_sec }} 秒
            <small>{{ status.history_enabled ? '采集中' : '已停止' }}</small>
          </span>
        </div>
        <div class="stat-card">
          <span class="stat-card__label">最后采样</span>
          <span class="stat-card__value">
            {{ status.last_sample_time || '尚未采集' }}
            <small v-if="status.last_sample_time">{{ status.age_seconds }} 秒前</small>
          </span>
        </div>
        <div class="stat-card">
          <span class="stat-card__label">区间节点</span>
          <span class="stat-card__value">
            {{ history.point_count }}
            <small>共 {{ formatCount(status.row_count) }} 条</small>
          </span>
        </div>
      </div>

      <!-- 曲线 -->
      <ElCard class="chart-card" shadow="never">
        <div class="chart-head">
          <div class="chart-head__text">
            <h3>{{ METRIC_LABEL[metric] }}</h3>
            <p>{{ rangeText }}</p>
          </div>
          <ElRadioGroup v-model="metric">
            <ElRadioButton value="usage">使用率</ElRadioButton>
            <ElRadioButton value="detail">分项</ElRadioButton>
            <ElRadioButton value="load">负载</ElRadioButton>
          </ElRadioGroup>
        </div>

        <ElAlert
          v-if="history.truncated"
          class="chart-alert"
          type="warning"
          :closable="false"
          show-icon
          :title="truncatedTitle"
        >
          {{ truncatedHint }}
        </ElAlert>

        <ArtLineChart
          :data="chartData"
          :x-axis-data="xAxisData"
          :loading="loading"
          :is-empty="history.series.length === 0"
          :y-axis-max="yAxisMax"
          :y-axis-unit="yAxisUnit"
          :tool-tip-unit="yAxisUnit"
          :show-legend="metric !== 'usage'"
          :show-area-color="metric === 'usage'"
          :smooth="false"
          height="420px"
        />
      </ElCard>
    </template>

    <!-- 网络：独立组件，时间范围与刷新由本页统一驱动 -->
    <NetworkPanel
      v-else-if="dimension === 'network'"
      v-model:loading="networkLoading"
      :from="activeRange.from"
      :to="activeRange.to"
      :refresh-key="refreshKey"
    />

    <!-- 内存：同上，数据源是调度服务的 memory.db -->
    <MemoryPanel
      v-else-if="dimension === 'memory'"
      v-model:loading="memoryLoading"
      :from="activeRange.from"
      :to="activeRange.to"
      :refresh-key="refreshKey"
    />

    <!-- 未接入维度：说明清楚"为什么没有数据"，并列出后续要采的指标 -->
    <ElCard v-else class="pending-card" shadow="never">
      <ElEmpty :description="`${activeDimension.label}监控数据尚未接入`">
        <div class="pending-metrics">
          <span class="pending-metrics__label">规划指标</span>
          <span v-for="item in activeDimension.metrics" :key="item" class="pending-metrics__item">
            {{ item }}
          </span>
        </div>
        <p class="pending-hint">
          采集链路还没有实现：调度服务里没有对应的 monitor 域，也就没有可读的数据库文件。
          接入后本页会直接出曲线，维度结构不用再改。
        </p>
      </ElEmpty>
    </ElCard>
  </div>
</template>

<script setup lang="ts">
  import ArtLineChart from '@/components/core/charts/art-line-chart/index.vue'
  import NetworkPanel from './modules/network-panel.vue'
  import MemoryPanel from './modules/memory-panel.vue'
  import { fetchCpuHistory, fetchCpuLatest, fetchCpuStatus } from '@/api/monitor-cpu'
  import {
    HISTORY_RANGE_OPTIONS,
    type CpuHistory,
    type CpuSample,
    type CpuStatus
  } from '@/entity/monitor-cpu'
  import type { LineDataItem } from '@/types/component/chart'

  defineOptions({ name: 'MonitorHistory' })

  type MetricKey = 'usage' | 'detail' | 'load'
  type DimensionKey = 'cpu' | 'memory' | 'network' | 'pool' | 'diskio'

  /**
   * 维度顺序固定。
   *
   * metrics 只有"未接入"的维度才用得上（渲染规划指标列表）；
   * 已接入的维度把它留空，避免以后有人照着这个字段以为还没做。
   */
  const DIMENSIONS: {
    key: DimensionKey
    label: string
    metrics: string[]
  }[] = [
    { key: 'cpu', label: 'CPU', metrics: [] },
    { key: 'memory', label: '内存', metrics: [] },
    { key: 'network', label: '网络', metrics: [] },
    {
      key: 'pool',
      label: '存储池空间',
      metrics: ['池容量使用率', '已用/可用', '阈值线']
    },
    {
      key: 'diskio',
      label: '磁盘 IO',
      metrics: ['读/写带宽', 'IOPS', 'await 与利用率']
    }
  ]

  const METRIC_LABEL: Record<MetricKey, string> = {
    usage: 'CPU 使用率',
    detail: 'CPU 分项',
    load: '系统负载'
  }

  const dimension = ref<DimensionKey>('cpu')
  /** CPU 维度的加载态 */
  const loading = ref(false)
  /** 网络维度自己的加载态（子组件双向绑定回来），用于顶部刷新按钮 */
  const networkLoading = ref(false)
  /** 内存维度自己的加载态，同上 */
  const memoryLoading = ref(false)
  const metric = ref<MetricKey>('usage')
  const rangeHours = ref(12)
  const customRange = ref<[Date, Date] | null>(null)
  /** 每次点"刷新"自增，子面板据此重新拉数（它们有自己的数据源） */
  const refreshKey = ref(0)

  /**
   * 刷新按钮的加载态。
   *
   * 必须跟着当前维度走：子面板维度下 CPU 的 loading 永远是 false，
   * 只绑它的话点刷新按钮不会有任何反馈。
   */
  const refreshing = computed(() => {
    switch (dimension.value) {
      case 'cpu':
        return loading.value
      case 'network':
        return networkLoading.value
      case 'memory':
        return memoryLoading.value
      default:
        return false
    }
  })

  /**
   * 默认区间的"现在"锚点。
   *
   * 不在 computed 里直接调 Date.now()：computed 只在依赖变化时重算，
   * 页面开着一小时后切到网络维度，会拿着一个小时前的 to 去查。
   */
  const rangeAnchor = ref(Date.now())

  /**
   * 当前查询区间。
   *
   * 只在这里算一次：CPU 与网络必须查同一段时间，否则用户切维度会看到
   * 两条长度不同的曲线，还会怀疑是不是有一边掉数据了。
   */
  const activeRange = computed(() => {
    if (customRange.value) {
      return { from: customRange.value[0].getTime(), to: customRange.value[1].getTime() }
    }
    const to = rangeAnchor.value
    return { from: to - rangeHours.value * 3600 * 1000, to }
  })

  const history = ref<CpuHistory>({
    series: [],
    from: '',
    to: '',
    requested_from: '',
    point_count: 0,
    truncated: false,
    schema_version: 0
  })

  const latest = ref<CpuSample | null>(null)

  const status = ref<CpuStatus>({
    db_path: '',
    file_size_bytes: 0,
    schema_version: 0,
    row_count: 0,
    last_sample_ts: 0,
    last_sample_time: '',
    age_seconds: 0,
    stale: false,
    history_enabled: false,
    plan_exists: false,
    sample_interval_sec: 5,
    keep_days: 7
  })

  const activeDimension = computed(
    () => DIMENSIONS.find((item) => item.key === dimension.value) ?? DIMENSIONS[0]
  )

  /** 副标题只讲与维度无关的共性事实，避免切维度时文案自相矛盾 */
  const subtitle = computed(() => {
    if (dimension.value === 'cpu') {
      return `采集间隔 ${status.value.sample_interval_sec} 秒，保留 ${status.value.keep_days} 天 · 选时间段即筛选这段时间里的原始节点，不做聚合`
    }
    if (dimension.value === 'network') {
      return '按网口分口统计上下行流量，回环与容器网口已过滤 · 选时间段即筛选原始节点，不做聚合'
    }
    if (dimension.value === 'memory') {
      return '取自 /proc/meminfo 快照，使用率为 free 口径（不含可回收缓存） · 选时间段即筛选原始节点，不做聚合'
    }
    return '选时间段即筛选原始节点，不做聚合；未接入的维度只展示规划指标'
  })

  /** 百分比类指标固定 0~100，避免 3% 的波动被画成满屏起伏 */
  const yAxisMax = computed(() => (metric.value === 'load' ? undefined : 100))
  const yAxisUnit = computed(() => (metric.value === 'load' ? '' : '%'))

  /** X 轴只显示到秒；跨度超过一天时补上日期，否则同一天的时间会重复 */
  const xAxisData = computed(() => {
    const points = history.value.series
    if (!points.length) {
      return []
    }
    const spanMs = points[points.length - 1].ts - points[0].ts
    const withDate = spanMs > 24 * 3600 * 1000
    return points.map((p) => (withDate ? p.time.slice(5, 16) : p.time.slice(11, 19)))
  })

  /**
   * 图表数据。
   *
   * 每个点就是一次采样，不做平滑也不做聚合：曲线上的尖峰是真实尖峰，
   * 回看历史时最想找的恰好就是它。
   */
  const chartData = computed<LineDataItem[]>(() => {
    const points = history.value.series
    if (!points.length) {
      return []
    }
    if (metric.value === 'usage') {
      return [{ name: '使用率', data: points.map((p) => p.usage) }]
    }
    if (metric.value === 'detail') {
      return [
        { name: '用户态', data: points.map((p) => p.usr) },
        { name: '内核态', data: points.map((p) => p.sys) },
        { name: '等 IO', data: points.map((p) => p.iowait) },
        { name: '被抢占', data: points.map((p) => p.steal) }
      ]
    }
    return [
      { name: '1 分钟', data: points.map((p) => p.load1) },
      { name: '5 分钟', data: points.map((p) => p.load5) },
      { name: '15 分钟', data: points.map((p) => p.load15) }
    ]
  })

  const rangeText = computed(() => {
    if (!history.value.point_count) {
      return '所选时间段内没有采集记录'
    }
    return `${history.value.from} ~ ${history.value.to}`
  })

  /** truncated 有两种含义，靠 point_count 区分 */
  const truncatedTitle = computed(() =>
    history.value.point_count === 0 ? '没有采集记录' : '数据量过大，已截断'
  )

  const truncatedHint = computed(() => {
    if (history.value.point_count === 0) {
      return history.value.schema_version === 0
        ? '监控库还不存在，调度服务可能还没开始采集。'
        : '这段时间内没有采样数据。请确认采集处于启用状态，或换一个时间段。'
    }
    return `单次最多返回 10000 个节点，当前展示的是其中最近的一段（从 ${history.value.from} 开始）。建议缩小时间范围。`
  })

  const dateShortcuts = [
    {
      text: '最近 1 小时',
      value: () => [new Date(Date.now() - 3600 * 1000), new Date()]
    },
    {
      text: '最近 6 小时',
      value: () => [new Date(Date.now() - 6 * 3600 * 1000), new Date()]
    },
    {
      text: '最近 24 小时',
      value: () => [new Date(Date.now() - 24 * 3600 * 1000), new Date()]
    }
  ]

  const formatCount = (n: number) => {
    if (!n) {
      return '0'
    }
    return n >= 10000 ? `${(n / 10000).toFixed(1)} 万` : String(n)
  }

  /**
   * 拉取曲线。
   *
   * 传 from/to（Unix 毫秒）而不是 step：后端只做 WHERE 过滤，
   * 有几百个点就返回几百个，有八千个就返回八千个。
   */
  const loadHistory = async () => {
    loading.value = true
    try {
      history.value = await fetchCpuHistory({ ...activeRange.value })
    } catch {
      // http 层已提示错误，这里保证不卡在 loading
    } finally {
      loading.value = false
    }
  }

  const loadSummary = async () => {
    try {
      const [statusData, latestData] = await Promise.all([fetchCpuStatus(), fetchCpuLatest()])
      status.value = statusData
      latest.value = latestData
    } catch {
      // 顶部状态条是辅助信息，失败不影响曲线
    }
  }

  /**
   * 只刷新当前维度。
   *
   * 刷新按钮、时间筛选、切换维度都走这里：CPU 打自己的接口，网络 / 内存靠 refreshKey
   * 通知子组件重拉，未接入的维度没有数据源，一个请求都不发。
   */
  const refreshCurrent = () => {
    if (dimension.value === 'cpu') {
      loadHistory()
      loadSummary()
      return
    }
    if (dimension.value === 'network' || dimension.value === 'memory') {
      // 子面板自己有加载态与数据源，用 key 通知它重拉，避免父页面再维护一份状态
      refreshKey.value += 1
    }
  }

  /** 刷新按钮：重新取"现在"，否则点一次刷新还是查上次的时间窗口 */
  const reload = () => {
    rangeAnchor.value = Date.now()
    refreshCurrent()
  }

  const handlePreset = () => {
    // 选了预设范围就把自定义清掉，避免两个条件同时生效
    customRange.value = null
    rangeAnchor.value = Date.now()
    refreshCurrent()
  }

  const handleCustomRange = (value: [Date, Date] | null) => {
    if (!value) {
      return
    }
    // 自定义范围必须以它为准：否则预设的 rangeHours 会把请求区间又拉回去
    refreshCurrent()
  }

  /** 切维度：重新取"现在"，再按新维度拉数（网络组件挂载时会自己拉一次） */
  const handleDimensionChange = () => {
    // 否则网络组件会拿着上次选择时的时间窗口去查
    rangeAnchor.value = Date.now()
    refreshCurrent()
  }

  /** 下划线 tab 没有 v-model，点击时自己判断是否真的切换了维度 */
  const switchDimension = (key: DimensionKey) => {
    if (dimension.value === key) {
      return
    }
    dimension.value = key
    handleDimensionChange()
  }

  onMounted(() => {
    reload()
  })
</script>

<style lang="scss" scoped>
  .monitor-history {
    padding-bottom: 20px;
  }

  // ---------- 页头 ----------
  // 竖向排列：tab 条贴顶（底线贯穿整行），标题与说明在下方
  .page-head {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-bottom: 16px;

    &__text {
      h2 {
        font-size: 20px;
        font-weight: 600;
        color: var(--art-text-gray-900);
      }

      p {
        margin-top: 6px;
        font-size: 13px;
        color: var(--art-gray-500);
      }
    }
  }

  // ---------- 维度 tab（下划线样式，选中态靠底部横线标识） ----------
  .dim-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    border-bottom: 1px solid var(--art-border-color);

    &__item {
      position: relative;
      padding: 4px 14px 12px;
      font-family: inherit;
      font-size: 14px;
      color: var(--art-gray-600);
      cursor: pointer;
      background-color: transparent;
      border: none;
      transition: color 0.25s;

      // 首项去掉左内边距：tab 文字与下方标题左对齐
      &:first-child {
        padding-left: 0;

        &::after {
          left: 0;
        }
      }

      // 下划线做成伪元素而不是 border：不会因 hover 时出现而挤动文字
      &::after {
        position: absolute;
        right: 14px;
        bottom: -1px;
        left: 14px;
        height: 2px;
        content: '';
        background-color: transparent;
        border-radius: 1px;
        transition: background-color 0.25s;
      }

      &:hover {
        color: rgb(var(--art-primary));
      }

      &.is-active {
        font-weight: 500;
        color: rgb(var(--art-primary));

        &::after {
          background-color: rgb(var(--art-primary));
        }
      }
    }
  }

  // ---------- 顶部状态条 ----------
  .stat-row {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 16px;
    margin-bottom: 16px;
  }

  .stat-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 16px 18px;
    background-color: var(--art-main-bg-color);
    border: 1px solid var(--art-card-border);
    border-radius: calc(var(--custom-radius) + 2px);

    &__label {
      font-size: 13px;
      color: var(--art-gray-600);
    }

    &__value {
      font-size: 20px;
      font-weight: 600;
      line-height: 1.2;
      color: var(--art-text-gray-900);

      small {
        margin-left: 8px;
        font-size: 12px;
        font-weight: 400;
        color: var(--art-gray-500);
      }
    }
  }

  // ---------- 图表 ----------
  .chart-card {
    border: 1px solid var(--art-card-border);
    border-radius: calc(var(--custom-radius) + 4px);
    box-shadow: none;

    :deep(.el-card__body) {
      padding: 20px;
    }
  }

  .chart-head {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    align-items: flex-start;
    justify-content: space-between;
    margin-bottom: 12px;

    &__text {
      h3 {
        font-size: 16px;
        font-weight: 600;
        color: var(--art-text-gray-900);
      }

      p {
        margin-top: 6px;
        font-size: 12px;
        color: var(--art-gray-500);
      }
    }
  }

  .chart-filter {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    margin: 16px 0 8px;

    /*
      时间范围与右侧日期/刷新统一 34px 高、6px 圆角，与告警中心筛选条同一口径。
      原来用 size="small"（24px）一排看着又扁又碎；按钮走 Element Plus 默认次要样式，
      主色按钮由各页自己按需加 type="primary"。
    */
    :deep(.el-button) {
      height: 34px;
      padding: 0 16px;
      font-size: 13.5px;
      border-radius: 6px;
    }

    :deep(.el-range-editor.el-input__wrapper),
    :deep(.el-input__wrapper) {
      height: 34px;
      min-height: 34px;
      padding: 0 11px;
      font-size: 13.5px;
      border-radius: 6px;
    }

    /* 范围选择器内部两个输入框不会自动跟着外壳变高，要单独抬 */
    :deep(.el-range-input),
    :deep(.el-range-separator) {
      height: 30px;
      font-size: 13.5px;
      line-height: 30px;
    }

    :deep(.el-input__wrapper.is-focus),
    :deep(.el-range-editor.el-input__wrapper.is-focus) {
      box-shadow: 0 0 0 1px rgb(var(--art-primary)) inset;
    }
  }

  /*
    分段按钮（时间范围 / 指标切换）同高。
    写在页面根上，内存、网络等维度面板里的 radio 也在范围内，一处改全页生效。
  */
  :deep(.el-radio-button__inner) {
    display: inline-flex;
    align-items: center;
    height: 34px;
    padding: 0 16px;
    font-size: 13.5px;
  }

  /* 网口这类下拉也要跟分段按钮齐平（子面板里的 ElSelect） */
  :deep(.el-select__wrapper) {
    min-height: 34px;
    font-size: 13.5px;
    border-radius: 6px;
  }

  .filter-right {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
  }

  .chart-alert {
    margin-bottom: 8px;
  }

  // ---------- 待接入维度 ----------
  .pending-card {
    border: 1px solid var(--art-card-border);
    border-radius: calc(var(--custom-radius) + 4px);
    box-shadow: none;

    :deep(.el-card__body) {
      padding: 56px 20px;
    }
  }

  .pending-metrics {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    justify-content: center;
    margin-bottom: 12px;

    &__label {
      font-size: 12px;
      color: var(--art-gray-500);
    }

    &__item {
      padding: 3px 10px;
      font-size: 12px;
      color: var(--art-gray-700);
      background-color: var(--art-gray-100);
      border-radius: 10px;
    }
  }

  .pending-hint {
    max-width: 460px;
    margin: 0 auto;
    font-size: 12px;
    line-height: 1.7;
    color: var(--art-gray-500);
  }

  @media (width <= 1200px) {
    .stat-row {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (width <= 640px) {
    .stat-row {
      grid-template-columns: minmax(0, 1fr);
    }

    .chart-filter {
      flex-direction: column;
      align-items: stretch;
    }
  }
</style>
