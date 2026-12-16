<template>
  <div class="disk-manager">
    <div class="menu-container">
      <ElSpace wrap>
        <ElButton :loading="healthChecking" :disabled="healthChecking" @click="handleHealthCheck">
          {{ healthChecking ? '正在检测中...' : '健康检测' }}
        </ElButton>
        <ElButton>状态信息</ElButton>
        <ElButton @click="handleCreateStoragePool">创建存储池</ElButton>
        <ElButton @click="handleCreateZpool">创建Zpool</ElButton>
        <span
          v-if="healthStatusText"
          class="health-status-text"
          :class="{ 'is-error': showHealthError }"
        >
          {{ healthStatusText }}
        </span>
      </ElSpace>
    </div>
    <DiskDetail ref="diskDetailRef" />
    <CreateStoragePoll v-model:visible="createPollDialogVisible" />
    <CreateZPool v-model:visible="createZPoolDialogVisible" />
  </div>
</template>

<script setup lang="ts">
  import { ElMessage } from 'element-plus'
  import DiskDetail from './modules/disk-detail.vue'
  import CreateStoragePoll from './modules/create-storage-poll.vue'
  import CreateZPool from './modules/create-zpool.vue'
  import { fetchGetDiskHealthCheckStatus, fetchTriggerDiskHealthCheck } from '@/api/system-manage'
  import { Disk } from '@/typings/disk'

  defineOptions({ name: 'DiskManager' })

  /** 轮询间隔：只有上一次状态仍为 running 时才预约下一次请求，检测结束立即停止 */
  const HEALTH_POLL_INTERVAL = 2000

  const createPollDialogVisible = ref(false)
  const createZPoolDialogVisible = ref(false)
  const diskDetailRef = ref<InstanceType<typeof DiskDetail>>()
  const healthChecking = ref(false)
  const healthStatus = ref<Disk.Device.DiskHealthCheckStatus | null>(null)

  let healthPollTimer: ReturnType<typeof setTimeout> | null = null
  let healthPollRequesting = false
  let disposed = false
  /** 触发 / 重新进入页面时递增，用来丢弃更早发出的状态请求响应，避免旧响应覆盖新状态 */
  let healthRequestVersion = 0

  const clearHealthPollTimer = () => {
    if (healthPollTimer !== null) {
      clearTimeout(healthPollTimer)
      healthPollTimer = null
    }
  }

  const applyHealthStatus = (status: Disk.Device.DiskHealthCheckStatus) => {
    healthStatus.value = status
    healthChecking.value = status.running
  }

  const scheduleHealthPoll = () => {
    clearHealthPollTimer()
    if (disposed) return
    healthPollTimer = setTimeout(() => {
      healthPollTimer = null
      pollHealthStatus()
    }, HEALTH_POLL_INTERVAL)
  }

  /** 检测结束：停止轮询、刷新磁盘列表，并提示本次结果（失败时展示原因） */
  const finishHealthCheck = (status: Disk.Device.DiskHealthCheckStatus) => {
    clearHealthPollTimer()
    diskDetailRef.value?.refresh()
    if (status.last_error) {
      ElMessage.error(`健康检测失败：${status.last_error}`)
      return
    }
    ElMessage.success(`健康检测完成，共检测 ${status.disk_count} 块磁盘`)
  }

  /** 根据上一次查询返回的 running 决定是否继续轮询 */
  const pollHealthStatus = async () => {
    if (disposed || healthPollRequesting) return
    const version = healthRequestVersion
    healthPollRequesting = true
    try {
      const status = await fetchGetDiskHealthCheckStatus()
      if (disposed || version !== healthRequestVersion) return
      applyHealthStatus(status)
      if (status.running) {
        scheduleHealthPoll()
        return
      }
      finishHealthCheck(status)
    } catch {
      if (disposed || version !== healthRequestVersion) return
      // 轮询请求失败（后端不可达等）：停止轮询并恢复按钮；再次点击会重新获取状态
      healthChecking.value = false
      clearHealthPollTimer()
    } finally {
      healthPollRequesting = false
    }
  }

  const handleHealthCheck = async () => {
    if (healthChecking.value) return
    const version = ++healthRequestVersion
    try {
      const status = await fetchTriggerDiskHealthCheck()
      if (disposed || version !== healthRequestVersion) return
      applyHealthStatus(status)
      if (status.running) {
        scheduleHealthPoll()
      } else {
        finishHealthCheck(status)
      }
    } catch (err: any) {
      if (disposed || version !== healthRequestVersion) return
      ElMessage.error(err?.message || '触发健康检测失败')
    }
  }

  const healthStatusText = computed(() => {
    const status = healthStatus.value
    if (!status) return ''
    if (status.running) {
      return status.started_at ? `开始于 ${status.started_at}` : ''
    }
    if (status.last_error) return `上次检测失败：${status.last_error}`
    if (status.last_success_at) {
      return `上次检测：${status.last_success_at}，共 ${status.disk_count} 块磁盘`
    }
    return ''
  })

  const showHealthError = computed(() => !healthChecking.value && !!healthStatus.value?.last_error)

  onMounted(async () => {
    const version = healthRequestVersion
    try {
      const status = await fetchGetDiskHealthCheckStatus()
      if (disposed || version !== healthRequestVersion) return
      applyHealthStatus(status)
      if (status.running) {
        scheduleHealthPoll()
      }
    } catch {
      // 首次状态查询失败不影响页面使用，按钮保持可点击
    }
  })

  onBeforeUnmount(() => {
    disposed = true
    clearHealthPollTimer()
  })

  const handleCreateStoragePool = () => {
    createPollDialogVisible.value = true
  }

  const handleCreateZpool = () => {
    createZPoolDialogVisible.value = true
  }
</script>

<style scoped>
  .menu-container {
    margin: 10px;
  }

  .health-status-text {
    margin-left: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .health-status-text.is-error {
    color: var(--el-color-danger);
  }
</style>
