<!-- 采集设置：CPU / 内存 / 网络三个域各自独立 -->
<!-- 三个域对应调度服务里三个独立的 function 计划，各有自己的周期、保留天数与启停； -->
<!-- 告警策略与通知暂无后端接口，保留版式但置灰，避免"看着能改其实不生效"。 -->
<template>
  <div v-loading="loading" class="setting-panel">
    <ElForm label-position="top">
      <!-- 三个采集域：结构完全一致，只有文案与数据源不同 -->
      <section v-for="domain in PERFORMANCE_DOMAINS" :key="domain" class="setting-block">
        <div class="setting-head">
          <div class="setting-head__text">
            <h3>
              {{ PERFORMANCE_DOMAIN_META[domain].label }}
              <ElTag size="small" :type="tagType(domain)" effect="plain">
                {{ tagText(domain) }}
              </ElTag>
            </h3>
            <p>{{ PERFORMANCE_DOMAIN_META[domain].desc }}</p>
          </div>
          <ElSwitch
            v-model="forms[domain].history_enabled"
            :loading="switching === domain"
            :disabled="loading"
            @change="(value) => handleToggle(domain, value)"
          />
        </div>

        <ElAlert
          v-if="!forms[domain].plan_exists"
          class="setting-alert"
          type="warning"
          :closable="false"
          show-icon
          title="采集计划不存在"
        >
          调度服务里没有
          {{ planIdOf(domain) }} 计划（可能被删掉或改名了）。打开开关会用默认参数重建。
        </ElAlert>

        <div class="setting-grid" :class="{ 'is-off': !forms[domain].history_enabled }">
          <div class="setting-field">
            <label>采集周期</label>
            <ElSelect
              v-model="forms[domain].sample_interval_sec"
              :disabled="!forms[domain].history_enabled"
            >
              <ElOption
                v-for="item in SAMPLE_INTERVAL_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </ElSelect>
            <p class="setting-hint">{{ PERFORMANCE_DOMAIN_META[domain].intervalHint }}</p>
          </div>

          <div class="setting-field">
            <label>保留时长</label>
            <ElSelect v-model="forms[domain].keep_days" :disabled="!forms[domain].history_enabled">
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
            <p class="setting-static">{{ estimateSize(domain) }}</p>
            <p class="setting-hint">{{ PERFORMANCE_DOMAIN_META[domain].sizeHint }}</p>
          </div>
        </div>

        <!-- 运行状态：数据来自该域自己的 /status 接口 -->
        <div class="setting-status">
          <span class="setting-status__item">
            <span class="setting-status__label">上次采样</span>
            {{ runtime[domain].last_sample_time || '尚未采集' }}
          </span>
          <span class="setting-status__item">
            <span class="setting-status__label">下次采集</span>
            {{ forms[domain].next_execute_time || '—' }}
          </span>
          <span class="setting-status__item">
            <span class="setting-status__label">已存采样点</span>
            {{ formatCount(runtime[domain].row_count) }}
          </span>
          <span class="setting-status__item">
            <span class="setting-status__label">库文件</span>
            {{ formatBytes(runtime[domain].file_size_bytes) }}
          </span>
        </div>

        <ElAlert
          v-if="runtime[domain].stale"
          class="setting-alert"
          type="warning"
          :closable="false"
          show-icon
          title="采集已中断"
        >
          {{ staleHint(domain) }}
        </ElAlert>
        <ElAlert
          v-else-if="forms[domain].last_err"
          class="setting-alert"
          type="error"
          :closable="false"
          show-icon
          :title="forms[domain].last_err"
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
      <span class="setting-foot__hint">三个采集域的计划各自独立，互不影响</span>
      <div class="setting-foot__actions">
        <ElButton link type="primary" @click="goHistory">查看历史曲线</ElButton>
        <ElButton @click="handleReset">恢复默认</ElButton>
        <ElButton type="primary" :loading="saving" @click="handleSave">保存设置</ElButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ElMessage } from 'element-plus'
  import { useRouter } from 'vue-router'
  import { fetchCpuStatus } from '@/api/monitor-cpu'
  import { fetchMemoryStatus } from '@/api/monitor-memory'
  import { fetchNetworkStatus } from '@/api/monitor-network'
  import {
    fetchMonitorSettings,
    saveMonitorSettings,
    setMonitorDomainEnabled
  } from '@/api/monitor-setting'
  import {
    KEEP_DAYS_OPTIONS,
    PERFORMANCE_DOMAINS,
    PERFORMANCE_DOMAIN_META,
    SAMPLE_INTERVAL_OPTIONS,
    type DomainRuntimeStatus,
    type MonitorDomainSetting,
    type MonitorSettings,
    type PerformanceDomain
  } from '@/entity/monitor-performance'

  const emit = defineEmits<{
    /** 首次加载 / 刷新完成后回传"是否至少有一个域在采集"，父级（日志页横幅）直接使用 */
    (e: 'loaded', anyEnabled: boolean): void
    (e: 'saved', value: MonitorSettings): void
  }>()

  const router = useRouter()

  /** 默认值：与「恢复默认」共用。5 秒 / 7 天，与后端默认值一致 */
  const defaultDomain = (domain: PerformanceDomain): MonitorDomainSetting => ({
    domain,
    label: PERFORMANCE_DOMAIN_META[domain].label,
    history_enabled: true,
    sample_interval_sec: 5,
    keep_days: 7,
    plan_exists: true
  })

  const buildDefaultSettings = (): MonitorSettings => ({
    cpu: defaultDomain('cpu'),
    memory: defaultDomain('memory'),
    network: defaultDomain('network')
  })

  const emptyRuntime = (): DomainRuntimeStatus => ({
    row_count: 0,
    file_size_bytes: 0,
    last_sample_time: '',
    age_seconds: 0,
    stale: false,
    iface_count: 0
  })

  const forms = reactive<MonitorSettings>(buildDefaultSettings())

  /** 数据侧现状：与计划配置分开维护，刷新时由三个 /status 接口分别填充 */
  const runtime = reactive<Record<PerformanceDomain, DomainRuntimeStatus>>({
    cpu: emptyRuntime(),
    memory: emptyRuntime(),
    network: emptyRuntime()
  })

  const loading = ref(false)
  const saving = ref(false)
  /** 正在切换的域，用于只让被点的那个开关转圈 */
  const switching = ref<PerformanceDomain | ''>('')

  /** 行宽按约 170 字节估算（14 列 real/integer + 主键开销，实测 52 万行约 90MB） */
  const BYTES_PER_ROW = 170

  /** 计划 ID 只用于"计划缺失"的提示文案，与调度服务里的文件名一致 */
  const PLAN_IDS: Record<PerformanceDomain, string> = {
    cpu: 'cpu_monitor',
    memory: 'memory_monitor',
    network: 'network_monitor'
  }

  const planIdOf = (domain: PerformanceDomain) => PLAN_IDS[domain]

  const anyEnabled = computed(() => PERFORMANCE_DOMAINS.some((d) => forms[d].history_enabled))

  const tagType = (domain: PerformanceDomain) => {
    if (!forms[domain].plan_exists) {
      return 'warning' as const
    }
    if (runtime[domain].stale) {
      return 'danger' as const
    }
    if (!forms[domain].history_enabled) {
      return 'info' as const
    }
    return 'success' as const
  }

  const tagText = (domain: PerformanceDomain) => {
    if (!forms[domain].plan_exists) {
      return '计划缺失'
    }
    if (runtime[domain].stale) {
      return '采集中断'
    }
    if (!forms[domain].history_enabled) {
      return '已停止'
    }
    return '运行中'
  }

  /**
   * 预计占用。
   *
   * 网络是按网口一行存，所以要乘当前网口数；还没采到网口信息时按 1 个估。
   */
  const estimateSize = (domain: PerformanceDomain) => {
    const form = forms[domain]
    if (!form.history_enabled) {
      return '—'
    }
    const interval = form.sample_interval_sec > 0 ? form.sample_interval_sec : 5
    const keep = form.keep_days > 0 ? form.keep_days : 7
    const rows = (86400 / interval) * keep
    const ifaces = domain === 'network' ? Math.max(1, runtime.network.iface_count ?? 1) : 1
    return formatBytes(rows * BYTES_PER_ROW * ifaces)
  }

  /** 断采提示要区分"这一域没开"和"开了但没数据" */
  const staleHint = (domain: PerformanceDomain) => {
    const form = forms[domain]
    if (!form.history_enabled) {
      return '该域采集已关闭，不会产生新数据。打开开关即可恢复。'
    }
    if (!runtime[domain].last_sample_time) {
      return '还没有任何采样数据。请确认调度服务在运行，且该域的计划处于启用状态。'
    }
    return `超过 ${runtime[domain].age_seconds} 秒没有新数据（预期间隔 ${form.sample_interval_sec} 秒）。请确认调度服务在运行。`
  }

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

  const applySettings = (next: MonitorSettings) => {
    PERFORMANCE_DOMAINS.forEach((domain) => {
      Object.assign(forms[domain], next[domain])
    })
  }

  /**
   * 启停接口返回的是三域完整设置，这里只回填"计划相关"字段。
   *
   * 用户可能正在改另一域的周期还没保存，整体覆盖会把编辑中的值还原成旧值；
   * 而启停本身不改变周期与保留天数，不需要也不应该碰这两项。
   */
  const applyToggleResult = (next: MonitorSettings) => {
    PERFORMANCE_DOMAINS.forEach((domain) => {
      const target = next[domain]
      forms[domain].history_enabled = target.history_enabled
      forms[domain].plan_exists = target.plan_exists
      forms[domain].next_execute_time = target.next_execute_time
      forms[domain].last_execute_time = target.last_execute_time
      forms[domain].last_err = target.last_err
    })
  }

  const applyRuntime = (domain: PerformanceDomain, status: Partial<DomainRuntimeStatus> | null) => {
    if (!status) {
      Object.assign(runtime[domain], emptyRuntime())
      return
    }
    runtime[domain].row_count = status.row_count ?? 0
    runtime[domain].file_size_bytes = status.file_size_bytes ?? 0
    runtime[domain].last_sample_time = status.last_sample_time ?? ''
    runtime[domain].age_seconds = status.age_seconds ?? 0
    runtime[domain].stale = status.stale ?? false
    runtime[domain].iface_count = status.iface_count ?? 0
  }

  /**
   * 拉取设置与三域状态。
   *
   * 状态接口各自独立：某个库还没生成时只把那一域置空，不该让整页失败，
   * 所以用 catch 兜住而不是让 Promise.all 整体 reject。
   */
  const load = async (silent = false) => {
    if (!silent) {
      loading.value = true
    }
    try {
      const [settings, cpu, memory, network] = await Promise.all([
        fetchMonitorSettings(),
        fetchCpuStatus().catch(() => null),
        fetchMemoryStatus().catch(() => null),
        fetchNetworkStatus().catch(() => null)
      ])
      applySettings(settings)
      applyRuntime('cpu', cpu)
      applyRuntime('memory', memory)
      applyRuntime('network', network)
      emit('loaded', anyEnabled.value)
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
  const handleToggle = async (domain: PerformanceDomain, value: string | number | boolean) => {
    // ElSwitch 的 change 回调类型是 string | number | boolean，实际只会给布尔
    const enabled = value === true
    switching.value = domain
    try {
      const next = await setMonitorDomainEnabled({ domain, enabled })
      // 只回填启停相关字段：周期/保留可能正被用户改着还没保存，
      // 用后端返回值整体覆盖会把编辑中的值悄悄还原成旧值。
      applyToggleResult(next)
      ElMessage.success(`${PERFORMANCE_DOMAIN_META[domain].label}已${enabled ? '开启' : '停止'}`)
      emit('loaded', anyEnabled.value)
    } catch {
      // 失败要回滚开关，否则界面显示"已开启"但计划还是停的
      forms[domain].history_enabled = !enabled
    } finally {
      switching.value = ''
    }
  }

  const handleSave = async () => {
    // 只提交"已有计划或已开启"的域：否则给用户从没配置过的域凭空建出计划文件
    const items = PERFORMANCE_DOMAINS.filter(
      (domain) => forms[domain].plan_exists || forms[domain].history_enabled
    ).map((domain) => ({
      domain,
      interval_sec: forms[domain].sample_interval_sec,
      keep_days: forms[domain].keep_days
    }))

    if (items.length === 0) {
      ElMessage.warning('没有需要保存的采集项')
      return
    }

    saving.value = true
    try {
      const next = await saveMonitorSettings(items)
      applySettings(next)
      ElMessage.success('设置已保存')
      await load(true)
      emit('saved', next)
    } catch {
      // 保留后端原文：间隔非法、调度服务未启动、计划名冲突的提示各不相同，
      // 统一改写成"保存失败"会让用户无从下手。
    } finally {
      saving.value = false
    }
  }

  const handleReset = () => {
    PERFORMANCE_DOMAINS.forEach((domain) => {
      forms[domain].sample_interval_sec = 5
      forms[domain].keep_days = 7
    })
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
