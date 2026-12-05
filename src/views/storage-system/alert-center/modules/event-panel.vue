<!--
  状态流水。

  全量记录每一次状态迁移（sys_alert_event），不去重、不推送。
  作用是回答"这个池在过去一天里到底经历了什么"——
  例如 掉盘 → 引入 → 重建 → 健康，四个环节都能在这里按时间对上。

  注意：这里记的是"发生了什么"，不是"有没有告警"。
  同一件事如果用户把级别设成关闭，流水里照样有记录，只是不会出现在告警列表。
-->
<template>
  <div class="event-panel">
    <div class="filter-bar">
      <div class="filter-bar__left">
        <ElSelect v-model="filter.domain" size="small" class="f-item" @change="handleSearch">
          <ElOption label="全部类型" value="" />
          <ElOption label="软 RAID" value="lvm" />
          <ElOption label="ZFS" value="zfs" />
        </ElSelect>

        <ElSelect
          v-model="filter.event_type"
          size="small"
          class="f-event"
          filterable
          clearable
          placeholder="全部状态类型"
          @change="handleSearch"
        >
          <ElOptionGroup v-for="group in eventOptions" :key="group.domain" :label="group.label">
            <ElOption
              v-for="item in group.items"
              :key="item.event_type"
              :label="item.label"
              :value="item.event_type"
            />
          </ElOptionGroup>
        </ElSelect>

        <ElInput
          v-model="filter.pool_name"
          size="small"
          class="f-keyword"
          placeholder="按存储池名精确查询"
          clearable
          @keyup.enter="handleSearch"
          @clear="handleSearch"
        />

        <ElButton size="small" type="primary" @click="handleSearch">查询</ElButton>
        <ElButton size="small" @click="handleReset">重置</ElButton>
      </div>

      <div class="filter-bar__right">
        <span class="hint">流水只增不改，用于回溯，不会清理最近 30 天以外的记录</span>
      </div>
    </div>

    <ElTable :data="rows" v-loading="loading" size="default" class="event-table" row-key="id">
      <ElTableColumn label="发生时间" width="168">
        <template #default="{ row }">
          <span class="cell-time">{{ formatAlertTime(row.occurred_at) }}</span>
        </template>
      </ElTableColumn>

      <ElTableColumn label="存储池" width="180">
        <template #default="{ row }">
          <div class="cell-pool">
            <span class="cell-pool__name">{{ row.pool_name }}</span>
            <span class="cell-pool__type">{{ poolTypeText(row.pool_type) }}</span>
          </div>
        </template>
      </ElTableColumn>

      <ElTableColumn label="来源" width="96">
        <template #default="{ row }">
          <span class="cell-scope">{{ scopeText(row.scope) }}</span>
        </template>
      </ElTableColumn>

      <ElTableColumn label="状态变化" width="220">
        <template #default="{ row }">
          <span class="cell-state">
            {{ row.from_state || '—' }}
            <i class="arrow">→</i>
            <b>{{ row.to_state || '—' }}</b>
          </span>
        </template>
      </ElTableColumn>

      <ElTableColumn label="级别" width="80">
        <template #default="{ row }">
          <span class="lv-chip" :style="levelChip(row.level)">{{ levelText(row.level) }}</span>
        </template>
      </ElTableColumn>

      <ElTableColumn label="说明" min-width="260">
        <template #default="{ row }">
          <span class="cell-msg">{{ row.message }}</span>
          <span class="cell-key">{{ row.event_type }}</span>
        </template>
      </ElTableColumn>

      <template #empty>
        <ElEmpty description="没有符合条件的流水" :image-size="80" />
      </template>
    </ElTable>

    <div class="pager">
      <ElPagination
        v-model:current-page="page"
        v-model:page-size="pageSize"
        :total="total"
        :page-sizes="[20, 50, 100, 200]"
        layout="total, sizes, prev, pager, next, jumper"
        background
        small
        @current-change="loadList"
        @size-change="handleSizeChange"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { onMounted, reactive, ref } from 'vue'
  import { fetchAlertEvents, fetchAlertRules } from '@/api/alert-manager'
  import {
    ALERT_LEVEL_META,
    type AlertEvent,
    type AlertLevel,
    type AlertRuleView
  } from '@/entity/alert'
  import { formatAlertTime, poolTypeText } from '@/utils/tools'

  const loading = ref(false)
  const rows = ref<AlertEvent[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(50)

  const filter = reactive({
    domain: '',
    event_type: '',
    pool_name: ''
  })

  /** 状态类型下拉：直接用注册表的 label，避免前端再维护一份中文名 */
  const eventOptions = ref<{ domain: string; label: string; items: AlertRuleView[] }[]>([])

  const loadOptions = async () => {
    try {
      const [lvm, zfs] = await Promise.all([fetchAlertRules('lvm'), fetchAlertRules('zfs')])
      eventOptions.value = [
        { domain: 'lvm', label: '软 RAID', items: lvm ?? [] },
        { domain: 'zfs', label: 'ZFS', items: zfs ?? [] }
      ]
    } catch {
      // 下拉是辅助功能，失败不影响主列表
    }
  }

  const levelText = (level: string) =>
    (ALERT_LEVEL_META[level as AlertLevel]?.label ?? level) || '—'

  const LEVEL_BG: Record<string, string> = {
    OFF: 'rgb(144 147 153 / 12%)',
    INFO: 'rgb(64 158 255 / 12%)',
    WARN: 'rgb(230 162 60 / 12%)',
    CRITICAL: 'rgb(245 108 108 / 12%)'
  }
  const levelChip = (level: string) => ({
    color: ALERT_LEVEL_META[level as AlertLevel]?.color ?? 'var(--art-gray-500)',
    backgroundColor: LEVEL_BG[level] ?? 'transparent'
  })

  const scopeText = (scope: string) => {
    switch (scope) {
      case 'pool':
        return '池状态'
      case 'device':
        return '成员盘'
      case 'job':
        return '作业'
      case 'capacity':
        return '容量'
      default:
        return scope || '—'
    }
  }

  const loadList = async () => {
    loading.value = true
    try {
      const params: Record<string, string | number> = {
        page: page.value,
        page_size: pageSize.value
      }
      if (filter.domain) {
        params.domain = filter.domain
      }
      if (filter.event_type) {
        params.event_type = filter.event_type
      }
      if (filter.pool_name.trim()) {
        params.pool_name = filter.pool_name.trim()
      }
      const res = await fetchAlertEvents(params)
      rows.value = res?.records ?? []
      total.value = res?.total ?? 0
    } catch {
      // http 层已提示
    } finally {
      loading.value = false
    }
  }

  const handleSearch = () => {
    page.value = 1
    loadList()
  }

  const handleReset = () => {
    filter.domain = ''
    filter.event_type = ''
    filter.pool_name = ''
    handleSearch()
  }

  const handleSizeChange = () => {
    page.value = 1
    loadList()
  }

  onMounted(() => {
    loadList()
    loadOptions()
  })
</script>

<style lang="scss" scoped>
  .filter-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;

    &__left,
    &__right {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
  }

  .f-item {
    width: 120px;
  }

  .f-event {
    width: 200px;
  }

  .f-keyword {
    width: 200px;
  }

  .hint {
    font-size: 12px;
    color: var(--art-gray-400);
  }

  .event-table {
    border: 1px solid var(--art-card-border);
    border-radius: calc(var(--custom-radius) + 2px);

    :deep(.el-table__cell) {
      padding: 10px 0;
    }
  }

  .cell-time {
    font-size: 12px;
    color: var(--art-gray-600);
  }

  .cell-pool {
    display: flex;
    flex-direction: column;

    &__name {
      font-size: 13px;
      color: var(--art-text-gray-900);
    }

    &__type {
      margin-top: 2px;
      font-size: 12px;
      color: var(--art-gray-500);
    }
  }

  .cell-scope {
    font-size: 12px;
    color: var(--art-gray-600);
  }

  .cell-state {
    font-size: 13px;
    color: var(--art-gray-600);

    .arrow {
      margin: 0 6px;
      font-style: normal;
      color: var(--art-gray-400);
    }

    b {
      font-weight: 500;
      color: var(--art-text-gray-900);
    }
  }

  .lv-chip {
    display: inline-block;
    padding: 2px 8px;
    font-size: 12px;
    line-height: 18px;
    border-radius: 4px;
  }

  .cell-msg {
    display: block;
    font-size: 13px;
    line-height: 1.6;
    color: var(--art-gray-700);
  }

  .cell-key {
    display: block;
    margin-top: 2px;
    font-size: 11px;
    color: var(--art-gray-400);
  }

  .pager {
    display: flex;
    justify-content: flex-end;
    margin-top: 14px;
  }
</style>
