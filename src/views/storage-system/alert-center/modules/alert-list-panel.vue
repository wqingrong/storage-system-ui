<!--
  告警列表。

  数据是 sys_alert（去重后的对外告警），不是流水：
  同一个池的同一个问题在恢复前只有一条，反复检出只更新"最近发现时间"。
  想看每一次状态变化请切到「状态流水」。
-->
<template>
  <div class="list-panel">
    <!--
      闭环概览：直接回答"还有多少异常没处理完"。
      未读数只说明有没有点开看过，这里才是"处理完了没有"。
    -->
    <div class="stat-bar">
      <div class="stat" :class="{ 'is-danger': summary.stale > 0 }">
        <span class="stat__num">{{ summary.open }}</span>
        <span class="stat__label">未处理</span>
      </div>
      <div class="stat">
        <span class="stat__num">{{ summary.acked }}</span>
        <span class="stat__label">处理中</span>
      </div>
      <div class="stat" :class="{ 'is-danger': summary.stale > 0 }">
        <span class="stat__num">{{ summary.stale }}</span>
        <span class="stat__label">超 24 小时未处理</span>
      </div>
      <div class="stat">
        <span class="stat__num">{{ summary.resolved_24h }}</span>
        <span class="stat__label">24 小时内已恢复</span>
      </div>
      <p v-if="summary.stale > 0" class="stat-bar__tip">
        有 {{ summary.stale }} 个异常超过一天仍未恢复，请确认是处理中、还是被漏掉了
      </p>
    </div>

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
          <ElOption label="未处理" value="OPEN" />
          <ElOption label="处理中" value="ACKED" />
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
        <ElButton
          size="small"
          type="danger"
          plain
          :loading="deleting"
          :disabled="selectedIds.length === 0"
          @click="handleDeleteSelected"
        >
          删除{{ selectedIds.length ? ` (${selectedIds.length})` : '' }}
        </ElButton>
        <ElButton size="small" @click="handleClearResolved">清理已恢复</ElButton>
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
      @selection-change="handleSelectionChange"
      @row-click="handleRowClick"
    >
      <!-- 多选只服务于"批量删除"，不做其它批量动作 -->
      <ElTableColumn type="selection" width="42" />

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

      <ElTableColumn label="状态" width="88">
        <template #default="{ row }">
          <span class="status-chip" :style="statusChip(row.status)">{{
            statusText(row.status)
          }}</span>
        </template>
      </ElTableColumn>

      <!--
        持续时长是这张表里最重要的信息：它直接回答"这个问题处理完了没有"。
        未恢复且超过 24 小时标红，把"一直没人管"的告警顶到明面上。
      -->
      <ElTableColumn label="持续" width="112">
        <template #default="{ row }">
          <div class="cell-duration">
            <span
              class="cell-duration__value"
              :class="{ 'is-stale': isStaleAlert(row.first_seen_at, row.status) }"
            >
              {{
                durationText(
                  row.first_seen_at,
                  row.status === 'RESOLVED' ? row.resolved_at : ''
                )
              }}
            </span>
            <span v-if="isStaleAlert(row.first_seen_at, row.status)" class="cell-duration__tag">
              未处理
            </span>
          </div>
        </template>
      </ElTableColumn>

      <ElTableColumn label="最近发现" width="112">
        <template #default="{ row }">
          <span class="cell-time">{{ fromNowText(row.last_seen_at) }}</span>
        </template>
      </ElTableColumn>

      <ElTableColumn label="已推送" width="76" align="center">
        <template #default="{ row }">
          <span class="cell-notify">{{ row.notify_count }} 次</span>
        </template>
      </ElTableColumn>

      <ElTableColumn label="操作" width="176" fixed="right">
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
          <ElButton link type="danger" size="small" @click.stop="handleDeleteRow(row)">
            删除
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

    <AlertDetailDialog
      v-model="detailVisible"
      :alert-id="currentId"
      @changed="handleDetailChanged"
    />
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, reactive, ref, watch } from 'vue'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import {
    ackAlert,
    clearResolvedAlerts,
    deleteAlerts,
    fetchAlerts,
    fetchAlertSummary,
    markAllAlertsRead,
    markAlertsRead,
    triggerPoolScan
  } from '@/api/alert-manager'
  import {
    ALERT_LEVEL_META,
    type AlertRecord,
    type AlertSummary
  } from '@/entity/alert'
  import { useAlertStore } from '@/store/modules/alert'
  import { fromNowText, poolTypeText, durationText, isStaleAlert } from '@/utils/tools'
  import AlertDetailDialog from './alert-detail-dialog.vue'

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

  /** 闭环概览，与列表分开取：它统计的是全量告警，不随筛选条件变化 */
  const summary = ref<AlertSummary>({ open: 0, acked: 0, stale: 0, resolved_24h: 0, unread: 0 })

  const filter = reactive({
    domain: '',
    level: '',
    status: '',
    /** 空串 = 不限；'0' / '1' 对应后端 is_read */
    read: '',
    keyword: ''
  })

  const detailVisible = ref(false)
  const currentId = ref(0)

  /** 勾选行，只服务于批量删除 */
  const selectedRows = ref<AlertRecord[]>([])
  const selectedIds = computed(() => selectedRows.value.map((r) => r.id))
  const deleting = ref(false)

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

  /**
   * 状态文案。
   *
   * 操作类事件（踢盘/引入）后端也落 RESOLVED，但它描述的是"动作做完了"，
   * 不是"故障恢复了"，直接显示「已恢复」会让人误以为之前出过问题。
   */
  const statusText = (status: string) => {
    switch (status) {
      case 'OPEN':
        return '未处理'
      case 'ACKED':
        return '处理中'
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
    loadSummary()
  }

  /** 概览统计单独拉：失败不影响列表展示 */
  const loadSummary = async () => {
    try {
      const res = await fetchAlertSummary()
      if (res) {
        summary.value = res
      }
    } catch {
      // 统计失败只影响顶部数字，不打扰用户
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
    detailVisible.value = true
  }

  /** 点行打开详情；点勾选框不打开（selection 单元格的点击也会冒泡成 row-click） */
  const handleRowClick = (row: AlertRecord, column?: { type?: string }) => {
    if (column?.type === 'selection') {
      return
    }
    openDetail(row)
  }

  const handleSelectionChange = (list: AlertRecord[]) => {
    selectedRows.value = list
  }

  /**
   * 删除确认。
   *
   * 未恢复的告警删掉并不等于问题解决了：巡检下一轮照样检出、照样再推一次。
   * 这层后果必须写进确认框，否则用户会以为删完就清静了。
   */
  const confirmDelete = async (targets: AlertRecord[]): Promise<boolean> => {
    const unresolved = targets.filter((t) => t.status !== 'RESOLVED').length
    const head = `删除 ${targets.length} 条告警记录？此操作不可恢复，状态流水仍会保留。`
    const tail =
      unresolved > 0
        ? `其中 ${unresolved} 条尚未恢复：异常仍然存在，下一轮巡检（约 1 分钟内）会重新生成告警并再次推送。` +
          `如果要让它不再反复点亮角标，请用「确认」。`
        : ''
    try {
      await ElMessageBox.confirm(tail ? `${head}\n${tail}` : head, '删除告警', {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        confirmButtonClass: 'el-button--danger',
        customClass: 'pool-alert-delete-confirm'
      })
      return true
    } catch {
      return false
    }
  }

  const doDelete = async (targets: AlertRecord[]) => {
    if (targets.length === 0) {
      return
    }
    if (!(await confirmDelete(targets))) {
      return
    }
    deleting.value = true
    try {
      const res = await deleteAlerts(targets.map((t) => t.id))
      ElMessage.success(`已删除 ${res?.deleted ?? targets.length} 条告警`)
      // 整页删空时往前退一页，否则会停在空白页上
      if (targets.length >= rows.value.length && page.value > 1) {
        page.value -= 1
      }
      selectedRows.value = []
      loadList()
      alertStore.refreshUnread(true)
      emit('read-changed')
    } catch {
      // http 层已提示
    } finally {
      deleting.value = false
    }
  }

  const handleDeleteRow = (row: AlertRecord) => doDelete([row])

  const handleDeleteSelected = () => doDelete(selectedRows.value)

  /** 批量清理已恢复的：未恢复的是待办事项，不能一起带走 */
  const handleClearResolved = async () => {
    try {
      await ElMessageBox.confirm(
        '清空所有「已恢复」的告警记录？\n未处理、处理中的告警不受影响，状态流水同样保留。',
        '清理已恢复',
        {
          confirmButtonText: '清理',
          cancelButtonText: '取消',
          confirmButtonClass: 'el-button--danger',
          customClass: 'pool-alert-delete-confirm'
        }
      )
    } catch {
      return
    }
    try {
      const res = await clearResolvedAlerts()
      const n = res?.deleted ?? 0
      ElMessage.success(n > 0 ? `已清理 ${n} 条已恢复告警` : '没有可清理的已恢复告警')
      page.value = 1
      loadList()
      emit('read-changed')
    } catch {
      // http 层已提示
    }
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
      ElMessage.success('已确认，巡检仍会跟踪到恢复；后续提醒不再点亮角标')
    } catch {
      // http 层已提示
    }
  }

  /**
   * 手动跑一轮巡检。
   *
   * 后端 manual 模式会把"当前仍然异常"的告警全部重推一遍（忽略重提醒间隔
   * 与次数上限、只广播不落库），所以点完能立刻从弹窗里看到系统现在有哪些问题。
   * 上一轮没跑完时后端返回"正在检查系统状态，请稍后"，这里用轻提示，
   * 不再当成"操作失败"弹错误框。
   */
  const handleScan = async () => {
    scanning.value = true
    try {
      const report = await triggerPoolScan(true)
      const pools = report?.pools ?? 0
      const notified = report?.notified ?? 0
      let msg = `巡检完成：${pools} 个池，已推送 ${notified} 条当前告警`
      if (report?.baseline) {
        msg += '（本轮为启动基线）'
      }
      ElMessage.success(msg)
      loadList()
      alertStore.refreshUnread(true)
    } catch (e: any) {
      const text = String(e?.message ?? '').trim()
      ElMessage.warning(text || '巡检失败，请稍后重试')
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
        detailVisible.value = true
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
  .stat-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 32px;
    align-items: baseline;
    padding: 14px 18px;
    margin-bottom: 14px;
    border: 1px solid var(--art-card-border);
    border-radius: calc(var(--custom-radius) + 2px);

    &__tip {
      flex: 1 0 100%;
      margin-top: 2px;
      font-size: 12px;
      line-height: 1.6;
      color: var(--el-color-danger);
    }
  }

  .stat {
    display: flex;
    gap: 6px;
    align-items: baseline;

    &__num {
      font-size: 20px;
      font-weight: 600;
      line-height: 1.2;
      color: var(--art-text-gray-900);
    }

    &__label {
      font-size: 12px;
      color: var(--art-gray-500);
    }

    &.is-danger &__num {
      color: var(--el-color-danger);
    }
  }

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

  .cell-duration {
    display: flex;
    flex-direction: column;
    gap: 2px;

    &__value {
      font-size: 12px;
      color: var(--art-text-gray-800);

      &.is-stale {
        font-weight: 600;
        color: var(--el-color-danger);
      }
    }

    &__tag {
      width: fit-content;
      padding: 0 5px;
      font-size: 11px;
      line-height: 16px;
      color: var(--el-color-danger);
      background-color: rgb(245 108 108 / 12%);
      border-radius: 3px;
    }
  }

  /* 确认框里的"删除后果"是第二段，默认会把换行吃掉挤成一行 */
  :global(.pool-alert-delete-confirm .el-message-box__message) {
    line-height: 1.7;
    white-space: pre-line;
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
