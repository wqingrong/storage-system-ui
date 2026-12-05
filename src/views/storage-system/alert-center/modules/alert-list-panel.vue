<!--
  告警列表。

  数据是 sys_alert（去重后的对外告警），不是流水：
  同一个池的同一个问题在恢复前只有一条，反复检出只更新"最近发现时间"。
  想看每一次状态变化请切到「状态流水」。
-->
<template>
  <div class="list-panel">
    <!-- 筛选条 -->
    <div class="filter-bar">
      <div class="filter-bar__left">
        <ElSelect v-model="filter.domain" size="small" class="f-item" @change="handleSearch">
          <ElOption label="全部类型" value="" />
          <ElOption label="软 RAID" value="lvm" />
          <ElOption label="ZFS" value="zfs" />
        </ElSelect>

        <ElSelect v-model="filter.level" size="small" class="f-item" @change="handleSearch">
          <ElOption label="全部级别" value="" />
          <ElOption
            v-for="opt in levelOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </ElSelect>

        <ElSelect v-model="filter.status" size="small" class="f-item" @change="handleSearch">
          <ElOption label="全部状态" value="" />
          <ElOption label="未恢复" value="OPEN" />
          <ElOption label="已确认" value="ACKED" />
          <ElOption label="已恢复" value="RESOLVED" />
        </ElSelect>

        <ElSelect v-model="filter.read" size="small" class="f-item" @change="handleSearch">
          <ElOption label="全部消息" value="" />
          <ElOption label="未读" value="0" />
          <ElOption label="已读" value="1" />
        </ElSelect>

        <ElInput
          v-model="filter.keyword"
          size="small"
          class="f-keyword"
          placeholder="搜索标题 / 存储池"
          clearable
          @keyup.enter="handleSearch"
          @clear="handleSearch"
        />

        <ElButton size="small" type="primary" @click="handleSearch">查询</ElButton>
        <ElButton size="small" @click="handleReset">重置</ElButton>
      </div>

      <div class="filter-bar__right">
        <ElButton size="small" :disabled="!alertStore.unread" @click="handleReadAll">
          全部已读
        </ElButton>
        <ElButton size="small" :loading="scanning" @click="handleScan">立即巡检</ElButton>
      </div>
    </div>

    <!-- 列表 -->
    <ElTable
      :data="rows"
      v-loading="loading"
      size="default"
      class="alert-table"
      row-key="id"
      :row-class-name="rowClassName"
      @row-click="handleRowClick"
    >
      <ElTableColumn label="级别" width="88">
        <template #default="{ row }">
          <span class="lv-chip" :style="levelChip(row.level)">{{ levelText(row.level) }}</span>
        </template>
      </ElTableColumn>

      <ElTableColumn label="告警内容" min-width="320">
        <template #default="{ row }">
          <div class="cell-title">
            <span class="cell-title__text">{{ row.title }}</span>
            <span v-if="!row.is_read" class="cell-title__dot" />
          </div>
          <div class="cell-summary">{{ row.summary || row.detail }}</div>
        </template>
      </ElTableColumn>

      <ElTableColumn label="存储池" width="190">
        <template #default="{ row }">
          <div class="cell-pool">
            <span class="cell-pool__name">{{ row.pool_name }}</span>
            <span class="cell-pool__type">{{ poolTypeText(row.pool_type) }}</span>
          </div>
        </template>
      </ElTableColumn>

      <ElTableColumn label="状态" width="96">
        <template #default="{ row }">
          <span class="status-chip" :style="statusChip(row.status)">{{
            statusText(row.status)
          }}</span>
        </template>
      </ElTableColumn>

      <ElTableColumn label="最近发现" width="120">
        <template #default="{ row }">
          <span class="cell-time">{{ fromNowText(row.last_seen_at) }}</span>
        </template>
      </ElTableColumn>

      <ElTableColumn label="已推送" width="82" align="center">
        <template #default="{ row }">
          <span class="cell-notify">{{ row.notify_count }} 次</span>
        </template>
      </ElTableColumn>

      <ElTableColumn label="操作" width="132" fixed="right">
        <template #default="{ row }">
          <ElButton link type="primary" size="small" @click.stop="openDetail(row)">详情</ElButton>
          <ElButton
            v-if="row.status === 'OPEN'"
            link
            type="warning"
            size="small"
            @click.stop="handleAck(row)"
          >
            确认
          </ElButton>
          <ElButton v-if="!row.is_read" link size="small" @click.stop="handleRead(row)">
            标已读
          </ElButton>
        </template>
      </ElTableColumn>

      <template #empty>
        <ElEmpty description="没有符合条件的告警" :image-size="80" />
      </template>
    </ElTable>

    <div class="pager">
      <ElPagination
        v-model:current-page="page"
        v-model:page-size="pageSize"
        :total="total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        background
        small
        @current-change="loadList"
        @size-change="handleSizeChange"
      />
    </div>

    <AlertDetailDrawer
      v-model="drawerVisible"
      :alert-id="currentId"
      @changed="handleDetailChanged"
    />
  </div>
