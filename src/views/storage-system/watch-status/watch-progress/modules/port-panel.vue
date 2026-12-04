<!-- 端口占用：监听 + 已建立连接 -->
<!-- 数据来自 `GET /monitor/getSystemPorts`，后端执行一次 ss 并归一状态； -->
<!-- 协议族 / 状态筛选与关键字搜索都在前端完成，接口只负责采集与排序。 -->
<template>
  <div class="port-panel">
    <div class="table-filter-bar">
      <div class="filter-left">
        <ElRadioGroup v-model="stateFilter" size="small">
          <ElRadioButton value="all">全部 {{ view.total }}</ElRadioButton>
          <ElRadioButton value="listen">监听 {{ view.listening }}</ElRadioButton>
          <ElRadioButton value="established">已连接 {{ view.established }}</ElRadioButton>
        </ElRadioGroup>

        <ElSelect v-model="protoFilter" size="small" class="proto-select">
          <ElOption label="全部协议" value="all" />
          <ElOption label="TCP" value="tcp" />
          <ElOption label="UDP" value="udp" />
        </ElSelect>

        <span v-if="view.truncated" class="filter-hint">仅显示前 {{ MAX_ROWS }} 条</span>
      </div>

      <ElInput
        v-model="keyword"
        size="small"
        clearable
        class="search-input"
        placeholder="搜索端口 / 进程 / 服务 / IP"
        :prefix-icon="Search"
      />
    </div>

    <ElAlert
      v-if="loadError"
      type="warning"
      :closable="false"
      show-icon
      class="port-alert"
      :title="loadError"
    />

    <ArtTable
      row-key="rowKey"
      :show-table-header="false"
      :loading="loading"
      :data="rows"
      :columns="columns"
      empty-text="没有匹配的端口记录"
    >
      <template #proto="{ row }">
        <span class="proto-cell">
          <span class="proto-cell__net">{{ row.proto.toUpperCase() }}</span>
          <span class="family-chip" :class="`is-${row.family}`">{{ familyLabel(row.family) }}</span>
        </span>
      </template>

      <template #local_addr="{ row }">
        <span class="mono">{{ row.local_addr }}</span>
      </template>

      <template #local_port="{ row }">
        <span class="mono port-num">{{ row.local_port }}</span>
      </template>

      <template #peer_addr="{ row }">
        <span class="mono" :class="{ 'is-empty': !row.peer_addr }">{{ row.peer_addr || '—' }}</span>
      </template>

      <template #state="{ row }">
        <ElTag :type="row.state === 'LISTEN' ? 'primary' : 'success'" size="small" effect="light">
          {{ row.state === 'LISTEN' ? '监听中' : '已连接' }}
        </ElTag>
      </template>

      <template #pid="{ row }">
        <span class="mono" :class="{ 'is-empty': !row.pid }">{{ row.pid || '—' }}</span>
      </template>

      <template #process="{ row }">
        <span class="mono" :class="{ 'is-empty': !row.process }">{{ row.process || '—' }}</span>
      </template>

      <template #service="{ row }">
        <span class="mono" :class="{ 'is-empty': !row.service }">{{ row.service || '—' }}</span>
      </template>
    </ArtTable>
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref, watch } from 'vue'
  import { Search } from '@element-plus/icons-vue'
  import { fetchGetSystemPorts } from '@/api/monitor-manager'
  import type { ColumnOption } from '@/types'
  import type { PortFamily, PortRecord, PortStateFilter, PortView } from '@/entity/monitor-port'

  /** 行数据 = 接口记录 + 前端拼的稳定 key（同一端口可能有多条记录，不能只用端口号） */
  type PortRow = PortRecord & { rowKey: string }

  const buildRowKey = (item: PortRecord) =>
    [item.proto, item.local_addr, item.local_port, item.peer_addr, item.pid].join('|')

  defineOptions({ name: 'PortPanel' })

  const props = withDefaults(defineProps<{ active?: boolean }>(), { active: true })
  const emit = defineEmits<{
    (e: 'count', total: number): void
    (e: 'updated', time: string): void
  }>()

  /** 与后端 maxPortRecords 保持一致 */
  const MAX_ROWS = 1000

  const FAMILY_LABEL: Record<PortFamily, string> = {
    ipv4: 'IPv4',
    ipv6: 'IPv6',
    any: 'IPv4/6'
  }

  const familyLabel = (family: PortFamily) => FAMILY_LABEL[family] ?? String(family)

  const columns: ColumnOption<PortRow>[] = [
    { prop: 'proto', label: '协议', width: 130, useSlot: true },
    { prop: 'local_addr', label: '本地地址', minWidth: 150, useSlot: true },
    { prop: 'local_port', label: '端口', width: 90, useSlot: true },
    { prop: 'peer_addr', label: '远端地址', minWidth: 170, useSlot: true },
    { prop: 'state', label: '状态', width: 100, useSlot: true },
    { prop: 'pid', label: 'PID', width: 100, useSlot: true },
    { prop: 'process', label: '进程', minWidth: 150, useSlot: true },
    { prop: 'service', label: '所属服务', minWidth: 220, useSlot: true }
  ]

  const records = ref<PortRow[]>([])
  const view = ref<PortView>({
    records: [],
    total: 0,
    listening: 0,
    established: 0,
    truncated: false,
    current_time: ''
  })
  const loading = ref(false)
  const loadError = ref('')

  // ---------- 筛选（纯前端，数据量最多 1000 条） ----------
  const stateFilter = ref<PortStateFilter>('all')
  const protoFilter = ref<'all' | 'tcp' | 'udp'>('all')
  const keyword = ref('')

  const rows = computed(() => {
    const kw = keyword.value.trim().toLowerCase()
    return records.value.filter((item) => {
      if (stateFilter.value === 'listen' && item.state !== 'LISTEN') return false
      if (stateFilter.value === 'established' && item.state !== 'ESTABLISHED') return false
      if (protoFilter.value !== 'all' && item.proto !== protoFilter.value) return false
      if (!kw) return true
      return [
        item.local_port,
        item.process,
        item.service,
        item.local_addr,
        item.peer_addr,
        item.pid
      ]
        .join(' ')
        .toLowerCase()
        .includes(kw)
    })
  })

  const load = async () => {
    loading.value = true
    try {
      const res = await fetchGetSystemPorts()
      view.value = res
      records.value = res.records.map((item) => ({ ...item, rowKey: buildRowKey(item) }))
      loadError.value = ''
    } catch (err: any) {
      // 轮询失败时保留上一次数据，只提示错误，避免表格突然变空
      loadError.value = err?.message || '端口信息获取失败，请确认服务端已安装 iproute2'
    } finally {
      loading.value = false
      emit('count', view.value.total)
      emit('updated', new Date().toLocaleTimeString('zh-CN', { hour12: false }))
    }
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
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
  }

  .proto-select {
    width: 120px;
  }

  .filter-hint {
    font-size: 12px;
    color: var(--art-gray-500);
  }

  .search-input {
    width: 240px;
  }

  .port-alert {
    margin-bottom: 12px;
  }

  // 地址、端口、进程名都纵向对齐，避免读取时跳字
  .mono {
    font-family: var(
      --art-font-family-mono,
      'JetBrains Mono',
      'SFMono-Regular',
      Consolas,
      monospace
    );
    font-size: 13px;
    font-variant-numeric: tabular-nums;

    &.is-empty {
      color: var(--art-gray-400);
    }
  }

  .port-num {
    font-weight: 600;
    color: var(--art-text-gray-900);
  }

  .proto-cell {
    display: inline-flex;
    gap: 6px;
    align-items: center;

    &__net {
      font-size: 12px;
      color: var(--art-gray-600);
    }
  }

  // 协议族标记：IPv4 蓝、IPv6 紫、双栈灰，与"状态"标签区分层级，用描边而非实心
  .family-chip {
    padding: 0 6px;
    font-size: 11px;
    line-height: 16px;
    border: 1px solid transparent;
    border-radius: 4px;

    &.is-ipv4 {
      color: #2f6fdd;
      background: rgb(47 111 221 / 8%);
      border-color: rgb(47 111 221 / 25%);
    }

    &.is-ipv6 {
      color: #7a4ddb;
      background: rgb(122 77 219 / 8%);
      border-color: rgb(122 77 219 / 25%);
    }

    &.is-any {
      color: var(--art-gray-600);
      background: var(--el-fill-color-light);
      border-color: var(--art-border-color);
    }
  }
</style>
