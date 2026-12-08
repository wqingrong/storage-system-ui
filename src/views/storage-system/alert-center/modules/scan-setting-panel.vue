<!--
  巡检参数。

  这些参数决定"多快算真的坏了"和"多久重复提醒一次"，
  是告警风暴的闸门，所以每一项都写清楚调大调小会有什么后果，
  而不是只给一个数字框。

  保存即生效：下一轮巡检（≤1 分钟）就按新参数判定，不需要重启服务。
-->
<template>
  <div class="scan-setting">
    <ElCard shadow="never" class="ss-card">
      <div class="ss-head">
        <div>
          <h3>抖动与推送抑制</h3>
          <p>
            巡检每 1 分钟一轮。轮数 × 1 分钟就是判定延迟：调大更抗抖动但更迟钝，调小更快但容易误报。
          </p>
        </div>
        <div class="ss-head__actions">
          <ElButton size="small" @click="fillDefault">填入建议值</ElButton>
          <ElButton size="small" @click="loadConfig">重新读取</ElButton>
          <ElButton size="small" type="primary" :loading="saving" @click="handleSave">
            保存
          </ElButton>
        </div>
      </div>

      <div v-loading="loading" class="ss-grid">
        <div v-for="item in FIELDS" :key="item.key" class="ss-item">
          <div class="ss-item__head">
            <span class="ss-item__label">{{ item.label }}</span>
            <span class="ss-item__range">{{ item.min }} ~ {{ item.max }} {{ item.unit }}</span>
          </div>
          <div class="ss-item__input">
            <ElInputNumber
              v-model="form[item.key]"
              :min="item.min"
              :max="item.max"
              :step="1"
              size="small"
              controls-position="right"
            />
            <span class="ss-item__unit">{{ item.unit }}</span>
          </div>
          <p class="ss-item__hint">{{ item.hint }}</p>
        </div>
      </div>

      <div class="ss-foot">
        <span class="ss-foot__text">
          建议值：坏 2 轮确认、好 3 轮恢复、容量 2% 滞回，配合 1 分钟巡检即降级约 2
          分钟判定、恢复约 3 分钟判定。
        </span>
        <span v-if="updatedAt" class="ss-foot__time"
          >上次保存 {{ formatAlertTime(updatedAt) }}</span
        >
      </div>
    </ElCard>

    <ElCard shadow="never" class="ss-card">
      <div class="ss-head">
        <div>
          <h3>按级别重提醒</h3>
          <p>
            同一条告警首次推送之后，按级别决定多久再提醒一次、最多提醒几次。
            级别越严重间隔越短；间隔或次数填 0 表示该级别只推首次。
          </p>
        </div>
        <div class="ss-head__actions">
          <ElButton size="small" type="primary" :loading="saving" @click="handleSave">
            保存
          </ElButton>
        </div>
      </div>

      <div v-loading="loading" class="rp-table">
        <div class="rp-row rp-row--head">
          <span>级别</span>
          <span>重提醒间隔</span>
          <span>次数上限</span>
          <span>实际节奏</span>
        </div>
        <div v-for="lv in REPEAT_LEVELS" :key="lv.level" class="rp-row">
          <span class="rp-level" :class="lv.cls">{{ lv.label }}</span>
          <div class="rp-input">
            <ElInputNumber
              v-model="form[lv.minKey]"
              :min="0"
              :max="10080"
              :step="1"
              size="small"
              controls-position="right"
            />
            <span class="rp-unit">分钟</span>
          </div>
          <div class="rp-input">
            <ElInputNumber
              v-model="form[lv.maxKey]"
              :min="0"
              :max="50"
              :step="1"
              size="small"
              controls-position="right"
            />
            <span class="rp-unit">次</span>
          </div>
          <span class="rp-beat">
            {{ beatText(form[lv.minKey], form[lv.maxKey]) }}
          </span>
        </div>
        <p class="rp-note">
          间隔上限 10080 分钟（7 天），次数上限 50。恢复通知不受此限制，池恢复时总会单独推一条。
        </p>
      </div>
    </ElCard>
  </div>
</template>

