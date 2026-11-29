<!-- 内存维度的历史曲线 -->
<!-- 数据来源：调度服务采集的 memory.db（主服务只读转成 /monitor/memory/*）。 -->
<!-- 时间范围与刷新由父页面统一驱动，本组件只负责视图切换与展示。 -->
<template>
  <div class="memory-panel">
    <!-- 顶部状态条 -->
    <div class="stat-row">
      <div class="stat-card">
        <span class="stat-card__label">当前使用率</span>
        <span class="stat-card__value">
          {{ latest ? `${latest.usage_pct.toFixed(1)}%` : '—' }}
          <small v-if="latest">
            {{ formatBytes(latest.used_bytes) }} / {{ formatBytes(latest.total_bytes) }}
          </small>
        </span>
      </div>
      <div class="stat-card">
        <span class="stat-card__label">可用内存</span>
        <span class="stat-card__value">
          {{ latest ? formatBytes(latest.available_bytes) : '—' }}
          <small v-if="latest">完全空闲 {{ formatBytes(latest.free_bytes) }}</small>
        </span>
      </div>
      <div class="stat-card">
        <span class="stat-card__label">Swap 使用</span>
        <span class="stat-card__value">
          {{ swapEnabled && latest ? `${latest.swap_usage_pct.toFixed(1)}%` : '未启用' }}
          <small v-if="swapEnabled && latest">
            {{ formatBytes(latest.swap_used_bytes) }} / {{ formatBytes(latest.swap_total_bytes) }}
          </small>
          <small v-else-if="latest">未划分交换分区</small>
        </span>
      </div>
      <div class="stat-card">
        <span class="stat-card__label">最后采样</span>
        <span class="stat-card__value">
          {{ status.last_sample_time || '尚未采集' }}
          <small v-if="status.last_sample_time">
            {{ status.age_seconds }} 秒前 · 共 {{ formatCount(status.row_count) }} 条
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
        <ElRadioGroup v-model="metric" size="small">
          <ElRadioButton v-for="item in METRICS" :key="item.key" :value="item.key">
            {{ item.label }}
          </ElRadioButton>
        </ElRadioGroup>
      </div>

      <!-- 一开始就没有任何数据：说明原因，而不是给一张空图 -->
      <ElEmpty
        v-if="!history.series.length && !loading"
        description="内存采集尚未产生数据"
        :image-size="110"
        class="mem-empty"
      >
        <p class="mem-empty__hint">
          {{ emptyHint }}
        </p>
      </ElEmpty>

      <!-- 这台机器没开 swap：给明确说明，不要画一条恒为 0 的线 -->
      <ElEmpty
        v-else-if="metric === 'swap' && !swapEnabled"
        description="该机器未启用 Swap"
        :image-size="100"
        class="mem-empty"
      >
        <p class="mem-empty__hint">
          /proc/meminfo 里 SwapTotal 为
          0，没有交换分区可展示。切到其它视图可以看内存本身的使用情况。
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
          :is-empty="false"
          :y-axis-max="yAxisMax"
          :y-axis-unit="yAxisUnit"
          :tool-tip-unit="yAxisUnit"
          :show-legend="metric === 'capacity' || metric === 'cache'"
          :show-area-color="metric === 'usage' || metric === 'swap'"
          :smooth="false"
          height="420px"
        />
      </template>
    </ElCard>
  </div>
</template>

<script setup lang="ts">
  import ArtLineChart from '@/components/core/charts/art-line-chart/index.vue'
  import { fetchMemoryHistory, fetchMemoryLatest, fetchMemoryStatus } from '@/api/monitor-memory'
  import {
    formatBytes,
    toGB,
    type MemoryHistory,
    type MemoryMetricKey,
    type MemorySample,
    type MemoryStatus
  } from '@/entity/monitor-memory'
  import type { LineDataItem } from '@/types/component/chart'

  defineOptions({ name: 'MonitorMemoryPanel' })

  const props = defineProps<{
    /** 查询区间（Unix 毫秒），由父页面的时间筛选统一提供 */
    from: number
    to: number
    /** 每次自增表示父页面要求刷新 */
    refreshKey: number
  }>()

  /** 加载态双向绑定给父页面：刷新按钮在"内存"维度下也要有转圈反馈 */
  const loading = defineModel<boolean>('loading', { default: false })

  const METRIC_LABEL: Record<MemoryMetricKey, string> = {
    usage: '内存使用率',
    capacity: '已用 / 可用 / 空闲',
    cache: '缓存与缓冲',
    swap: 'Swap 使用率'
  }

  /** 顺序与页头维度里的"规划指标"一致，不做增删 */
  const METRICS: { key: MemoryMetricKey; label: string }[] = [
    { key: 'usage', label: '使用率' },
    { key: 'capacity', label: '容量' },
    { key: 'cache', label: '缓存' },
    { key: 'swap', label: 'Swap' }
  ]

  const metric = ref<MemoryMetricKey>('usage')

  const history = ref<MemoryHistory>({
    series: [],
    from: '',
    to: '',
    requested_from: '',
    point_count: 0,
    truncated: false,
    schema_version: 0
  })
  const latest = ref<MemorySample | null>(null)
  const status = ref<MemoryStatus>({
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

  /** 有没有 swap：决定 Swap 视图是画曲线还是给说明 */
  const swapEnabled = computed(() => {
    const total = latest.value?.swap_total_bytes ?? 0
    return total > 0
  })

  const yAxisUnit = computed(() =>
    metric.value === 'capacity' || metric.value === 'cache' ? 'GB' : '%'
  )
  /** 百分比类指标固定 0~100，避免 3% 的波动被画成满屏起伏 */
  const yAxisMax = computed(() => (yAxisUnit.value === '%' ? 100 : undefined))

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
   * 每个点就是一次采样，不做平滑也不做聚合：曲线上的尖峰是真实尖峰。
   * 容量类指标统一换算成 GiB 再画，否则 byte 量级下 Y 轴会出现 17179869184 这种刻度。
   */
  const chartData = computed<LineDataItem[]>(() => {
    const points = history.value.series
    if (!points.length) {
      return []
    }
    switch (metric.value) {
      case 'capacity':
        return [
          { name: '已用', data: points.map((p) => toGB(p.used_bytes)) },
          { name: '可用', data: points.map((p) => toGB(p.available_bytes)) },
          { name: '空闲', data: points.map((p) => toGB(p.free_bytes)) }
        ]
      case 'cache':
        return [
          { name: 'Cached', data: points.map((p) => toGB(p.cached_bytes)) },
          { name: 'Buffers', data: points.map((p) => toGB(p.buffers_bytes)) }
        ]
      case 'swap':
        return [{ name: 'Swap 使用率', data: points.map((p) => p.swap_usage_pct) }]
      default:
        return [{ name: '使用率', data: points.map((p) => p.usage_pct) }]
    }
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
    return `单次最多返回 10000 个点，当前展示的是其中最近的一段（从 ${history.value.from} 开始）。建议缩小时间范围。`
  })

  const emptyHint = computed(() => {
    if (!status.value.plan_exists) {
      return '调度服务里没有 memory_monitor 计划：请到「监控设置」保存一次采集参数，或确认调度服务已升级到支持内存采集的版本。'
    }
    if (status.value.last_err) {
      return `采集计划存在但执行失败：${status.value.last_err}`
    }
    return '采集已启用，但还没有写出第一条数据。可能是 /proc/meminfo 不可读，或调度服务与主服务看到的不是同一个 monitor 目录。'
  })

  const formatCount = (n: number) => {
    if (!n) {
      return '0'
    }
    return n >= 10000 ? `${(n / 10000).toFixed(1)} 万` : String(n)
  }

  const loadSummary = async () => {
    try {
      const [statusData, latestData] = await Promise.all([fetchMemoryStatus(), fetchMemoryLatest()])
      status.value = statusData
      latest.value = latestData
    } catch {
      // 状态条是辅助信息，失败不影响曲线
    }
  }

  const loadHistory = async () => {
    loading.value = true
    try {
      history.value = await fetchMemoryHistory({ from: props.from, to: props.to })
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
  .memory-panel {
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

  .chart-alert {
    margin-bottom: 8px;
  }

  .mem-empty {
    padding: 40px 0;
  }

  .mem-empty__hint {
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

    .chart-head {
      flex-direction: column;
      align-items: stretch;
    }
  }
</style>
