<!-- 告警规则：列表 + 启停 + 新增/编辑弹窗 -->
<template>
  <div class="rule-panel">
    <div class="table-filter-bar">
      <div class="filter-left">
        <ElSelect
          v-model="query.status"
          placeholder="全部状态"
          clearable
          style="width: 130px"
          @change="handleSearch"
        >
          <ElOption label="已启用" value="enabled" />
          <ElOption label="已停用" value="disabled" />
        </ElSelect>

        <ElSelect
          v-model="query.category"
          placeholder="全部类别"
          clearable
          style="width: 140px; margin-left: 12px"
          @change="handleSearch"
        >
          <ElOption label="系统" value="system" />
          <ElOption label="服务" value="service" />
          <ElOption label="LVM" value="lvm" />
          <ElOption label="存储空间" value="storage" />
        </ElSelect>

        <ElInput
          v-model="query.keyword"
          placeholder="搜索规则名称"
          clearable
          style="width: 200px; margin-left: 12px"
          @keyup.enter="handleSearch"
          @clear="handleSearch"
        />

        <ElButton type="primary" style="margin-left: 12px" @click="handleSearch">查询</ElButton>
        <ElButton @click="handleReset">重置</ElButton>
      </div>

      <div class="filter-right">
        <span class="filter-tip">规则命中后写入日志，受「设置 → 历史记录」开关控制</span>
        <ElButton type="primary" @click="openCreate">
          <ElIcon><Plus /></ElIcon>
          新增规则
        </ElButton>
      </div>
    </div>

    <ArtTable
      :loading="loading"
      :data="list.records"
      :columns="columns"
      :pagination="pagination"
      max-height="520"
      empty-text="还没有配置规则"
      @pagination:size-change="handleSizeChange"
      @pagination:current-change="handleCurrentChange"
    >
      <template #enabled="{ row }">
        <ElSwitch
          :model-value="row.enabled"
          size="small"
          @change="(value) => handleToggle(row, Boolean(value))"
        />
      </template>

      <template #name="{ row }">
        <span class="cell-strong">{{ row.name }}</span>
      </template>

      <template #category="{ row }">
        <ElTag size="small" effect="plain">{{ categoryLabel(row.category) }}</ElTag>
      </template>

      <template #condition="{ row }">
        <span class="cell-condition">{{ conditionText(row) }}</span>
      </template>

      <template #level="{ row }">
        <ElTag :type="levelMeta(row.level).type" size="small" effect="light">
          {{ levelMeta(row.level).label }}
        </ElTag>
      </template>

      <template #last_trigger="{ row }">
        <span :class="row.last_trigger ? 'cell-muted' : 'cell-muted'">
          {{ row.last_trigger ? formatLastTrigger(row.last_trigger) : '从未触发' }}
        </span>
      </template>

      <template #action="{ row }">
        <ElButton type="primary" link size="small" @click="openEdit(row)">编辑</ElButton>
        <ElPopconfirm
          title="确定删除该规则吗？"
          confirm-button-text="删除"
          cancel-button-text="取消"
          @confirm="handleDelete(row)"
        >
          <template #reference>
            <ElButton type="danger" link size="small">删除</ElButton>
          </template>
        </ElPopconfirm>
      </template>
    </ArtTable>

    <RuleDialog v-model="dialogVisible" :rule="editingRule" @saved="handleSaved" />
  </div>
</template>