<script setup lang="ts">
  import { onMounted, reactive, ref } from 'vue'
  import { ElMessage } from 'element-plus'
  import { fetchAlertConfig, saveAlertConfig } from '@/api/alert-manager'
  import type { AlertConfig } from '@/entity/alert'
  import { formatAlertTime } from '@/utils/tools'

  type FieldKey = keyof Omit<AlertConfig, 'updated_at'>

  interface FieldMeta {
    key: FieldKey
    label: string
    unit: string
    min: number
    max: number
    hint: string
  }

  /**
   * 取值范围必须与后端 Normalize 一致。
   * 前端限死区间只是省得用户白填一次再被后端悄悄改回默认值。
   */
  const FIELDS: FieldMeta[] = [
    {
      key: 'confirm_rounds',
      label: '向坏确认轮数',
      unit: '轮',
      min: 1,
      max: 6,
      hint: '连续几轮检出异常才算真的坏。调小反应快但单次命令抖动就会误报。'
    },
    {
      key: 'recover_rounds',
      label: '恢复确认轮数',
      unit: '轮',
      min: 1,
      max: 12,
      hint: '连续几轮正常才判定恢复。建议比向坏多一轮：宁可晚点报好，也别报好之后又坏。'
    },
    {
      key: 'capacity_hysteresis',
      label: '容量恢复滞回',
      unit: '%',
      min: 0,
      max: 10,
      hint: '水位回落到阈值以下多少才解除容量告警，避免在阈值线上反复触发。'
    },
    {
      key: 'collect_fail_rounds',
      label: '采集失败判未知',
      unit: '轮',
      min: 1,
      max: 12,
      hint: '连续几轮采集失败就把池状态判为 UNKNOWN。采集失败不等于池坏了，所以要给足重试。'
    },
    {
      key: 'missing_rounds',
      label: '池缺失判定',
      unit: '轮',
      min: 1,
      max: 6,
      hint: '已注册的池在系统里连续几轮完全查不到才判"池丢失"。'
    },
    {
      key: 'op_silence_min',
      label: '操作静默窗口',
      unit: '分钟',
      min: 0,
      max: 120,
      hint: '人为发起创建/扩容/重建后，这段时间内的状态变化不推送，避免把自己的操作当成故障。'
    },
    {
      key: 'global_rate_limit',
      label: '每分钟推送上限',
      unit: '条',
      min: 5,
      max: 200,
      hint: '整机每分钟最多推多少条，防止大面积故障时把前端刷爆。超出的只落库不推送。'
    }
  ]

  /**
   * 按级别的重提醒策略：三档各自独立的间隔与次数。
   *
   * 之前只有一套 360 分钟且只对 CRITICAL 生效，INFO/WARN 永远只弹第一次；
   * 现在「提示」按天、「警告」按 6 小时、「严重」按 2 小时，都能单独改。
   */
  interface RepeatLevelMeta {
    level: 'INFO' | 'WARN' | 'CRITICAL'
    label: string
    cls: string
    minKey: 'repeat_info_min' | 'repeat_warn_min' | 'repeat_critical_min'
    maxKey: 'repeat_info_max' | 'repeat_warn_max' | 'repeat_critical_max'
    hint: string
  }

  const REPEAT_LEVELS: RepeatLevelMeta[] = [
    {
      level: 'INFO',
      label: '提示',
      cls: 'info',
      minKey: 'repeat_info_min',
      maxKey: 'repeat_info_max',
      hint: '状态通知类，长期存在也不影响读写。默认一天一次，够用了。'
    },
    {
      level: 'WARN',
      label: '警告',
      cls: 'warn',
      minKey: 'repeat_warn_min',
      maxKey: 'repeat_warn_max',
      hint: '池降级、单盘故障但仍有冗余。默认六小时一次，别让人忘了它还没修。'
    },
    {
      level: 'CRITICAL',
      label: '严重',
      cls: 'critical',
      minKey: 'repeat_critical_min',
      maxKey: 'repeat_critical_max',
      hint: '数据面临风险，默认两小时一次，覆盖一整天。'
    }
  ]

  /** 与后端 DefaultAlertConfig 保持一致的出厂建议值 */
  const DEFAULT_VALUES: Record<FieldKey, number> = {
    confirm_rounds: 2,
    recover_rounds: 3,
    capacity_hysteresis: 2,
    collect_fail_rounds: 3,
    missing_rounds: 2,
    repeat_info_min: 1440,
    repeat_info_max: 3,
    repeat_warn_min: 360,
    repeat_warn_max: 6,
    repeat_critical_min: 120,
    repeat_critical_max: 12,
    op_silence_min: 15,
    global_rate_limit: 20
  }

  /** 表单里所有会提交的键：网格字段 + 三档重提醒 */
  const ALL_KEYS: FieldKey[] = [
    ...FIELDS.map((f) => f.key),
    ...REPEAT_LEVELS.flatMap((lv) => [lv.minKey, lv.maxKey] as FieldKey[])
  ]

  const loading = ref(false)
  const saving = ref(false)
  const updatedAt = ref('')

  const form = reactive<Record<FieldKey, number>>({ ...DEFAULT_VALUES })

  const apply = (cfg: AlertConfig | null) => {
    if (!cfg) {
      return
    }
    // 只遍历 ALL_KEYS：表单里有、后端没返回的键保持默认值，不会被写成 undefined
    ALL_KEYS.forEach((key) => {
      const value = cfg[key]
      form[key] = typeof value === 'number' ? value : DEFAULT_VALUES[key]
    })
    updatedAt.value = cfg.updated_at ?? ''
  }

  const loadConfig = async () => {
    loading.value = true
    try {
      apply(await fetchAlertConfig())
    } catch {
      // http 层已提示，保持当前表单内容
    } finally {
      loading.value = false
    }
  }

  const fillDefault = () => {
    Object.assign(form, DEFAULT_VALUES)
    ElMessage.info('已填入建议值，需要点「保存」才生效')
  }

  /** 分钟数转成人能读的写法："1440" 比 "1 天" 难核对得多 */
  const humanMinutes = (m: number) => {
    if (m <= 0) {
      return '—'
    }
    if (m % 1440 === 0) {
      return `${m / 1440} 天`
    }
    if (m % 60 === 0) {
      return `${m / 60} 小时`
    }
    if (m > 60) {
      return `${Math.floor(m / 60)} 小时 ${m % 60} 分`
    }
    return `${m} 分钟`
  }

  /** 一行之内说清"多久提醒一次、总共几次"，避免用户只看数字想象不出行为 */
  const beatText = (min: number, max: number) => {
    if (min <= 0 || max <= 0) {
      return '只推首次，不重提醒'
    }
    return `每 ${humanMinutes(min)} 提醒一次，最多 ${max} 次`
  }

  const handleSave = async () => {
    saving.value = true
    try {
      const saved = await saveAlertConfig({ ...form, updated_at: updatedAt.value })
      apply(saved)
      ElMessage.success('已保存，下一轮巡检生效')
    } catch {
      // http 层已提示
    } finally {
      saving.value = false
    }
  }

  onMounted(loadConfig)
