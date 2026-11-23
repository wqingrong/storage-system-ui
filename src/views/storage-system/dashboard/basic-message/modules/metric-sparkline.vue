<!--
  极简曲线（sparkline）：无坐标轴、无图例，只表达趋势。
  首页状态卡右侧的 CPU / 内存 / 网络三行共用，数据由父组件按轮询累积后传入。
-->
<template>
  <div ref="chartRef" class="metric-sparkline" :style="{ height: `${height}px` }"></div>
</template>

<script setup lang="ts">
  import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { echarts, graphic, type EChartsOption } from '@/utils/echarts'
  import { hexToRgba } from '@/utils/ui'

  defineOptions({ name: 'MetricSparkline' })

  const props = withDefaults(
    defineProps<{
      /** 采样点，按时间正序 */
      data: number[]
      /** 曲线颜色，必须给 hex：canvas 不认 CSS 变量 */
      color: string
      /**
       * y 轴上界的下限。数据整体很小时（如空闲 CPU 0.3%），
       * 若完全按峰值缩放，噪声会被放大成大起大落，这里用下限压住。
       */
      minMax?: number
      height?: number
    }>(),
    { minMax: 1, height: 30 }
  )

  const chartRef = ref<HTMLElement>()
  let chart: echarts.ECharts | null = null
  let observer: ResizeObserver | null = null

  const buildOption = (): EChartsOption => {
    // 只有一个点时 echarts 画不出线，补一个 0 让曲线从左下角起笔
    const data = props.data.length > 1 ? props.data : [0, ...(props.data.length ? props.data : [0])]
    const peak = Math.max(...data)

    return {
      // 每次都重放动画会让曲线一直处于「流动」状态，趋势反而看不清
      animation: false,
      grid: { left: 0, right: 0, top: 2, bottom: 2 },
      xAxis: {
        type: 'category',
        show: false,
        boundaryGap: false,
        data: data.map((_, index) => index)
      },
      yAxis: { type: 'value', show: false, min: 0, max: Math.max(peak * 1.25, props.minMax) },
      tooltip: { show: false },
      series: [
        {
          type: 'line',
          data,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1.6, color: props.color },
          areaStyle: {
            color: new graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: hexToRgba(props.color, 0.28).rgba },
              { offset: 1, color: hexToRgba(props.color, 0.02).rgba }
            ])
          }
        }
      ]
    }
  }

  const render = () => {
    if (!chart) return
    // notMerge=true：y 轴上界随数据变化，必须整体替换配置
    chart.setOption(buildOption(), true)
  }

  onMounted(() => {
    if (!chartRef.value) return
    chart = echarts.init(chartRef.value)
    render()
    // 卡片宽度随窗口/侧边栏变化，用 ResizeObserver 跟着重绘
    observer = new ResizeObserver(() => chart?.resize())
    observer.observe(chartRef.value)
  })

  watch(() => [props.data, props.color, props.minMax, props.height], render, { deep: true })

  onBeforeUnmount(() => {
    observer?.disconnect()
    observer = null
    chart?.dispose()
    chart = null
  })
</script>

<style lang="scss" scoped>
  .metric-sparkline {
    width: 100%;
    min-width: 0;
  }
</style>
