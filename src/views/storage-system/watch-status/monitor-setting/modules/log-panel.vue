<!-- 告警日志：筛选 + 列表 + 详情抽屉 -->
<!-- 历史记录关闭时整页改为横幅 + 空态，不再显示表格（避免"看起来有数据但其实是历史残留"的误解） -->
<template>
  <div class="log-panel">
    <!-- 历史记录关闭：横幅 + 空态 -->
    <template v-if="!historyEnabled">
      <div class="log-banner">
        <div class="log-banner__main">
          <ElIcon class="log-banner__icon"><WarningFilled /></ElIcon>
          <div>
            <p class="log-banner__title">采集未启用</p>
            <p class="log-banner__desc">
              采集关闭后不再写入新的监控数据，告警记录也随之停止，已有历史仍可在「CPU
              历史曲线」回看。
            </p>
          </div>
        </div>
        <ElButton type="primary" @click="emit('go-setting')">去开启</ElButton>
      </div>
      <ElEmpty description="采集已关闭，暂无日志可显示" :image-size="110" class="log-empty">
        <ElButton type="primary" @click="emit('go-setting')">开启采集</ElButton>
      </ElEmpty>
    </template>

    <!-- 正常态 -->
    <template v-else>
      <div class="table-filter-bar">
        <div class="filter-left">
          <ElSelect
            v-model="query.level"
            placeholder="全部级别"
            clearable
            style="width: 130px"
            @change="handleSearch"
          >
            <ElOption label="提示" value="info" />
            <ElOption label="警告" value="warning" />
            <ElOption label="严重" value="error" />
          </ElSelect>

          <ElSelect
            v-model="query.rule_name"
            placeholder="全部规则"
            clearable
            style="width: 180px; margin-left: 12px"
            @change="handleSearch"
          >
            <ElOption v-for="name in ruleNames" :key="name" :label="name" :value="name" />
          </ElSelect>

          <ElSelect v-model="query.range" style="width: 140px; margin-left: 12px">
            <ElOption label="最近 24 小时" value="24h" />
            <ElOption label="最近 7 天" value="7d" />
            <ElOption label="最近 30 天" value="30d" />
          </ElSelect>

          <ElInput
            v-model="query.keyword"
            placeholder="搜索事件内容"
            clearable
            style="width: 200px; margin-left: 12px"
            @keyup.enter="handleSearch"
            @clear="handleSearch"
          />

          <ElButton type="primary" style="margin-left: 12px" @click="handleSearch"> 查询 </ElButton>
          <ElButton @click="handleReset">重置</ElButton>
        </div>

        <div class="filter-right">
          <ElButton :disabled="unreadCount === 0" @click="handleReadAll">
            全部已读{{ unreadCount > 0 ? `(${unreadCount})` : '' }}
          </ElButton>
          <ElPopconfirm
            title="清空后不可恢复，确定继续？"
            confirm-button-text="清空"
            cancel-button-text="取消"
            @confirm="handleClear"
          >
            <template #reference>
              <ElButton type="danger" plain :disabled="pagination.total === 0">清空</ElButton>
            </template>
          </ElPopconfirm>
        </div>
      </div>

      <ArtTable
        :loading="loading"
        :data="list.records"
        :columns="columns"
        :pagination="pagination"
        max-height="520"
        empty-text="没有匹配的告警记录"
        @pagination:size-change="handleSizeChange"
        @pagination:current-change="handleCurrentChange"
      >
        <template #level="{ row }">
          <ElTag :type="levelMeta(row.level).type" size="small" effect="light">
            {{ levelMeta(row.level).label }}
          </ElTag>
        </template>

        <template #event="{ row }">
          <span class="cell-strong">{{ row.event }}</span>
        </template>

        <template #value="{ row }">
          <span class="cell-mono">{{ row.value }}</span>
        </template>

        <template #read="{ row }">
          <span :class="row.read ? 'cell-muted' : 'cell-unread'">
            {{ row.read ? '已读' : '未读' }}
          </span>
        </template>

        <template #action="{ row }">
          <ElButton type="primary" link size="small" @click="openDetail(row)">查看</ElButton>
        </template>
      </ArtTable>
    </template>

    <!-- 详情抽屉 -->
    <ElDrawer v-model="detailVisible" title="告警详情" size="420px">
      <template v-if="current">
        <div class="detail-head">
          <ElTag :type="levelMeta(current.level).type" size="small">
            {{ levelMeta(current.level).label }}
          </ElTag>
          <h3>{{ current.event }}</h3>
        </div>
        <ElDescriptions :column="1" border class="detail-desc">
          <ElDescriptionsItem label="触发时间">{{ current.time }}</ElDescriptionsItem>
          <ElDescriptionsItem label="当前值">{{ current.value }}</ElDescriptionsItem>
          <ElDescriptionsItem label="触发规则">{{ current.rule_name }}</ElDescriptionsItem>
          <ElDescriptionsItem label="来源">
            {{ categoryLabel(current.category) }}
          </ElDescriptionsItem>
          <ElDescriptionsItem label="监控对象">{{ current.target }}</ElDescriptionsItem>
        </ElDescriptions>
      </template>
    </ElDrawer>
  </div>
