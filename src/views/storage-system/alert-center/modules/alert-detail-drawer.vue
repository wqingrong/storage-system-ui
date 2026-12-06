<!--
  告警详情抽屉。

  两块内容：
  1. 这条告警本身的说明与建议处理（后端 buildAlertDetail 生成，含具体命令）；
  2. 该池最近的状态流水，用来判断"是刚坏还是一直在反复"。

  打开即标已读：用户都看到详情了还算未读，角标就永远清不掉。
-->
<template>
  <ElDrawer
    v-model="visible"
    :size="560"
    title="告警详情"
    class="alert-detail-drawer"
    @open="handleOpen"
  >
    <div v-loading="loading" class="ad-body">
      <template v-if="alert">
        <!-- 头部：级别 + 标题 + 状态 -->
        <div class="ad-head">
          <div class="ad-head__top">
            <span class="lv-chip" :style="levelChip">{{ levelText }}</span>
            <span class="status-chip" :style="statusChip">{{ statusText }}</span>
            <span v-if="alert.notify_count > 1" class="ad-head__notify">
              已提醒 {{ alert.notify_count }} 次
            </span>
          </div>
          <h3 class="ad-head__title">{{ alert.title }}</h3>
          <p class="ad-head__summary">{{ alert.summary }}</p>
        </div>

        <!-- 关键信息 -->
        <div class="ad-grid">
          <div class="ad-grid__item">
            <span class="ad-grid__label">存储池</span>
            <span class="ad-grid__value">{{ alert.pool_name }}</span>
          </div>
          <div class="ad-grid__item">
            <span class="ad-grid__label">池类型</span>
            <span class="ad-grid__value">{{ poolTypeText(alert.pool_type) }}</span>
          </div>
          <div class="ad-grid__item">
            <span class="ad-grid__label">状态迁移</span>
            <span class="ad-grid__value">
              {{ alert.from_state || '—' }}
              <i class="ad-arrow">→</i>
              {{ alert.to_state || '—' }}
            </span>
          </div>
          <div class="ad-grid__item">
            <span class="ad-grid__label">原始状态</span>
            <span class="ad-grid__value is-mono">{{ alert.raw_state || '—' }}</span>
          </div>
          <div class="ad-grid__item">
            <span class="ad-grid__label">首次发现</span>
            <span class="ad-grid__value">{{ formatAlertTime(alert.first_seen_at) }}</span>
          </div>
          <div class="ad-grid__item">
            <span class="ad-grid__label">最近发现</span>
            <span class="ad-grid__value">{{ formatAlertTime(alert.last_seen_at) }}</span>
          </div>
          <!-- 持续时长放在关键信息里，而不是埋在流水里：它是判断"处理完了没有"的首要依据 -->
          <div class="ad-grid__item">
            <span class="ad-grid__label">持续时长</span>
            <span class="ad-grid__value" :class="{ 'is-stale': stale }">
              {{
                durationText(
                  alert.first_seen_at,
                  alert.status === 'RESOLVED' ? alert.resolved_at : ''
                )
              }}
            </span>
          </div>
          <div v-if="alert.status === 'RESOLVED'" class="ad-grid__item">
            <span class="ad-grid__label">恢复时间</span>
            <span class="ad-grid__value">{{ formatAlertTime(alert.resolved_at) }}</span>
          </div>
          <div v-else class="ad-grid__item">
            <span class="ad-grid__label">下次提醒</span>
            <span class="ad-grid__value">{{ alert.next_notify_at || '不再提醒' }}</span>
          </div>
        </div>

        <!-- 长时间未处理：单独顶一条横幅，避免运维只在列表里扫一眼就过去 -->
        <div v-if="stale" class="ad-stale-banner">
          <i class="iconfont-sys">&#xe857;</i>
          该异常已持续超过 24 小时仍未恢复，请确认是处理中、还是被漏掉了。
        </div>

        <!-- 详细说明 -->
        <div class="ad-section">
          <div class="ad-section__title">说明与建议处理</div>
          <pre class="ad-detail">{{ alert.detail }}</pre>
        </div>

        <!-- 该池的状态流水 -->
        <div class="ad-section">
          <div class="ad-section__title">
            该池最近状态变化
            <span class="ad-section__hint">最多 20 条</span>
          </div>
          <ElTimeline v-if="events.length" class="ad-timeline">
            <ElTimelineItem
              v-for="item in events"
              :key="item.id"
              :timestamp="formatAlertTime(item.occurred_at)"
              placement="top"
              :color="timelineColor(item.level)"
            >
              <div class="tl-title">
                {{ item.from_state || '—' }}
                <i class="ad-arrow">→</i>
                {{ item.to_state || '—' }}
              </div>
              <div class="tl-msg">{{ item.message }}</div>
            </ElTimelineItem>
          </ElTimeline>
          <ElEmpty v-else description="还没有可回溯的状态流水" :image-size="60" />
        </div>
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
        <ElButton type="primary" @click="visible = false">关闭</ElButton>
      </div>
    </template>
  </ElDrawer>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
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
  const alert = ref<AlertRecord | null>(null)
  const events = ref<AlertEvent[]>([])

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

  /** 时间线圆点颜色跟着流水级别走，一眼能看出哪一步是严重事件 */
  const timelineColor = (level: string) => {
    switch (level) {
      case 'CRITICAL':
        return '#f56c6c'
      case 'WARN':
        return '#e6a23c'
      case 'INFO':
        return '#409eff'
      default:
        return '#c0c4cc'
    }
  }

  const load = async (id: number) => {
    if (!id) {
      return
    }
    loading.value = true
    try {
      const res = await fetchAlertDetail(id)
      alert.value = res?.alert ?? null
      events.value = res?.events ?? []
    } catch {
      alert.value = null
      events.value = []
    } finally {
      loading.value = false
    }
  }

  /** 打开抽屉：拉详情，未读则顺手标已读 */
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

  // 外部换了一条告警（例如从列表里点另一行）时重新拉，抽屉不关
  watch(
    () => props.alertId,
    (id, old) => {
      if (props.modelValue && id && id !== old) {
        load(id)
      }
    }
  )
