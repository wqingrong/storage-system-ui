<!-- 进程列表：按 CPU / 内存排序取占用最高的 N 个进程 -->
<!-- 数据来自 `GET /monitor/getSystemProgress`，后端执行 ps aux 排好序后只回传前 N 条 -->
<template>
  <div class="process-panel">
    <div class="table-filter-bar">
      <div class="filter-left">
        <span class="filter-label">排序字段</span>
        <ElSelect
          v-model="sortField"
          size="small"
          class="filter-select"
          @change="handleFilterChange"
        >
          <ElOption label="CPU 利用率" value="cpu" />
          <ElOption label="内存利用率" value="memory" />
        </ElSelect>
        <span class="filter-label">显示条数</span>
        <ElSelect
          v-model="pageSize"
          size="small"
          class="filter-select is-narrow"
          @change="handleFilterChange"
        >
          <ElOption v-for="size in PAGE_SIZES" :key="size" :label="String(size)" :value="size" />
        </ElSelect>
      </div>
      <span class="filter-hint">每 5 秒自动刷新</span>
    </div>

    <ArtTable
      row-key="pid"
      :show-table-header="false"
      :loading="loading"
      :data="rows"
      :columns="columns"
      empty-text="暂无进程数据"
    />
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref, watch } from 'vue'
  import { useTable } from '@/composables/useTable'
  import { fetchGetSystemProgress } from '@/api/monitor-manager'

  defineOptions({ name: 'ProcessPanel' })

  const props = withDefaults(defineProps<{ active?: boolean }>(), { active: true })
  const emit = defineEmits<{
    /** 条数变化，父级用于 tab 徽标 */
    (e: 'count', total: number): void
    /** 一轮请求结束，父级用于显示"更新于" */
    (e: 'updated', time: string): void
  }>()

  const PAGE_SIZES = [10, 20, 50, 100]

  const sortField = ref<'cpu' | 'memory'>('cpu')
  const pageSize = ref(20)

  const {
    data: tableData,
    columns,
    loading,
    searchParams,
    fetchData
  } = useTable({
    core: {
      apiFn: fetchGetSystemProgress,
      // 首屏由下面的 active watcher 触发，避免挂载时请求两次
      immediate: false,
      apiParams: {
        sort_field: sortField.value,
        head_size: pageSize.value
      },
      columnsFactory: () => [
        { type: 'index', width: 60, label: '序号' },
        { prop: 'pid', label: '进程 ID', width: 110 },
        { prop: 'user', label: '用户', width: 110 },
        { prop: 'cpu_ratio', label: 'CPU 利用率', width: 130 },
        { prop: 'memory_ratio', label: '内存利用率', width: 130 },
        { prop: 'memory_usage', label: '使用内存', width: 120 },
        { prop: 'progress_cmd', label: '进程', minWidth: 360, showOverflowTooltip: true }
      ]
    }
  })

  /** 接口返回 any，这里收窄成表格能吃的行类型 */
  const rows = computed(() => tableData.value as Record<string, any>[])

  watch(rows, (list) => emit('count', list.length), { immediate: true })

  /** 拉一次数据；父级的刷新按钮与轮询都走这里 */
  const load = async () => {
    try {
      await fetchData()
    } finally {
      emit('updated', new Date().toLocaleTimeString('zh-CN', { hour12: false }))
    }
  }

  const handleFilterChange = () => {
    searchParams.sort_field = sortField.value
    searchParams.head_size = pageSize.value
    load()
  }

  // ---------- 轮询：只在本 tab 显示时跑 ----------
  let timer: number | null = null

  const startPolling = () => {
    if (timer) return
    timer = window.setInterval(load, 5000)
  }

  const stopPolling = () => {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  watch(
    () => props.active,
    (active) => {
      if (active) {
        load()
        startPolling()
      } else {
        stopPolling()
      }
    },
    { immediate: true }
  )

  onBeforeUnmount(stopPolling)

  defineExpose({ refresh: load })
</script>

<style lang="scss" scoped>
  // 表格占满面板剩余高度，超出部分在表格内部滚动
  :deep(.art-table) {
    flex: 1;
    min-height: 0;
  }

  .table-filter-bar {
    display: flex;
    gap: 24px;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 12px;
    margin-bottom: 14px;
    border-bottom: 1px solid var(--art-border-color);
  }

  .filter-left {
    display: flex;
    gap: 10px;
    align-items: center;
  }

  .filter-label {
    font-size: 13px;
    color: var(--art-gray-600);

    &:not(:first-child) {
      margin-left: 10px;
    }
  }

  .filter-select {
    width: 130px;

    &.is-narrow {
      width: 92px;
    }
  }

  .filter-hint {
    font-size: 12px;
    color: var(--art-gray-500);
  }
</style>
