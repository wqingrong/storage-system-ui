<!--
  巡检参数。

  这些参数决定"多快算真的坏了"和"多久重复提醒一次"，
  是告警风暴的闸门，所以每一项都写清楚调大调小会有什么后果，
  而不是只给一个数字框。

  保存即生效：下一轮巡检（≤5 分钟）就按新参数判定，不需要重启服务。
-->
<template>
  <div class="scan-setting">
    <ElCard shadow="never" class="ss-card">
      <div class="ss-head">
        <div>
          <h3>抖动与推送抑制</h3>
          <p>
            巡检每 5 分钟一轮。轮数 × 5 分钟就是判定延迟：调大更抗抖动但更迟钝，调小更快但容易误报。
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
          建议值：坏 2 轮确认、好 3 轮恢复、容量 2% 滞回，配合 5 分钟巡检即降级约 10
          分钟判定、恢复约 15 分钟判定。
        </span>
        <span v-if="updatedAt" class="ss-foot__time"
          >上次保存 {{ formatAlertTime(updatedAt) }}</span
        >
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
      key: 'repeat_interval_min',
      label: '重提醒间隔',
      unit: '分钟',
      min: 0,
      max: 1440,
      hint: '未恢复的告警多久再提醒一次。0 表示只在首次推送，不再重复。'
    },
    {
      key: 'repeat_max',
      label: '重提醒次数上限',
      unit: '次',
      min: 0,
      max: 20,
      hint: '同一条告警最多重复推送几次。0 表示不重提醒，恢复时仍会单独推一条恢复消息。'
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

  /** 与后端 DefaultAlertConfig 保持一致的出厂建议值 */
  const DEFAULT_VALUES: Record<FieldKey, number> = {
    confirm_rounds: 2,
    recover_rounds: 3,
    capacity_hysteresis: 2,
    collect_fail_rounds: 3,
    missing_rounds: 2,
    repeat_interval_min: 360,
    repeat_max: 5,
    op_silence_min: 15,
    global_rate_limit: 20
  }

  const loading = ref(false)
  const saving = ref(false)
  const updatedAt = ref('')

  const form = reactive<Record<FieldKey, number>>({ ...DEFAULT_VALUES })

  const apply = (cfg: AlertConfig | null) => {
    if (!cfg) {
      return
    }
    FIELDS.forEach((field) => {
      const value = cfg[field.key]
      form[field.key] = typeof value === 'number' ? value : DEFAULT_VALUES[field.key]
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

  @media (width <= 1200px) {
    .ss-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (width <= 720px) {
    .ss-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