</script>

<style lang="scss" scoped>
  .scan-setting {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .ss-card {
    border: 1px solid var(--art-card-border);
    border-radius: calc(var(--custom-radius) + 4px);
    box-shadow: none;
  }

  .ss-head {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    align-items: flex-start;
    justify-content: space-between;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--art-border-color);

    h3 {
      font-size: 16px;
      font-weight: 600;
      color: var(--art-text-gray-900);
    }

    p {
      max-width: 620px;
      margin-top: 6px;
      font-size: 12px;
      line-height: 1.7;
      color: var(--art-gray-500);
    }

    &__actions {
      display: flex;
      gap: 8px;
      align-items: center;
    }
  }

  .ss-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px 24px;
    padding: 20px 0;
  }

  .ss-item {
    display: flex;
    flex-direction: column;
    gap: 8px;

    &__head {
      display: flex;
      gap: 8px;
      align-items: baseline;
      justify-content: space-between;
    }

    &__label {
      font-size: 13px;
      font-weight: 500;
      color: var(--art-text-gray-900);
    }

    &__range {
      font-size: 12px;
      color: var(--art-gray-400);
    }

    &__input {
      display: flex;
      gap: 8px;
      align-items: center;
    }

    &__unit {
      font-size: 12px;
      color: var(--art-gray-500);
    }

    &__hint {
      font-size: 12px;
      line-height: 1.7;
      color: var(--art-gray-500);
    }
  }

  .ss-foot {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    padding-top: 14px;
    border-top: 1px solid var(--art-border-color);

    &__text {
      font-size: 12px;
      line-height: 1.7;
      color: var(--art-gray-500);
    }

    &__time {
      font-size: 12px;
      color: var(--art-gray-400);
    }
  }

  /* 按级别重提醒：一行一级别，列固定宽度，保证三行的输入框上下对齐 */
  .rp-table {
    padding-top: 8px;
  }

  .rp-row {
    display: grid;
    grid-template-columns: 96px 168px 148px minmax(0, 1fr);
    gap: 16px;
    align-items: center;
    padding: 12px 0;
    border-bottom: 1px solid var(--art-border-color);

    &:last-of-type {
      border-bottom: none;
    }

    &--head {
      padding: 10px 0;
      font-size: 12px;
      color: var(--art-gray-400);

      span {
        font-weight: 400;
      }
    }
  }

  .rp-level {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 64px;
    height: 24px;
    font-size: 12px;
    border-radius: 4px;

    &.info {
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
    }

    &.warn {
      color: var(--el-color-warning);
      background: var(--el-color-warning-light-9);
    }

    &.critical {
      color: var(--el-color-danger);
      background: var(--el-color-danger-light-9);
    }
  }

  .rp-input {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .rp-unit {
    font-size: 12px;
    color: var(--art-gray-500);
  }

  .rp-beat {
    font-size: 12px;
    line-height: 1.7;
    color: var(--art-gray-500);
  }

  .rp-note {
    padding-top: 12px;
    font-size: 12px;
    line-height: 1.7;
    color: var(--art-gray-400);
  }

  @media (width <= 1200px) {
    .ss-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (width <= 720px) {
    .ss-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    /* 窄屏下把「级别 | 间隔 | 次数 | 节奏」压成两列，节奏说明换行占满 */
    .rp-row {
      grid-template-columns: 84px minmax(0, 1fr);
      row-gap: 10px;

      &--head {
        display: none;
      }
    }

    .rp-beat {
      grid-column: 1 / -1;
    }
  }
</style>
