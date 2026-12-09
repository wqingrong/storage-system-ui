<!--
  告警详情弹窗（居中）。

  版式参照 DSM 事件详情：标签-值摘要、虚线分区、底部右对齐按钮，不再从右侧抽出。
  三块内容：
  1. 摘要（类别 / 主题 / 时间）+ 一句话说明；
  2. 详细信息 + 后端生成的建议处理命令；
  3. 该池最近的状态流水——单独限高、区内滚动，不随条数把弹窗撑高。

  打开即标已读：用户都看到详情了还算未读，角标就永远清不掉。
-->
<template>
  <ElDialog
    v-model="visible"
    class="alert-detail-dialog"
    modal-class="alert-detail-modal"
    width="760px"
    align-center
    append-to-body
    :close-on-click-modal="false"
  >
    <template #header>
      <h3 class="ad-title">事件详情</h3>
    </template>

    <div v-loading="loading" class="ad-body">
      <!-- 拉失败 / 记录已经被删：给个明确交代，别留一个空白弹窗 -->
      <ElEmpty
        v-if="!alert && !loading"
        :image-size="64"
        :description="loadError ? '读取告警详情失败，请稍后重试' : '这条告警已经不在了，可能已被删除或清理'"
      />
      <template v-if="alert">
        <!-- 摘要：完全照事件详情弹窗的标签-值三行 -->
        <dl class="ad-kv">
          <div class="ad-kv__row">
            <dt>类别</dt>
            <dd>
              <span class="ad-chip" :style="levelChip">{{ levelText }}</span>
              <span>{{ categoryText(alert.alert_type) }}</span>
            </dd>
          </div>
          <div class="ad-kv__row">
            <dt>主题</dt>
            <dd>{{ alert.title }}</dd>
          </div>
          <div class="ad-kv__row">
            <dt>时间</dt>
            <dd>
              <span>{{ formatAlertTime(alert.last_seen_at) }}</span>
              <span class="ad-chip ad-chip--muted" :style="statusChip">{{ statusText }}</span>
              <span v-if="alert.notify_count > 1" class="ad-chip ad-chip--muted">
                已提醒 {{ alert.notify_count }} 次
              </span>
            </dd>
          </div>
        </dl>

        <p class="ad-lead">{{ alert.summary }}</p>

        <!-- 长时间未处理：单独顶一条，避免运维只扫一眼就过去 -->
        <div v-if="stale" class="ad-stale">
          <i class="iconfont-sys">&#xe857;</i>
          该异常已持续超过 24 小时仍未恢复，请确认是处理中、还是被漏掉了。
        </div>

        <div class="ad-hr"></div>

        <section class="ad-sec">
          <div class="ad-sec__title">详细信息</div>
          <dl class="ad-kv ad-kv--detail">
            <div class="ad-kv__row">
              <dt>存储池</dt>
              <dd>{{ alert.pool_name }}</dd>
            </div>
            <div class="ad-kv__row">
              <dt>池类型</dt>
              <dd>{{ poolTypeText(alert.pool_type) }}</dd>
            </div>
            <div class="ad-kv__row">
              <dt>状态迁移</dt>
              <dd>
                {{ alert.from_state || '—' }}
                <i class="ad-arrow">→</i>
                {{ alert.to_state || '—' }}
              </dd>
            </div>
            <div class="ad-kv__row">
              <dt>原始状态</dt>
              <dd class="ad-mono">{{ alert.raw_state || '—' }}</dd>
            </div>
            <div class="ad-kv__row">
              <dt>首次发现</dt>
              <dd>{{ formatAlertTime(alert.first_seen_at) }}</dd>
            </div>
            <div class="ad-kv__row">
              <dt>持续时长</dt>
              <dd :class="{ 'is-stale': stale }">
                {{
                  durationText(
                    alert.first_seen_at,
                    alert.status === 'RESOLVED' ? alert.resolved_at : ''
                  )
                }}
              </dd>
            </div>
            <div v-if="alert.status === 'RESOLVED'" class="ad-kv__row">
              <dt>恢复时间</dt>
              <dd>{{ formatAlertTime(alert.resolved_at) }}</dd>
            </div>
            <div v-else class="ad-kv__row">
              <dt>下次提醒</dt>
              <dd>{{ alert.next_notify_at || '不再提醒' }}</dd>
            </div>
          </dl>
        </section>

        <div class="ad-hr"></div>

        <section class="ad-sec">
          <div class="ad-sec__title">
            说明与建议处理
            <span class="ad-sec__hint">含可执行命令</span>
          </div>
          <pre class="ad-detail">{{ alert.detail }}</pre>
        </section>

        <div class="ad-hr"></div>

        <!-- 状态流水：吃掉剩余高度，区内滚动 -->
        <section class="ad-sec ad-sec--events">
          <div class="ad-sec__title">
            状态变化
            <span class="ad-sec__hint">该存储池最近记录</span>
          </div>
          <div class="ad-events">
            <div v-if="events.length" ref="eventsScroll" class="ad-events__scroll">
              <div
                v-for="item in events"
                :key="item.id"
                class="ad-ev"
                :class="`ad-ev--${eventTone(item.level)}`"
              >
                <span class="ad-ev__dot"></span>
                <div class="ad-ev__time">{{ formatAlertTime(item.occurred_at) }}</div>
                <div class="ad-ev__title">
                  {{ item.from_state || '—' }}
                  <i class="ad-arrow">→</i>
                  {{ item.to_state || '—' }}
                </div>
                <div class="ad-ev__msg">{{ item.message }}</div>
              </div>
            </div>
            <ElEmpty v-else description="还没有可回溯的状态流水" :image-size="52" />
            <div class="ad-events__foot">
              <span>共 {{ events.length }} 条</span>
              <span class="ad-grow"></span>
              <span v-if="canScroll" class="ad-events__hint">可滚动</span>
            </div>
          </div>
        </section>
      </template>
    </div>

    <template #footer>
      <div class="ad-footer">
        <ElButton v-if="alert && !alert.is_read" @click="handleRead">标记已读</ElButton>
        <ElButton
          v-if="alert && alert.status === 'OPEN'"
          type="warning"
          :loading="acking"
          @click="handleAck"
        >
          确认告警
        </ElButton>
        <span class="ad-grow"></span>
        <span class="ad-footer__meta">打开即标记为已读</span>
        <ElButton type="primary" @click="visible = false">关闭</ElButton>
      </div>
    </template>
  </ElDialog>
