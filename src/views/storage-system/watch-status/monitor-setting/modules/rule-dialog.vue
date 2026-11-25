<!-- 新增 / 编辑规则 -->
<!-- 阈值单位跟着指标走：选「磁盘温度」自动变 ℃，选 RAID 状态时隐藏阈值输入 -->
<template>
  <ElDialog
    :model-value="modelValue"
    :title="isEdit ? '编辑规则' : '新增规则'"
    width="560px"
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
    @closed="handleClosed"
  >
    <ElForm ref="formRef" :model="form" :rules="formRules" label-width="96px">
      <ElFormItem label="类别" prop="category">
        <ElRadioGroup v-model="form.category">
          <ElRadioButton value="system">系统</ElRadioButton>
          <ElRadioButton value="service">服务</ElRadioButton>
          <ElRadioButton value="lvm">LVM</ElRadioButton>
          <ElRadioButton value="storage">存储空间</ElRadioButton>
        </ElRadioGroup>
      </ElFormItem>

      <ElFormItem label="规则名称" prop="name">
        <ElInput
          v-model="form.name"
          placeholder="如：CPU 使用率告警"
          maxlength="40"
          show-word-limit
        />
      </ElFormItem>

      <ElFormItem label="监控对象" prop="target">
        <ElInput v-model="form.target" placeholder="整机 / tank / sdb / vg_data" />
      </ElFormItem>

      <ElFormItem label="触发条件" prop="metric">
        <div class="condition-row">
          <ElSelect
            v-model="form.metric"
            placeholder="指标"
            style="width: 160px"
            @change="handleMetricChange"
          >
            <ElOption
              v-for="(label, key) in MONITOR_METRIC_MAP"
              :key="key"
              :label="label"
              :value="key"
            />
          </ElSelect>
          <ElSelect v-model="form.operator" style="width: 90px">
            <ElOption label="大于" value=">" />
            <ElOption label="大于等于" value=">=" />
            <ElOption label="小于" value="<" />
            <ElOption label="小于等于" value="<=" />
            <ElOption label="等于" value="==" />
          </ElSelect>
          <ElInputNumber
            v-if="showThreshold"
            v-model="form.threshold"
            :min="0"
            :max="9999"
            controls-position="right"
            style="width: 120px"
          />
          <span v-if="showThreshold" class="condition-unit">{{ form.unit }}</span>
        </div>
      </ElFormItem>

      <ElFormItem label="检测周期">
        <ElSelect v-model="form.period" style="width: 160px">
          <ElOption label="1 分钟" value="1 分钟" />
          <ElOption label="5 分钟" value="5 分钟" />
          <ElOption label="10 分钟" value="10 分钟" />
          <ElOption label="30 分钟" value="30 分钟" />
        </ElSelect>
      </ElFormItem>

      <ElFormItem label="告警级别">
        <ElSelect v-model="form.level" style="width: 160px">
          <ElOption label="提示" value="info" />
          <ElOption label="警告" value="warning" />
          <ElOption label="严重" value="error" />
        </ElSelect>
      </ElFormItem>

      <ElFormItem label="启用">
        <ElSwitch v-model="form.enabled" />
        <span class="form-hint">关闭后规则保留但不参与检测</span>
      </ElFormItem>
    </ElForm>

    <template #footer>
      <ElButton @click="emit('update:modelValue', false)">取消</ElButton>
      <ElButton type="primary" :loading="saving" @click="handleSubmit">保存</ElButton>
    </template>
  </ElDialog>
</template>

<script setup lang="ts">
  import { ElMessage } from 'element-plus'
  import type { FormInstance, FormRules } from 'element-plus'
  import { MONITOR_METRIC_MAP, type MonitorRule } from '@/entity/monitor-setting'
  import { saveMonitorRule } from '../mock'

  const props = defineProps<{
    modelValue: boolean
    /** 传入表示编辑，null 表示新增 */
    rule: MonitorRule | null
  }>()

  const emit = defineEmits<{
    (e: 'update:modelValue', value: boolean): void
    (e: 'saved'): void
  }>()

  const formRef = ref<FormInstance>()
  const saving = ref(false)
  const isEdit = computed(() => Boolean(props.rule?.id))

  /** 指标 → 默认单位，切换指标时自动带出 */
  const METRIC_UNIT: Record<string, string> = {
    cpu_usage: '%',
    mem_usage: '%',
    disk_temp: '℃',
    pool_usage: '%',
    vg_free: '%',
    raid_status: '',
    io_util: '%',
    service_status: ''
  }

  const createEmptyForm = (): MonitorRule => ({
    id: '',
    enabled: true,
    name: '',
    category: 'system',
    target: '整机',
    metric: 'cpu_usage',
    operator: '>',
    threshold: 60,
    unit: '%',
    period: '1 分钟',
    level: 'warning',
    last_trigger: ''
  })

  const form = reactive<MonitorRule>(createEmptyForm())

  /** raid_status / service_status 是状态类指标，没有数值阈值 */
  const showThreshold = computed(
    () => form.metric !== 'raid_status' && form.metric !== 'service_status'
  )

  const formRules: FormRules = {
    category: [{ required: true, message: '请选择类别', trigger: 'change' }],
    name: [{ required: true, message: '请输入规则名称', trigger: 'blur' }],
    target: [{ required: true, message: '请输入监控对象', trigger: 'blur' }],
    metric: [{ required: true, message: '请选择指标', trigger: 'change' }]
  }

  const handleMetricChange = (metric: string) => {
    form.unit = METRIC_UNIT[metric] ?? ''
    if (metric === 'raid_status' || metric === 'service_status') {
      form.threshold = 1
    }
  }

  /** 打开时把传入的规则同步进表单（编辑）或重置为空表单（新增） */
  watch(
    () => props.modelValue,
    (visible) => {
      if (!visible) {
        return
      }
      Object.assign(form, props.rule ? { ...props.rule } : createEmptyForm())
    },
    { immediate: true }
  )

  const handleSubmit = async () => {
    const valid = await formRef.value?.validate().catch(() => false)
    if (!valid) {
      return
    }
    saving.value = true
    try {
      const payload: MonitorRule = {
        ...form,
        threshold: showThreshold.value ? form.threshold : 0,
        unit: showThreshold.value ? form.unit : ''
      }
      await saveMonitorRule(payload)
      ElMessage.success(isEdit.value ? '规则已更新' : '规则已创建')
      emit('update:modelValue', false)
      emit('saved')
    } finally {
      saving.value = false
    }
  }

  const handleClosed = () => {
    formRef.value?.clearValidate()
  }
</script>