<script setup lang="ts">
  import { Plus } from '@element-plus/icons-vue'
  import { ElMessage } from 'element-plus'
  import type { ColumnOption } from '@/types'
  import ArtTable from '@/components/core/tables/art-table/index.vue'
  import {
    MONITOR_CATEGORY_MAP,
    MONITOR_LEVEL_MAP,
    MONITOR_METRIC_MAP,
    type MonitorCategory,
    type MonitorLevel,
    type MonitorRule
  } from '@/entity/monitor-setting'
  import { deleteMonitorRule, fetchMonitorRuleList, toggleMonitorRule } from '../mock'
  import RuleDialog from './rule-dialog.vue'

  const emit = defineEmits<{ (e: 'count', total: number): void }>()

  const loading = ref(false)
  const query = reactive({ status: '', category: '', keyword: '' })
  const pagination = reactive({ current: 1, size: 20, total: 0 })
  const list = reactive<{ records: MonitorRule[] }>({ records: [] })

  const dialogVisible = ref(false)
  const editingRule = ref<MonitorRule | null>(null)

  const columns: ColumnOption<MonitorRule>[] = [
    { prop: 'enabled', label: '启用', width: 64, useSlot: true },
    { prop: 'name', label: '规则名称', minWidth: 180, useSlot: true },
    { prop: 'category', label: '类别', width: 100, useSlot: true },
    { prop: 'target', label: '监控对象', width: 120 },
    { prop: 'condition', label: '触发条件', width: 220, useSlot: true },
    { prop: 'period', label: '检测周期', width: 100 },
    { prop: 'level', label: '级别', width: 90, useSlot: true },
    { prop: 'last_trigger', label: '最近触发', width: 150, useSlot: true },
    { prop: 'action', label: '操作', width: 110, useSlot: true, fixed: 'right' }
  ]

  const levelMeta = (level: MonitorLevel) => MONITOR_LEVEL_MAP[level] || MONITOR_LEVEL_MAP.info
  const categoryLabel = (category: MonitorCategory) => MONITOR_CATEGORY_MAP[category] || category

  /** 触发条件文案：状态类指标不显示阈值（如 RAID 阵列状态 == 1） */
  const conditionText = (row: MonitorRule) => {
    const metric = MONITOR_METRIC_MAP[row.metric] || row.metric
    if (row.metric === 'raid_status' || row.metric === 'service_status') {
      return `${metric} 异常`
    }
    return `${metric} ${row.operator} ${row.threshold}${row.unit}`
  }

  /** 最近触发：只显示「MM-DD HH:mm」，表格里不需要秒 */
  const formatLastTrigger = (value: string) => {
    const m = value.match(/^\d{4}-(\d{2}-\d{2}) (\d{2}:\d{2})/)
    return m ? `${m[1]} ${m[2]}` : value
  }

  const loadData = async () => {
    loading.value = true
    try {
      const res = await fetchMonitorRuleList({
        current: pagination.current,
        size: pagination.size,
        status: query.status,
        category: query.category,
        keyword: query.keyword
      })
      list.records = res.records
      pagination.total = res.total
      emit('count', res.total)
    } finally {
      loading.value = false
    }
  }

  const handleSearch = () => {
    pagination.current = 1
    loadData()
  }

  const handleReset = () => {
    query.status = ''
    query.category = ''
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

  /** 开关：失败时把 UI 回滚，避免"显示已启用但实际没生效" */
  const handleToggle = async (row: MonitorRule, value: boolean) => {
    try {
      await toggleMonitorRule(row.id, value)
      row.enabled = value
      ElMessage.success(value ? '规则已启用' : '规则已停用')
    } catch {
      ElMessage.error('操作失败')
    }
  }

  const openCreate = () => {
    editingRule.value = null
    dialogVisible.value = true
  }

  const openEdit = (row: MonitorRule) => {
    editingRule.value = { ...row }
    dialogVisible.value = true
  }

  const handleSaved = () => {
    loadData()
  }

  const handleDelete = async (row: MonitorRule) => {
    try {
      await deleteMonitorRule(row.id)
      ElMessage.success('规则已删除')
      // 删除最后一页最后一条时回到上一页，避免停在空页
      if (list.records.length === 1 && pagination.current > 1) {
        pagination.current -= 1
      }
      loadData()
    } catch {
      ElMessage.error('删除失败')
    }
  }

  const refresh = () => loadData()

  onMounted(loadData)

  defineExpose({ refresh })
</script>
