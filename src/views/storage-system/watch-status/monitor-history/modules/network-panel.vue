<!-- 网络维度的历史曲线 -->
<!-- 数据来源：调度服务采集的 network.db（主服务只读转成 /monitor/network/*）。 -->
<!-- 时间范围由父页面统一提供，本组件只负责网口选择与三个视图的切换。 -->
<template>
  <div class="network-panel">
    <!-- 顶部状态条 -->
    <div class="stat-row">
      <div class="stat-card">
        <span class="stat-card__label">当前下行</span>
        <span class="stat-card__value">
          {{ current ? formatMbps(current.rx_bps) : '—' }}
          <small v-if="current">{{ current.iface }}</small>
        </span>
      </div>
      <div class="stat-card">
        <span class="stat-card__label">当前上行</span>
        <span class="stat-card__value">
          {{ current ? formatMbps(current.tx_bps) : '—' }}
          <small v-if="current">包速率 {{ current.tx_pps.toFixed(1) }} pps</small>
        </span>
      </div>
      <div class="stat-card">
        <span class="stat-card__label">区间峰值</span>
        <span class="stat-card__value">
          {{ activePoints.length ? formatMbps(peakRx) : '—' }}
          <small v-if="activePoints.length">下行 / 上行 {{ formatMbps(peakTx) }}</small>
        </span>
      </div>
      <div class="stat-card">
        <span class="stat-card__label">最后采样</span>
        <span class="stat-card__value">
          {{ status.last_sample_time || '尚未采集' }}
          <small v-if="status.last_sample_time">
            {{ status.age_seconds }} 秒前 · {{ status.iface_count }} 个网口
          </small>
          <small v-else-if="!status.plan_exists">采集计划不存在</small>
        </span>
      </div>
    </div>

    <ElCard class="chart-card" shadow="never">
      <div class="chart-head">
        <div class="chart-head__text">
          <h3>{{ METRIC_LABEL[metric] }}</h3>
          <p>{{ rangeText }}</p>
        </div>
        <div class="chart-head__actions">
          <ElSelect
            v-model="iface"
            size="small"
            placeholder="选择网口"
            class="iface-select"
            :disabled="!ifaceOptions.length"
            @change="loadHistory"
          >
            <ElOption v-for="name in ifaceOptions" :key="name" :label="name" :value="name" />
          </ElSelect>
          <ElRadioGroup v-model="metric" size="small">
            <ElRadioButton value="bandwidth">带宽</ElRadioButton>
            <ElRadioButton value="pps">包速率</ElRadioButton>
            <ElRadioButton value="errors">错误与丢包</ElRadioButton>
          </ElRadioGroup>
        </div>
      </div>

      <!-- 一开始就没有任何数据：说明原因，而不是给一张空图 -->
      <ElEmpty
        v-if="!ifaceOptions.length && !loading"
        description="网络采集尚未产生数据"
        :image-size="110"
        class="net-empty"
      >
        <p class="net-empty__hint">
          {{ emptyHint }}
        </p>
      </ElEmpty>

      <template v-else>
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
        <!-- 单网口的错误计数大多为 0，断采时提示一句，避免把"没数据"当成"很健康" -->
        <ElAlert
          v-if="status.stale && history.point_count > 0"
          class="chart-alert"
          type="warning"
          :closable="false"
          show-icon
          title="采集可能已中断"
        >
          最后一条数据是 {{ status.age_seconds }} 秒前，超过 {{ status.sample_interval_sec }}
          秒 × 3 的阈值。
        </ElAlert>

        <ArtLineChart
          :data="chartData"
          :x-axis-data="xAxisData"
          :loading="loading"
          :is-empty="activePoints.length === 0"
          :y-axis-unit="yAxisUnit"
          :tool-tip-unit="yAxisUnit"
          :show-legend="true"
          :smooth="false"
          height="420px"
        />
      </template>
    </ElCard>
  </div>
</template>

<script setup lang="ts">
  import ArtLineChart from '@/components/core/charts/art-line-chart/index.vue'
  import {
    fetchNetworkHistory,
    fetchNetworkLatest,
    fetchNetworkStatus
  } from '@/api/monitor-network'
  import {
    formatMbps,
    toMbps,
    type NetworkHistory,
    type NetworkMetricKey,
    type NetworkSample,
    type NetworkStatus
  } from '@/entity/monitor-network'
  import type { LineDataItem } from '@/types/component/chart'

  defineOptions({ name: 'MonitorNetworkPanel' })

  const props = defineProps<{
    /** 查询区间（Unix 毫秒），由父页面的时间筛选统一提供 */
    from: number
    to: number
    /** 每次自增表示父页面要求刷新 */
    refreshKey: number
  }>()

  const METRIC_LABEL: Record<NetworkMetricKey, string> = {
    bandwidth: '上下行带宽',
    pps: '包速率',
    errors: '错误与丢包'
  }

  /** 加载态双向绑定给父页面：刷新按钮在"网络"维度下也要有转圈反馈 */
  const loading = defineModel<boolean>('loading', { default: false })

  const metric = ref<NetworkMetricKey>('bandwidth')
  const iface = ref('')

  /** 每个网口的最新一点：既是首屏大数字，也是网口选择器的数据源 */
  const latest = ref<NetworkSample[]>([])
  const history = ref<NetworkHistory>({
    series: [],
    from: '',
    to: '',
    requested_from: '',
    point_count: 0,
    truncated: false,
    schema_version: 0
  })
  const status = ref<NetworkStatus>({
    db_path: '',
    file_size_bytes: 0,
    schema_version: 0,
    row_count: 0,
    iface_count: 0,
    last_sample_ts: 0,
    last_sample_time: '',
    age_seconds: 0,
    stale: false,
    history_enabled: false,
    plan_exists: false,
    sample_interval_sec: 5,
    keep_days: 7
  })

  const ifaceOptions = computed(() => latest.value.map((item) => item.iface))

  const current = computed(
    () => latest.value.find((item) => item.iface === iface.value) ?? latest.value[0] ?? null
  )

  const activeSeries = computed(
    () => history.value.series.find((item) => item.iface === iface.value) ?? history.value.series[0]
  )

  const activePoints = computed(() => activeSeries.value?.points ?? [])

  /** 区间内单口峰值，用原始字节/秒算完再格式化，避免先取整再比较 */
  const peakRx = computed(() =>
    activePoints.value.reduce((max, p) => (p.rx_bps > max ? p.rx_bps : max), 0)
  )
  const peakTx = computed(() =>
    activePoints.value.reduce((max, p) => (p.tx_bps > max ? p.tx_bps : max), 0)
  )

  const yAxisUnit = computed(() => {
    if (metric.value === 'bandwidth') return 'Mbps'
    if (metric.value === 'pps') return 'pps'
    return '个'
  })

  const xAxisData = computed(() => {
    const points = activePoints.value
    if (!points.length) {
      return []
    }
    const spanMs = points[points.length - 1].ts - points[0].ts
    const withDate = spanMs > 24 * 3600 * 1000
    return points.map((p) => (withDate ? p.time.slice(5, 16) : p.time.slice(11, 19)))
  })

  const chartData = computed<LineDataItem[]>(() => {
    const points = activePoints.value
    if (!points.length) {
      return []
    }
    if (metric.value === 'bandwidth') {
      return [
        { name: '下行', data: points.map((p) => toMbps(p.rx_bps)) },
        { name: '上行', data: points.map((p) => toMbps(p.tx_bps)) }
      ]
    }
    if (metric.value === 'pps') {
      return [
        { name: '下行', data: points.map((p) => p.rx_pps) },
        { name: '上行', data: points.map((p) => p.tx_pps) }
      ]
    }
    return [
      { name: '接收错误', data: points.map((p) => p.rx_err) },
      { name: '发送错误', data: points.map((p) => p.tx_err) },
      { name: '接收丢包', data: points.map((p) => p.rx_drop) },
      { name: '发送丢包', data: points.map((p) => p.tx_drop) }
    ]
  })

  const rangeText = computed(() => {
    if (!history.value.point_count) {
      return '所选时间段内没有采集记录'
    }
    return `${history.value.from} ~ ${history.value.to}`
  })

  const truncatedTitle = computed(() =>
    history.value.point_count === 0 ? '没有采集记录' : '数据量过大，已截断'
  )

  const truncatedHint = computed(() => {
    if (history.value.point_count === 0) {
      return history.value.schema_version === 0
        ? '监控库还不存在，调度服务可能还没开始采集。'
        : '这段时间内没有采样数据。请确认采集处于启用状态，或换一个时间段。'
    }
    return `单次最多返回 10000 行（所有网口合计），当前展示的是其中最近的一段（从 ${history.value.from} 开始）。建议缩小时间范围或只看一个网口。`
  })

  const emptyHint = computed(() => {
    if (!status.value.plan_exists) {
      return '调度服务里没有 network_monitor 计划：请到「监控设置」保存一次采集参数，或确认调度服务已升级到支持 network 采集的版本。'
    }
    if (status.value.last_err) {
      return `采集计划存在但执行失败：${status.value.last_err}`
    }
    return '采集已启用，但还没有写出第一条数据。网口可能全部被过滤（回环 / 容器 veth / docker 网桥），或调度服务与主服务看到的不是同一个 monitor 目录。'
  })

  const loadSummary = async () => {
    try {
      const [statusData, latestData] = await Promise.all([
        fetchNetworkStatus(),
        fetchNetworkLatest()
      ])
      status.value = statusData
      latest.value = latestData
      // 当前选中的网口消失（比如网卡被拔掉）时退回第一个
      if (!latestData.some((item) => item.iface === iface.value)) {
        iface.value = latestData[0]?.iface ?? ''
      }
    } catch {
      // 状态条是辅助信息，失败不影响曲线
    }
  }

  const loadHistory = async () => {
    if (!iface.value) {
      history.value = { ...history.value, series: [], point_count: 0, truncated: false }
      return
    }
    loading.value = true
    try {
      history.value = await fetchNetworkHistory({
        from: props.from,
        to: props.to,
        iface: iface.value
      })
    } catch {
      // http 层已提示错误，这里保证不卡在 loading
    } finally {
      loading.value = false
    }
  }

  const reload = async () => {
    await loadSummary()
    await loadHistory()
  }

  watch(
    () => [props.from, props.to, props.refreshKey],
    () => {
      reload()
    }
  )

  onMounted(() => {
    reload()
  })
</script>

<style lang="scss" scoped>
  .network-panel {
    display: block;
  }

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

    &__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
    }
  }

  .iface-select {
    width: 140px;
  }

  .chart-alert {
    margin-top: 12px;
  }

  .net-empty {
    padding: 40px 0;
  }

  .net-empty__hint {
    max-width: 520px;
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

    .chart-head__actions {
      width: 100%;
    }

    .iface-select {
      width: 100%;
    }
  }
</style>