</script>

<style lang="scss" scoped>
  .ad-body {
    min-height: 200px;
  }

  .ad-head {
    padding-bottom: 16px;
    border-bottom: 1px solid var(--art-border-color);

    &__top {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }

    &__notify {
      font-size: 12px;
      color: var(--art-gray-500);
    }

    &__title {
      margin-top: 12px;
      font-size: 16px;
      font-weight: 600;
      line-height: 1.5;
      color: var(--art-text-gray-900);
    }

    &__summary {
      margin-top: 8px;
      font-size: 13px;
      line-height: 1.7;
      color: var(--art-gray-600);
    }
  }

  .lv-chip,
  .status-chip {
    display: inline-block;
    padding: 2px 8px;
    font-size: 12px;
    font-weight: 500;
    line-height: 18px;
    border-radius: 4px;
  }

  .ad-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px 20px;
    padding: 16px 0;
    border-bottom: 1px solid var(--art-border-color);

    &__item {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    &__label {
      font-size: 12px;
      color: var(--art-gray-500);
    }

    &__value {
      font-size: 13px;
      color: var(--art-text-gray-900);
      word-break: break-all;

      &.is-mono {
        font-family: var(--art-font-family-mono, monospace);
        font-size: 12px;
        color: var(--art-gray-600);
      }

      &.is-stale {
        font-weight: 600;
        color: var(--el-color-danger);
      }
    }
  }

  .ad-stale-banner {
    display: flex;
    gap: 6px;
    align-items: center;
    padding: 8px 12px;
    margin-top: 12px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-color-danger);
    background-color: rgb(245 108 108 / 10%);
    border-radius: calc(var(--custom-radius) / 2 + 2px);
  }

  .ad-arrow {
    margin: 0 4px;
    font-style: normal;
    color: var(--art-gray-400);
  }

  .ad-section {
    padding-top: 16px;

    &__title {
      display: flex;
      gap: 8px;
      align-items: baseline;
      margin-bottom: 10px;
      font-size: 13px;
      font-weight: 600;
      color: var(--art-text-gray-900);
    }

    &__hint {
      font-size: 12px;
      font-weight: 400;
      color: var(--art-gray-400);
    }
  }

  // 后端生成的多行说明（含命令），必须保留换行与缩进
  .ad-detail {
    padding: 12px 14px;
    margin: 0;
    overflow-x: auto;
    font-family: inherit;
    font-size: 13px;
    line-height: 1.8;
    color: var(--art-gray-700);
    white-space: pre-wrap;
    background-color: var(--art-gray-100);
    border-radius: calc(var(--custom-radius) / 2 + 2px);
  }

  .ad-timeline {
    padding-left: 2px;
  }

  .tl-title {
    font-size: 13px;
    font-weight: 500;
    color: var(--art-text-gray-900);
  }

  .tl-msg {
    margin-top: 2px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--art-gray-500);
  }

  .ad-footer {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }
</style>