</template>

<script setup lang="ts">
  import { WarningFilled } from '@element-plus/icons-vue'
  import { ElMessage } from 'element-plus'
  import type { ColumnOption } from '@/types'
  import ArtTable from '@/components/core/tables/art-table/index.vue'
  import {
    MONITOR_CATEGORY_MAP,
    MONITOR_LEVEL_MAP,
    type MonitorCategory,
    type MonitorLevel,
    type MonitorLog
  } from '@/entity/monitor-setting'
  import {
    clearMonitorLogs,
    countUnreadLogs,
    fetchMonitorLogList,
    fetchMonitorRuleNames,
    markAllMonitorLogsRead,
    markMonitorLogRead
  } from '../mock'

  const props = defineProps<{ historyEnabled: boolean }>()

  const emit = defineEmits<{
    (e: 'count', total: number): void
    (e: 'go-setting'): void
  }>()

  const loading = ref(false)
  const unreadCount = ref(0)
  const ruleNames = ref<string[]>([])

  const query = reactive({
    level: '',
    rule_name: '',
    range: '24h',
    keyword: ''
  })

  const pagination = reactive({ current: 1, size: 20, total: 0 })
  const list = reactive<{ records: MonitorLog[] }>({ records: [] })

  const detailVisible = ref(false)
  const current = ref<MonitorLog | null>(null)

  const columns: ColumnOption<MonitorLog>[] = [
    { prop: 'time', label: '时间', width: 170 },
    { prop: 'level', label: '级别', width: 90, useSlot: true },
    { prop: 'event', label: '事件', minWidth: 260, useSlot: true },
    { prop: 'value', label: '当前值', width: 100, useSlot: true },
    { prop: 'rule_name', label: '触发规则', minWidth: 160 },
    { prop: 'read', label: '状态', width: 80, useSlot: true },
    { prop: 'action', label: '操作', width: 90, useSlot: true, fixed: 'right' }
  ]

  const levelMeta = (level: MonitorLevel) => MONITOR_LEVEL_MAP[level] || MONITOR_LEVEL_MAP.info
  const categoryLabel = (category: MonitorCategory) => MONITOR_CATEGORY_MAP[category] || category

  /** 拉列表：筛选参数与分页一起传，mock 内部做筛选与切片 */
  const loadData = async () => {
    if (!props.historyEnabled) {
      return
    }
    loading.value = true
    try {
      const res = await fetchMonitorLogList({
        current: pagination.current,
        size: pagination.size,
        level: query.level,
        rule_name: query.rule_name,
        range: query.range,
        keyword: query.keyword
      })
      // 请求在途期间开关可能被关掉，这时不能再把结果写回去（会把徽标重新点亮）
      if (!props.historyEnabled) {
        return
      }
      list.records = res.records
      pagination.total = res.total
      unreadCount.value = countUnreadLogs()
      emit('count', res.total)
    } finally {
      loading.value = false
    }
  }

  /** 规则名下拉：来自规则列表，避免日志页写死选项 */
  const loadRuleNames = async () => {
    ruleNames.value = await fetchMonitorRuleNames()
  }

  const handleSearch = () => {
    pagination.current = 1
    loadData()
  }

  const handleReset = () => {
    query.level = ''
    query.rule_name = ''
    query.range = '24h'
    query.keyword = ''
    handleSearch()
  }

  const handleSizeChange = (size: number) => {
    pagination.size = size
    pagination.current = 1
    loadData()
  }

  const handleCurrentChange = (current: number) => {
    pagination.current = current
    loadData()
  }

  const handleReadAll = async () => {
    await markAllMonitorLogsRead()
    ElMessage.success('已全部标记为已读')
    loadData()
  }

  const handleClear = async () => {
    await clearMonitorLogs()
    ElMessage.success('日志已清空')
    await loadData()
    // 清空后 total 为 0，徽标要跟着归零
    emit('count', pagination.total)
  }

  const openDetail = async (row: MonitorLog) => {
    current.value = row
    detailVisible.value = true
    if (!row.read) {
      await markMonitorLogRead(row.id)
      row.read = true
      unreadCount.value = countUnreadLogs()
    }
  }

  /** 父级在设置保存后调用：开关可能刚打开，需要重新加载 */
  const refresh = () => {
    if (props.historyEnabled) {
      loadData()
      loadRuleNames()
    }
  }

  watch(
    () => props.historyEnabled,
    (enabled) => {
      if (enabled) {
        loadData()
        loadRuleNames()
      } else {
        list.records = []
        pagination.total = 0
        emit('count', 0)
      }
    }
  )

  onMounted(() => {
    if (props.historyEnabled) {
      loadData()
      loadRuleNames()
    }
  })

  defineExpose({ refresh })
</script>