</template>

<script setup lang="ts">
  import { onMounted, reactive, ref, watch } from 'vue'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import {
    ackAlert,
    fetchAlerts,
    markAllAlertsRead,
    markAlertsRead,
    triggerPoolScan
  } from '@/api/alert-manager'
  import { ALERT_LEVEL_META, type AlertRecord } from '@/entity/alert'
  import { useAlertStore } from '@/store/modules/alert'
  import { fromNowText, poolTypeText } from '@/utils/tools'
  import AlertDetailDrawer from './alert-detail-drawer.vue'

  interface Props {
    /** 从顶栏面板带过来的告警 id，>0 时直接打开详情 */
    alertId?: number
  }
  const props = withDefaults(defineProps<Props>(), { alertId: 0 })
  const emit = defineEmits<{ 'read-changed': [] }>()

  const alertStore = useAlertStore()

  const loading = ref(false)
  const scanning = ref(false)
  const rows = ref<AlertRecord[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(20)

  const filter = reactive({
    domain: '',
    level: '',
    status: '',
    /** 空串 = 不限；'0' / '1' 对应后端 is_read */
    read: '',
    keyword: ''
  })

  const drawerVisible = ref(false)
  const currentId = ref(0)

  // ---------- 展示映射 ----------
  const levelText = (level: AlertRecord['level']) => ALERT_LEVEL_META[level]?.label ?? level

  /** 级别筛选：不含"关闭"——关闭级别只记流水，不会产生告警记录 */
  const levelOptions = (['INFO', 'WARN', 'CRITICAL'] as const).map((lv) => ({
    value: lv,
    label: ALERT_LEVEL_META[lv].label
  }))

  /** 级别色块：10% 透明度底色 + 本色文字，深浅主题下都能读 */
  const LEVEL_BG: Record<string, string> = {
    OFF: 'rgb(144 147 153 / 12%)',
    INFO: 'rgb(64 158 255 / 12%)',
    WARN: 'rgb(230 162 60 / 12%)',
    CRITICAL: 'rgb(245 108 108 / 12%)'
  }
  const levelChip = (level: AlertRecord['level']) => ({
    color: ALERT_LEVEL_META[level]?.color ?? 'var(--art-gray-600)',
    backgroundColor: LEVEL_BG[level] ?? 'transparent'
  })

  const statusText = (status: string) => {
    switch (status) {
      case 'OPEN':
        return '未恢复'
      case 'ACKED':
        return '已确认'
      case 'RESOLVED':
        return '已恢复'
      default:
        return status
    }
  }

  const statusChip = (status: string) => {
    switch (status) {
      case 'OPEN':
        return { color: 'rgb(var(--art-danger))', backgroundColor: 'rgb(245 108 108 / 12%)' }
      case 'ACKED':
        return { color: 'rgb(var(--art-warning))', backgroundColor: 'rgb(230 162 60 / 12%)' }
      default:
        return { color: 'var(--art-gray-500)', backgroundColor: 'var(--art-gray-100)' }
    }
  }

  /** 未读行加浅色底，扫一眼就知道哪些还没看 */
  const rowClassName = ({ row }: { row: AlertRecord }) => (row.is_read ? '' : 'is-unread-row')

  // ---------- 数据 ----------
  const buildParams = () => {
    const params: Record<string, string | number> = { page: page.value, page_size: pageSize.value }
    if (filter.domain) {
      params.domain = filter.domain
    }
    if (filter.level) {
      params.level = filter.level
    }
    if (filter.status) {
      params.status = filter.status
    }
    if (filter.read !== '') {
      params.is_read = Number(filter.read)
    }
    if (filter.keyword.trim()) {
      params.keyword = filter.keyword.trim()
    }
    return params
  }

  const loadList = async () => {
    loading.value = true
    try {
      const res = await fetchAlerts(buildParams())
      rows.value = res?.records ?? []
      total.value = res?.total ?? 0
    } catch {
      // http 层已提示，保留上一次结果
    } finally {
      loading.value = false
    }
  }

  const handleSearch = () => {
    // 条件变了必须回到第一页，否则会停在一个不存在的页码上
    page.value = 1
    loadList()
  }

  const handleReset = () => {
    filter.domain = ''
    filter.level = ''
    filter.status = ''
    filter.read = ''
    filter.keyword = ''
    handleSearch()
  }

  const handleSizeChange = () => {
    page.value = 1
    loadList()
  }

  // ---------- 操作 ----------
  const openDetail = (row: AlertRecord) => {
    currentId.value = row.id
    drawerVisible.value = true
  }

  const handleRowClick = (row: AlertRecord) => {
    openDetail(row)
  }

  const handleRead = async (row: AlertRecord) => {
    try {
      await markAlertsRead([row.id])
      row.is_read = 1
      alertStore.setUnread(Math.max(0, alertStore.unread - 1))
      emit('read-changed')
    } catch {
      // http 层已提示
    }
  }

  const handleReadAll = async () => {
    try {
      await ElMessageBox.confirm('把所有未读告警标记为已读？告警本身不会被删除。', '全部已读', {
        confirmButtonText: '确定',
        cancelButtonText: '取消'
      })
    } catch {
      return
    }
    try {
      await markAllAlertsRead()
      alertStore.setUnread(0)
      emit('read-changed')
      loadList()
      ElMessage.success('已全部标记为已读')
    } catch {
      // http 层已提示
    }
  }

  /**
   * 确认告警。
   *
   * 只是"我知道这件事了"：停止重复提醒，巡检仍继续跟踪到恢复，
   * 恢复时还会单独推一条恢复消息，所以这里不需要用户做任何后续动作。
   */
  const handleAck = async (row: AlertRecord) => {
    try {
      await ackAlert(row.id)
      row.status = 'ACKED'
      ElMessage.success('已确认，巡检仍会继续跟踪到恢复')
    } catch {
      // http 层已提示
    }
  }

  /** 手动跑一轮巡检：排查"为什么没有告警"时用，返回本轮扫描摘要 */
  const handleScan = async () => {
    scanning.value = true
    try {
      const report = await triggerPoolScan()
      const msg = report?.baseline
        ? `已建立基线：${report.pools} 个池，首轮不推送，下一轮开始对比`
        : `巡检完成：${report?.pools ?? 0} 个池，${report?.events ?? 0} 条状态变化，推送 ${report?.notified ?? 0} 条`
      ElMessage.success(msg)
      loadList()
      alertStore.refreshUnread(true)
    } catch {
      // http 层已提示（并发保护时后端返回的是业务错误，同样会提示）
    } finally {
      scanning.value = false
    }
  }

  const handleDetailChanged = () => {
    loadList()
    alertStore.refreshUnread(true)
    emit('read-changed')
  }

  // 从顶栏面板点进来时直接展开对应告警
  watch(
    () => props.alertId,
    (id) => {
      if (id > 0) {
        currentId.value = id
        drawerVisible.value = true
      }
    },
    { immediate: true }
  )

  onMounted(() => {
    loadList()
    alertStore.refreshUnread(true)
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

  .f-keyword {
    width: 200px;
  }

  .alert-table {
    border: 1px solid var(--art-card-border);
    border-radius: calc(var(--custom-radius) + 2px);

    :deep(.el-table__row) {
      cursor: pointer;
    }

    :deep(.is-unread-row) {
      background-color: rgb(var(--art-primary) / 4%);
    }

    :deep(.el-table__cell) {
      padding: 10px 0;
    }
  }

  .lv-chip {
    display: inline-block;
    padding: 2px 8px;
    font-size: 12px;
    font-weight: 500;
    line-height: 18px;
    border-radius: 4px;
  }

  .status-chip {
    display: inline-block;
    padding: 2px 8px;
    font-size: 12px;
    line-height: 18px;
    border-radius: 4px;
  }

  .cell-title {
    display: flex;
    gap: 6px;
    align-items: center;

    &__text {
      font-size: 13px;
      font-weight: 500;
      color: var(--art-text-gray-900);
    }

    &__dot {
      flex-shrink: 0;
      width: 6px;
      height: 6px;
      background-color: var(--el-color-danger);
      border-radius: 50%;
    }
  }

  .cell-summary {
    margin-top: 3px;
    overflow: hidden;
    font-size: 12px;
    line-height: 18px;
    color: var(--art-gray-500);
    text-overflow: ellipsis;
    white-space: nowrap;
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

  .cell-time,
  .cell-notify {
    font-size: 12px;
    color: var(--art-gray-500);
  }

  .pager {
    display: flex;
    justify-content: flex-end;
    margin-top: 14px;
  }

  @media (width <= 1200px) {
    .filter-bar {
      align-items: flex-start;
    }

    .filter-bar__left {
      width: 100%;
    }
  }
</style>