</template>

<script setup lang="ts">
  import { computed, nextTick, ref, watch } from 'vue'
  import { ElMessage } from 'element-plus'
  import { ackAlert, fetchAlertDetail, markAlertsRead } from '@/api/alert-manager'
  import { ALERT_LEVEL_META, type AlertEvent, type AlertRecord } from '@/entity/alert'
  import { useAlertStore } from '@/store/modules/alert'
  import { formatAlertTime, poolTypeText, durationText, isStaleAlert } from '@/utils/tools'

  interface Props {
    modelValue: boolean
    alertId: number
  }
  const props = withDefaults(defineProps<Props>(), { alertId: 0 })
  const emit = defineEmits<{ 'update:modelValue': [boolean]; changed: [] }>()

  const alertStore = useAlertStore()

  const visible = computed({
    get: () => props.modelValue,
    set: (val: boolean) => emit('update:modelValue', val)
  })

  const loading = ref(false)
  const acking = ref(false)
  /** 请求本身失败（区别于"记录不存在"），两种空态文案不同 */
  const loadError = ref(false)
  const alert = ref<AlertRecord | null>(null)
  const events = ref<AlertEvent[]>([])
  const eventsScroll = ref<HTMLElement | null>(null)
  const canScroll = ref(false)

  const levelText = computed(() =>
    alert.value ? (ALERT_LEVEL_META[alert.value.level]?.label ?? alert.value.level) : ''
  )

  const levelChip = computed(() => {
    const level = alert.value?.level ?? 'INFO'
    const colors: Record<string, string> = {
      OFF: 'rgb(144 147 153 / 12%)',
      INFO: 'rgb(64 158 255 / 12%)',
      WARN: 'rgb(230 162 60 / 12%)',
      CRITICAL: 'rgb(245 108 108 / 12%)'
    }
    return {
      color: ALERT_LEVEL_META[level]?.color ?? 'var(--art-gray-600)',
      backgroundColor: colors[level] ?? 'transparent'
    }
  })

  const statusText = computed(() => {
    switch (alert.value?.status) {
      case 'OPEN':
        return '未处理'
      case 'ACKED':
        return '处理中'
      case 'RESOLVED':
        return '已恢复'
      default:
        return '—'
    }
  })

  /** 超过 24 小时仍未恢复：详情里单独提示，避免被当成"还在处理" */
  const stale = computed(() =>
    alert.value ? isStaleAlert(alert.value.first_seen_at, alert.value.status) : false
  )

  const statusChip = computed(() => {
    switch (alert.value?.status) {
      case 'OPEN':
        return { color: 'rgb(var(--art-danger))', backgroundColor: 'rgb(245 108 108 / 12%)' }
      case 'ACKED':
        return { color: 'rgb(var(--art-warning))', backgroundColor: 'rgb(230 162 60 / 12%)' }
      default:
        return { color: 'var(--art-gray-500)', backgroundColor: 'var(--art-gray-100)' }
    }
  })

  /** 事件类型 → 摘要里的"类别"文案。前端没有事件注册表的完整表，按前缀归类即可 */
  const categoryText = (alertType: string) => {
    if (!alertType) {
      return '存储池告警'
    }
    if (alertType.startsWith('lvm.volume.')) {
      return '存储空间容量预警'
    }
    if (alertType.includes('capacity')) {
      return '存储池容量预警'
    }
    if (alertType.startsWith('zfs.device') || alertType.includes('disk')) {
      return '成员设备告警'
    }
    return '存储池状态告警'
  }

  /** 时间线圆点配色跟着流水级别走，一眼能看出哪一步是严重事件 */
  const eventTone = (level: string) => {
    switch (level) {
      case 'CRITICAL':
        return 'critical'
      case 'WARN':
        return 'warn'
      case 'INFO':
        return 'info'
      default:
        return 'off'
    }
  }

  /** 滚动提示按真实溢出判断，不按条数猜 */
  const updateScrollHint = () => {
    const el = eventsScroll.value
    canScroll.value = !!el && el.scrollHeight - el.clientHeight >= 4
  }

  const load = async (id: number) => {
    if (!id) {
      return
    }
    loading.value = true
    loadError.value = false
    try {
      const res = await fetchAlertDetail(id)
      alert.value = res?.alert ?? null
      events.value = res?.events ?? []
    } catch {
      loadError.value = true
      alert.value = null
      events.value = []
    } finally {
      loading.value = false
      // 等列表渲染完再量高度，否则总是量到 0
      await nextTick()
      updateScrollHint()
    }
  }

  /** 打开弹窗：拉详情，未读则顺手标已读 */
  const handleOpen = async () => {
    await load(props.alertId)
    if (alert.value && !alert.value.is_read) {
      await handleRead()
    }
  }

  const handleRead = async () => {
    if (!alert.value) {
      return
    }
    try {
      await markAlertsRead([alert.value.id])
      alert.value.is_read = 1
      alertStore.setUnread(Math.max(0, alertStore.unread - 1))
      emit('changed')
    } catch {
      // http 层已提示
    }
  }

  const handleAck = async () => {
    if (!alert.value) {
      return
    }
    acking.value = true
    try {
      await ackAlert(alert.value.id)
      alert.value.status = 'ACKED'
      ElMessage.success('已确认，巡检仍会继续跟踪到恢复')
      emit('changed')
    } catch {
      // http 层已提示
    } finally {
      acking.value = false
    }
  }

  // 外部换了一条告警（例如从列表里点另一行）时重新拉，弹窗不关
  watch(
    () => props.alertId,
    (id, old) => {
      if (props.modelValue && id && id !== old) {
        load(id)
      }
    }
  )

  /**
   * 打开就加载——用 watch 而不是 ElDialog 的 `@open`。
   *
   * EP 的 `open` 事件挂在 `watch(() => props.modelValue)` 上且没加 immediate，
   * 只在 false → true 的那次变化里发。弹窗一挂载就是 visible=true（从 URL 的 ?id=
   * 自动打开，或父组件先设了 id 再渲染）时 `@open` 永远不触发，
   * 详情请求根本没发出去 —— 表现就是一个空白弹窗。
   */
  watch(
    () => props.modelValue,
    (val) => {
      if (val) {
        handleOpen()
      }
    },
    { immediate: true }
  )
