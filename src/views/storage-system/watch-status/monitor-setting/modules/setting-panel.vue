<!-- 采集设置：CPU 采集 / 运行状态 / 告警记录策略 / 站内通知 -->
<!-- CPU 采集项已接主服务：读写的是调度服务里的 function 计划（cpu_monitor）； -->
<!-- 告警策略与通知暂无后端接口，保留版式但置灰，避免"看着能改其实不生效"。 -->
<template>
  <div v-loading="loading" class="setting-panel">
    <ElForm :model="form" label-position="top">
      <!-- CPU 采集 -->
      <section class="setting-block">
        <div class="setting-head">
          <div class="setting-head__text">
            <h3>CPU 采集</h3>
            <p>
              开启后按采集周期把 CPU 使用率、iowait、负载写入本地库，可在「CPU
              历史曲线」页回看；关闭后定时计划停止执行，不再产生新数据，已采集的历史仍会保留。
            </p>
          </div>
          <ElSwitch
            v-model="form.history_enabled"
            :loading="switching"
            :disabled="!form.plan_exists || loading"
            @change="handleToggle"
          />
        </div>

        <ElAlert
          v-if="!form.plan_exists"
          class="setting-alert"
          type="warning"
          :closable="false"
          show-icon
          title="采集计划不存在"
        >
          调度服务里没有 cpu_monitor 计划（可能被删掉或改名了）。打开开关会用默认参数重建。
        </ElAlert>

        <div class="setting-grid" :class="{ 'is-off': !form.history_enabled }">
          <div class="setting-field">
            <label>采集周期</label>
            <ElSelect v-model="form.sample_interval_sec" :disabled="!form.history_enabled">
              <ElOption
                v-for="item in SAMPLE_INTERVAL_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </ElSelect>
            <p class="setting-hint">周期越短曲线越细，磁盘占用也越大。</p>
          </div>

          <div class="setting-field">
            <label>保留时长</label>
            <ElSelect v-model="form.keep_days" :disabled="!form.history_enabled">
              <ElOption
                v-for="item in KEEP_DAYS_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </ElSelect>
            <p class="setting-hint">超出保留期的采样点每小时清理一次。</p>
          </div>

          <div class="setting-field">
            <label>预计占用</label>
            <p class="setting-static">{{ estimateSize }}</p>
            <p class="setting-hint">按单条约 170 字节估算，实际以库文件大小为准。</p>
          </div>
        </div>
      </section>

      <!-- 运行状态 -->
      <section class="setting-block">
        <div class="setting-head">
          <div class="setting-head__text">
            <h3>运行状态</h3>
            <p>数据来自调度服务写入的 cpu.db，本页只读，不参与采样。</p>
          </div>
          <ElButton link type="primary" @click="goHistory">查看历史曲线</ElButton>
        </div>

        <div class="setting-grid">
          <div class="setting-field">
            <label>上次采样</label>
            <p class="setting-static">{{ status.last_sample_time || '尚未采集' }}</p>
          </div>
          <div class="setting-field">
            <label>下次采集</label>
            <p class="setting-static">{{ status.next_execute_time || '—' }}</p>
          </div>
          <div class="setting-field">
            <label>已存采样点</label>
            <p class="setting-static">{{ formatCount(status.row_count) }}</p>
          </div>
        </div>

        <ElAlert
          v-if="status.stale"
          class="setting-alert"
          type="warning"
          :closable="false"
          show-icon
          title="采集已中断"
        >
          {{ staleHint }}
        </ElAlert>
        <ElAlert
          v-else-if="form.last_err"
          class="setting-alert"
          type="error"
          :closable="false"
          show-icon
          :title="form.last_err"
        />
      </section>

      <!-- 记录策略（后端未接入） -->
      <section class="setting-block">
        <div class="setting-head">
          <div class="setting-head__text">
            <h3>
              告警记录策略
              <ElTag size="small" type="info" effect="plain">待接入</ElTag>
            </h3>
            <p
              >控制什么情况下写告警日志、多久重复一次，避免同一问题刷屏。告警库尚未建表，暂不可配置。</p
            >
          </div>
        </div>

        <div class="setting-grid is-two is-off">
          <div class="setting-field">
            <label>记录级别下限</label>
            <ElSelect :model-value="'warning'" disabled>
              <ElOption label="全部（提示及以上）" value="all" />
              <ElOption label="警告及以上" value="warning" />
              <ElOption label="仅严重" value="error" />
            </ElSelect>
          </div>

          <div class="setting-field">
            <label>同一规则静默期</label>
            <ElSelect :model-value="15" disabled>
              <ElOption label="5 分钟" :value="5" />
              <ElOption label="15 分钟" :value="15" />
              <ElOption label="30 分钟" :value="30" />
              <ElOption label="60 分钟" :value="60" />
            </ElSelect>
          </div>
        </div>
      </section>

      <!-- 通知（后端未接入） -->
      <section class="setting-block">
        <div class="setting-head">
          <div class="setting-head__text">
            <h3>
              站内通知
              <ElTag size="small" type="info" effect="plain">待接入</ElTag>
            </h3>
            <p
              >日志与通知相互独立：关闭通知后，记录仍会写入日志。通知通道尚未接入，开关暂不可用。</p
            >
          </div>
          <ElSwitch :model-value="true" disabled />
        </div>
      </section>
    </ElForm>

    <div class="setting-foot">
      <span class="setting-foot__hint"> 上次执行：{{ status.last_execute_time || '—' }} </span>
      <div class="setting-foot__actions">
        <ElButton @click="handleReset">恢复默认</ElButton>
        <ElButton type="primary" :loading="saving" @click="handleSave">保存设置</ElButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ElMessage } from 'element-plus'
  import { useRouter } from 'vue-router'
  import { fetchCpuStatus, saveMonitorSetting, setMonitorHistoryEnabled } from '@/api/monitor-cpu'
  import {
    KEEP_DAYS_OPTIONS,
    SAMPLE_INTERVAL_OPTIONS,
    type CpuStatus,
    type MonitorSetting
  } from '@/entity/monitor-cpu'

  const emit = defineEmits<{
    /** 首次加载 / 刷新完成后回传开关值，父级（日志页横幅）不用再单独请求一次 */
    (e: 'loaded', enabled: boolean): void
    (e: 'saved', value: MonitorSetting): void
  }>()

  const router = useRouter()

  /** 默认值：与「恢复默认」共用一份。5 秒 / 7 天，与后端默认值一致 */
  const DEFAULT_SETTING: MonitorSetting = {
    history_enabled: true,
    sample_interval_sec: 5,
    keep_days: 7,
    plan_exists: true
  }

  const form = reactive<MonitorSetting>({ ...DEFAULT_SETTING })

  /** 完整状态（含库体积、最后采样时间），只用于展示，不参与编辑 */
  const status = reactive<CpuStatus>({
    db_path: '',
    file_size_bytes: 0,
    schema_version: 0,
    row_count: 0,
    last_sample_ts: 0,
    last_sample_time: '',
    age_seconds: 0,
    stale: false,
    history_enabled: true,
    plan_exists: true,
    sample_interval_sec: 5,
    keep_days: 7
  })

  const loading = ref(false)
  const saving = ref(false)
  const switching = ref(false)

  /** 行宽按约 170 字节估算（14 列 real/integer + 主键开销，实测 52 万行约 90MB） */
  const BYTES_PER_ROW = 170

  const estimateSize = computed(() => {
    if (!form.history_enabled) {
      return '—'
    }
    const interval = form.sample_interval_sec > 0 ? form.sample_interval_sec : 5
    const rows = (86400 / interval) * (form.keep_days > 0 ? form.keep_days : 7)
    return formatBytes(rows * BYTES_PER_ROW)
  })

  /** 断采提示要区分"没开采集"和"开了但没数据" */
  const staleHint = computed(() => {
    if (!form.history_enabled) {
      return '采集已关闭，不会产生新数据。打开开关即可恢复。'
    }
    if (!status.last_sample_time) {
      return '还没有任何采样数据。请确认调度服务在运行，且计划处于启用状态。'
    }
    return `超过 ${status.age_seconds} 秒没有新数据（预期间隔 ${form.sample_interval_sec} 秒）。请确认调度服务在运行。`
  })

  const formatBytes = (bytes: number) => {
    if (!bytes || bytes <= 0) {
      return '0 B'
    }
    if (bytes >= 1024 * 1024 * 1024) {
      return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`
    }
    if (bytes >= 1024 * 1024) {
      return `${Math.round(bytes / 1024 / 1024)} MB`
    }
    return `${Math.max(1, Math.round(bytes / 1024))} KB`
  }

  const formatCount = (n: number) => {
    if (!n) {
      return '0'
    }
    return n >= 10000 ? `${(n / 10000).toFixed(1)} 万` : String(n)
  }

  /** 拉取状态并同步到表单 */
  const load = async (silent = false) => {
    if (!silent) {
      loading.value = true
    }
    try {
      const data = await fetchCpuStatus()
      Object.assign(status, data)
      form.history_enabled = data.history_enabled
      form.sample_interval_sec = data.sample_interval_sec
      form.keep_days = data.keep_days
      form.plan_exists = data.plan_exists
      form.next_execute_time = data.next_execute_time
      form.last_execute_time = data.last_execute_time
      form.last_err = data.last_err
      emit('loaded', form.history_enabled)
    } catch {
      // http 层已经提示过错误，这里只保证页面不卡在 loading
    } finally {
      loading.value = false
    }
  }

  /**
   * 启停是独立接口、立即生效：开关本身就是一个动作，
   * 不做"改了开关再点保存"的双击操作，避免用户以为已经生效其实没有。
   */
  const handleToggle = async (value: string | number | boolean) => {
    // ElSwitch 的 change 回调类型是 string | number | boolean，实际只会给布尔
    const enabled = value === true
    switching.value = true
    try {
      const next = await setMonitorHistoryEnabled({ enabled })
      applySetting(next)
      ElMessage.success(enabled ? '已开启采集' : '已停止采集')
      await load(true)
    } catch {
      // 失败要回滚开关，否则界面显示"已开启"但计划还是停的
      form.history_enabled = !enabled
    } finally {
      switching.value = false
    }
  }

  const handleSave = async () => {
    saving.value = true
    try {
      const next = await saveMonitorSetting({
        interval_sec: form.sample_interval_sec,
        keep_days: form.keep_days
      })
      applySetting(next)
      ElMessage.success('设置已保存')
      await load(true)
    } catch {
      // 保留后端原文：间隔非法、调度服务未启动、计划名冲突的提示各不相同，
      // 统一改写成"保存失败"会让用户无从下手。
    } finally {
      saving.value = false
    }
  }

  const applySetting = (next: MonitorSetting) => {
    form.history_enabled = next.history_enabled
    form.sample_interval_sec = next.sample_interval_sec
    form.keep_days = next.keep_days
    form.plan_exists = next.plan_exists
    form.next_execute_time = next.next_execute_time
    form.last_execute_time = next.last_execute_time
    form.last_err = next.last_err
    emit('saved', { ...form })
  }

  const handleReset = () => {
    form.sample_interval_sec = DEFAULT_SETTING.sample_interval_sec
    form.keep_days = DEFAULT_SETTING.keep_days
    ElMessage.info('已恢复默认值，记得保存')
  }

  const goHistory = () => {
    // 历史曲线页按维度切换，CPU 是其中一个 Tab，路由本身不再区分维度
    router.push('/watch-status/monitor-history')
  }

  const refresh = () => load()

  onMounted(() => load())

  defineExpose({ refresh })
</script>