</script>

<style lang="scss" scoped>
  /*
    弹窗被 teleport 到 body，根节点上没有本组件的 scope id，容器级样式只能走 :global。

    ⚠️ 必须写成「一个 :global() 包住完整选择器」的扁平形式。
    写成 :global(.x) { .y { ... } } 嵌套时，编译器会把 .y 整段丢掉、把属性直接合并到 .x 上
    （实测 .el-dialog__header 的 height:52px 盖到了 .el-dialog 根节点，弹窗被压成 52px 高的细条，
    再叠加 overflow:hidden 就整块看不见了）。
  */
  :global(.alert-detail-modal .el-overlay-dialog) {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
  }

  /* 两个类名叠加，确保能盖过 .el-dialog / .el-dialog.is-align-center 的默认值。
     项目全局 el-ui.scss 给 .el-dialog 的 border-radius 和 .el-dialog__body 的 padding
     都带了 !important，这里同样要 !important 才盖得住 */
  :global(.alert-detail-dialog.el-dialog) {
    display: flex;
    flex-direction: column;
    height: min(92vh, 900px);
    max-height: 100%;
    padding: 0 !important;
    margin: 0;
    overflow: hidden;
    border-radius: 10px !important;
  }

  :global(.alert-detail-dialog.el-dialog .el-dialog__header) {
    display: flex;
    flex: none;
    gap: 8px;
    align-items: center;
    height: 52px;
    padding: 0 12px 0 22px;
    margin: 0;
    border-bottom: 1px solid var(--art-border-color);
    cursor: default;
  }

  :global(.alert-detail-dialog.el-dialog .el-dialog__headerbtn) {
    top: 11px;
    right: 12px;
    width: 30px;
    height: 30px;
    border-radius: 6px;
  }

  :global(.alert-detail-dialog.el-dialog .el-dialog__headerbtn:hover) {
    background-color: var(--art-gray-100);
  }

  :global(.alert-detail-dialog.el-dialog .el-dialog__body) {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    padding: 16px 22px !important;
    overflow-y: auto;
  }

  :global(.alert-detail-dialog.el-dialog .el-dialog__footer) {
    flex: none;
    padding: 12px 16px;
    border-top: 1px solid var(--art-border-color);
  }

  .ad-title {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--art-text-gray-900);
  }

  .ad-body {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;

    /* 空态（记录已删 / 请求失败）垂直居中，不要贴在最上面 */
    :deep(.el-empty) {
      margin: auto 0;
    }
  }

  /* 标签-值：标签列定宽，值左对齐（与事件详情一致） */
  .ad-kv {
    display: grid;
    flex: none;
    gap: 13px;
    margin: 0;
  }

  .ad-kv__row {
    display: grid;
    grid-template-columns: 84px minmax(0, 1fr);
    gap: 12px;
    align-items: baseline;
  }

  .ad-kv__row dt {
    font-size: 13px;
    color: var(--art-gray-500);

    &::after {
      content: '：';
    }
  }

  .ad-kv__row dd {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: baseline;
    min-width: 0;
    margin: 0;
    font-size: 13px;
    line-height: 1.65;
    color: var(--art-text-gray-900);
    word-break: break-word;
  }

  /* 详细信息排两列：7 个字段单列会占掉半屏，把状态流水挤没 */
  .ad-kv--detail {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 24px;
  }

  .ad-kv--detail .ad-kv__row {
    grid-template-columns: 74px minmax(0, 1fr);
    gap: 8px;
  }

  .ad-kv--detail .ad-kv__row dt,
  .ad-kv--detail .ad-kv__row dd {
    font-size: 12.5px;
  }

  .ad-mono {
    font-family: var(--art-font-family-mono, monospace);
    font-size: 12px;
    color: var(--art-gray-600);
  }

  .ad-arrow {
    margin: 0 4px;
    font-style: normal;
    color: var(--art-gray-400);
  }

  .is-stale {
    font-weight: 600;
    color: var(--el-color-danger);
  }

  .ad-chip {
    display: inline-flex;
    align-items: center;
    height: 20px;
    padding: 0 7px;
    font-size: 11.5px;
    font-weight: 500;
    line-height: 1;
    border-radius: 4px;
  }

  .ad-chip--muted {
    color: var(--art-gray-500);
    background-color: var(--art-gray-100);
  }

  .ad-lead {
    flex: none;
    margin: 13px 0 0;
    font-size: 13px;
    line-height: 1.8;
    color: var(--art-gray-600);
  }

  .ad-stale {
    display: flex;
    flex: none;
    gap: 6px;
    align-items: center;
    padding: 8px 12px;
    margin-top: 12px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-color-danger);
    background-color: rgb(245 108 108 / 10%);
    border-radius: 6px;
  }

  .ad-hr {
    flex: none;
    height: 0;
    margin: 14px 0;
    border-top: 1px dashed var(--art-border-color);
  }

  .ad-sec {
    display: flex;
    flex: none;
    flex-direction: column;
    min-height: 0;
  }

  .ad-sec__title {
    display: flex;
    flex: none;
    gap: 8px;
    align-items: baseline;
    margin-bottom: 10px;
    font-size: 13px;
    font-weight: 600;
    color: var(--art-text-gray-900);
  }

  .ad-sec__hint {
    font-size: 11.5px;
    font-weight: 400;
    color: var(--art-gray-400);
  }

  /* 后端生成的多行说明（含命令），必须保留换行与缩进 */
  .ad-detail {
    max-height: 150px;
    padding: 10px 13px;
    margin: 0;
    overflow: auto;
    font-family: inherit;
    font-size: 12.5px;
    line-height: 1.8;
    color: var(--art-gray-700);
    white-space: pre-wrap;
    background-color: var(--art-gray-100);
    border-radius: 8px;
  }

  /* ---------- 状态流水：吃掉剩余高度，区内滚动 ---------- */
  .ad-sec--events {
    flex: 1 1 auto;
    min-height: 208px;
  }

  .ad-events {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
    background-color: var(--art-gray-100);
    border: 1px solid var(--art-border-color);
    border-radius: 8px;
  }

  .ad-events__scroll {
    flex: 1;
    min-height: 0;
    max-height: 260px;
    padding: 12px 14px 12px 8px;
    overflow-y: auto;
    overscroll-behavior: contain;

    &::-webkit-scrollbar {
      width: 6px;
    }

    &::-webkit-scrollbar-thumb {
      background-color: rgb(0 0 0 / 14%);
      border-radius: 3px;
    }

    &::-webkit-scrollbar-track {
      background-color: transparent;
    }
  }

  .ad-events__foot {
    display: flex;
    flex: none;
    gap: 8px;
    align-items: center;
    padding: 7px 14px;
    font-size: 11.5px;
    color: var(--art-gray-500);
    background-color: var(--art-main-bg-color);
    border-top: 1px solid var(--art-border-color);
  }

  .ad-events__hint {
    display: flex;
    gap: 4px;
    align-items: center;
    color: var(--art-gray-400);
  }

  .ad-ev {
    position: relative;
    padding: 0 0 12px 20px;

    &::before {
      position: absolute;
      top: 13px;
      bottom: 2px;
      left: 3px;
      width: 1px;
      content: '';
      background-color: var(--art-border-color);
    }

    &:last-child {
      padding-bottom: 2px;

      &::before {
        display: none;
      }
    }
  }

  .ad-ev__dot {
    position: absolute;
    top: 5px;
    left: 0;
    width: 7px;
    height: 7px;
    background-color: var(--art-gray-400);
    border: 1.5px solid var(--art-main-bg-color);
    border-radius: 50%;
  }

  .ad-ev--info .ad-ev__dot {
    background-color: var(--el-color-primary);
  }

  .ad-ev--warn .ad-ev__dot {
    background-color: var(--el-color-warning);
  }

  .ad-ev--critical .ad-ev__dot {
    background-color: var(--el-color-danger);
  }

  .ad-ev--ok .ad-ev__dot {
    background-color: var(--el-color-success);
  }

  .ad-ev__time {
    font-size: 11.5px;
    color: var(--art-gray-500);
  }

  .ad-ev__title {
    margin-top: 2px;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--art-text-gray-900);
  }

  .ad-ev__msg {
    margin-top: 2px;
    font-size: 12px;
    line-height: 1.65;
    color: var(--art-gray-500);
  }

  .ad-grow {
    flex: 1;
  }

  .ad-footer {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .ad-footer__meta {
    margin-right: 4px;
    font-size: 11.5px;
    color: var(--art-gray-400);
  }
</style>
