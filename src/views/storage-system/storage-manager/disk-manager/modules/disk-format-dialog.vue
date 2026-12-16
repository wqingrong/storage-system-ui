<!-- 软raid 设置高级设置 -->
<template>
  <!-- 弹窗容器 -->
  <el-dialog
    v-model="dialogVisible"
    title="格式化磁盘"
    width="600px"
    @close="handleClose"
    :close-on-click-modal="false"
  >
    <div class="form-box">
      <!-- 格式化确认页 -->
      <div v-if="formatStep === 'confirm'">
        <el-alert
          title="警告"
          type="warning"
          description="格式化磁盘将清除磁盘上的所有数据，请确认是否继续。"
          :closable="false"
          style="margin-bottom: 16px"
        />

        <el-descriptions border :column="1">
          <el-descriptions-item label="待格式化磁盘数量">
            {{ formatDeviceList.length }} 块
          </el-descriptions-item>
        </el-descriptions>
        <el-table :data="props.formatDeviceList" row-key="device" style="width: 100%">
          <el-table-column property="device" label="盘符" width="120" />
          <el-table-column property="model" label="型号" width="250" />
          <el-table-column property="total_size" label="容量" />
        </el-table>
        <div class="dialog-footer">
          <el-button @click="handleClose">取消</el-button>
          <el-button type="primary" @click="startFormat">确认格式化</el-button>
        </div>
      </div>

      <!-- 格式化进度页 -->
      <div v-else-if="formatStep === 'processing'" class="processing-box">
        <div class="progress-hero">
          <!-- 磁盘转盘扫描动效 -->
          <div class="platter" :class="{ 'is-complete': isAllDone }">
            <div class="platter-core">
              <b>{{ displayCurrentStep }}<span>/{{ totalStep }}</span></b>
              <em>{{ isAllDone ? '即将完成' : '正在处理' }}</em>
            </div>
          </div>

          <div class="progress-info">
            <div class="progress-title">
              <span>{{ isAllDone ? '正在收尾' : '正在格式化磁盘' }}</span>
              <i class="title-dots"></i>
            </div>
            <div class="progress-sub">
              <span>当前磁盘</span>
              <span class="mono current-path">{{ currentDiskPath }}</span>
            </div>
            <div class="progress-bar">
              <div class="progress-fill" :style="{ width: progressPercentage + '%' }"></div>
            </div>
          </div>
        </div>

        <!-- 逐盘状态列表 -->
        <div class="disk-list">
          <div
            v-for="(disk, index) in props.formatDeviceList"
            :key="disk.device || disk.device_path || index"
            class="disk-row"
            :class="{
              'is-done': index < currentStep,
              'is-active': index === activeIndex
            }"
          >
            <span class="row-icon">
              <!-- 已完成 -->
              <svg v-if="index < currentStep" viewBox="0 0 16 16" fill="none">
                <circle cx="8" cy="8" r="5.6" stroke="currentColor" stroke-width="1.5" />
                <path
                  d="M5.3 8.2l1.9 1.9 3.6-3.9"
                  stroke="currentColor"
                  stroke-width="1.6"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
              <!-- 格式化中 -->
              <svg v-else-if="index === activeIndex" viewBox="0 0 16 16" fill="none">
                <circle
                  cx="8"
                  cy="8"
                  r="5.4"
                  stroke="currentColor"
                  stroke-opacity="0.25"
                  stroke-width="1.6"
                />
                <path
                  d="M8 2.6a5.4 5.4 0 0 1 5.4 5.4"
                  stroke="currentColor"
                  stroke-width="1.6"
                  stroke-linecap="round"
                />
              </svg>
              <!-- 等待中 -->
              <svg v-else viewBox="0 0 16 16" fill="none">
                <rect
                  x="2.2"
                  y="2.2"
                  width="11.6"
                  height="11.6"
                  rx="3"
                  stroke="currentColor"
                  stroke-width="1.4"
                />
                <circle cx="8" cy="8" r="2.6" stroke="currentColor" stroke-width="1.4" />
                <circle cx="8" cy="8" r="0.8" fill="currentColor" />
              </svg>
            </span>
            <span class="row-path mono">{{ getDiskPath(disk) }}</span>
            <span class="row-model">{{ disk.model || '-' }}</span>
            <span class="row-state">{{ rowStateText(index) }}</span>
          </div>
          <div v-if="props.formatDeviceList.length === 0" class="disk-list-empty">
            暂无待格式化磁盘
          </div>
        </div>

        <div class="processing-footer">
          <span class="foot-hint">
            <i class="hint-dot"></i>共 {{ totalStep }} 块磁盘，完成后自动刷新列表
          </span>
          <el-button type="danger" :disabled="canceling" @click="handleCancelFormat">
            {{ canceling ? '正在取消...' : '取消格式化' }}
          </el-button>
        </div>
      </div>

      <!-- 格式化完成页 -->
      <div v-else-if="formatStep === 'finished'">
        <el-result icon="success" title="格式化完成" sub-title="所有磁盘已完成格式化" />

        <div class="dialog-footer">
          <el-button type="primary" @click="handleClose">确定</el-button>
        </div>
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
  import { ref, watch, computed } from 'vue'
  import { Disk } from '@/typings/disk'
  import { sse } from '@utils/sse'
  import { fetchSubmitCancelTask, fetchSubmitDiskFormat } from '@/api/task-service'

  interface Props {
    formatDialogVisible: boolean
    formatDeviceList: Disk.Device.DeviceMessage[]
    disk_device_list: Disk.Device.DeviceMessage[]
  }

  const props = defineProps<Props>()
  const emit = defineEmits<{
    (e: 'update:formatDialogVisible', value: boolean): void
  }>()

  type FormatStep = 'confirm' | 'processing' | 'finished'

  // 弹窗显隐
  const dialogVisible = ref(false)

  // 格式化流程步骤
  const formatStep = ref<FormatStep>('confirm')

  // 已收到 running 事件的磁盘数量（即已完成数量）
  const currentStep = ref(0)

  // 总磁盘数量
  const totalStep = computed(() => props.formatDeviceList.length)

  // 是否正在取消
  const canceling = ref(false)

  // 当前正在格式化的磁盘下标；全部事件到齐后为 -1
  const activeIndex = computed(() =>
    currentStep.value < totalStep.value ? currentStep.value : -1
  )

  // 转盘中心展示的序号（从 1 开始，封顶为总数）
  const displayCurrentStep = computed(() =>
    totalStep.value === 0 ? 0 : Math.min(currentStep.value + 1, totalStep.value)
  )

  // 所有磁盘均已收到完成事件，仅等待 success 结束事件
  const isAllDone = computed(() => totalStep.value > 0 && currentStep.value >= totalStep.value)

  // 总体进度百分比
  const progressPercentage = computed(() => {
    if (totalStep.value === 0) return 0
    return Math.round((currentStep.value / totalStep.value) * 100)
  })

  // 当前正在格式化的磁盘路径
  const currentDiskPath = computed(() => {
    if (props.formatDeviceList.length === 0) return '-'
    const index = activeIndex.value >= 0 ? activeIndex.value : totalStep.value - 1
    return getDiskPath(props.formatDeviceList[index])
  })

  const getDiskPath = (disk: Disk.Device.DeviceMessage) => {
    if (disk.device_path) return disk.device_path
    return disk.device ? `/dev/${disk.device}` : '-'
  }

  const rowStateText = (index: number) => {
    if (index < currentStep.value) return '已完成'
    if (index === activeIndex.value) return '格式化中'
    return '等待中'
  }

  watch(
    () => props.formatDialogVisible,
    (newVal) => {
      if (newVal) {
        dialogVisible.value = true
        resetFormatState()
        console.log('打开弹窗')
        console.log('参数信息', props.disk_device_list, props.formatDeviceList)
      } else {
        dialogVisible.value = false
        console.log('关闭弹窗')
      }
    }
  )

  // 关闭弹窗
  const handleClose = () => {
    resetFormatState()
    cancelFormatDiskTask(task_id)
    emit('update:formatDialogVisible', false)
  }

  // 重置格式化状态
  const resetFormatState = () => {
    formatStep.value = 'confirm'
    currentStep.value = 0
    canceling.value = false
  }
  // 接收sse事件信息
  const receiveFormatEvent = (task_id: string) => {
    let formatDiskList = []
    sse.subscribe(task_id, (data: any) => {
      if (data.status === 'running') {
        formatDiskList.push(data.data)
        currentStep.value++
      }
      if (data.status === 'success') {
        formatStep.value = 'finished'
        task_id = ''
      }
    })
  }

  const cancelFormatDiskTask = (task_id: string) => {
    if (task_id) {
      fetchSubmitCancelTask({ task_id: task_id })
    }
  }

  let task_id = ''
  // 开始格式化
  const startFormat = () => {
    if (props.formatDeviceList.length === 0) {
      return
    }
    fetchSubmitDiskFormat({ disk_list: props.formatDeviceList }).then((res) => {
      if (res.task_id) {
        formatStep.value = 'processing'
        currentStep.value = 0
        task_id = res.task_id
        receiveFormatEvent(task_id)
      }
    })
  }

  // 取消格式化
  const handleCancelFormat = () => {
    handleClose()
    canceling.value = true
    cancelFormatDiskTask(task_id)
  }
</script>

<style scoped>
  .form-box {
    min-height: 260px;
  }

  /* ================= 进度页 ================= */
  .processing-box {
    padding: 4px 0 2px;
  }

  .progress-hero {
    display: flex;
    align-items: center;
    gap: 20px;
    padding: 6px 4px 18px;
  }

  .platter {
    position: relative;
    width: 104px;
    height: 104px;
    flex-shrink: 0;
    border-radius: 50%;
    background: radial-gradient(circle at 50% 50%, #fff 0 19%, #eaf2fd 20% 31%, #fff 32% 100%);
    border: 1px solid #e3ebf7;
    box-shadow:
      inset 0 0 0 5px #f6f9fe,
      0 8px 18px rgba(47, 124, 246, 0.12);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .platter::before {
    content: '';
    position: absolute;
    inset: 5px;
    border-radius: 50%;
    background: conic-gradient(
      from 0deg,
      rgba(64, 158, 255, 0) 0deg,
      rgba(64, 158, 255, 0.05) 140deg,
      rgba(64, 158, 255, 0.42) 300deg,
      rgba(47, 124, 246, 0.72) 330deg,
      rgba(64, 158, 255, 0) 360deg
    );
    -webkit-mask: radial-gradient(circle, transparent 0 24%, #000 25% 100%);
    mask: radial-gradient(circle, transparent 0 24%, #000 25% 100%);
    animation: spin 1.8s linear infinite;
  }

  .platter::after {
    content: '';
    position: absolute;
    inset: 5px;
    border-radius: 50%;
    border: 1px solid #dbe9fb;
    box-shadow: inset 0 0 0 7px rgba(255, 255, 255, 0.55);
  }

  .platter.is-complete {
    border-color: #cfe9c4;
    box-shadow:
      inset 0 0 0 5px #f3fbf0,
      0 8px 18px rgba(103, 194, 58, 0.12);
  }

  .platter.is-complete::before {
    background: conic-gradient(
      from 0deg,
      rgba(103, 194, 58, 0) 0deg,
      rgba(103, 194, 58, 0.08) 140deg,
      rgba(103, 194, 58, 0.42) 300deg,
      rgba(82, 155, 46, 0.72) 330deg,
      rgba(103, 194, 58, 0) 360deg
    );
  }

  .platter.is-complete .platter-core b {
    color: #529b2e;
  }

  .platter-core {
    position: relative;
    z-index: 2;
    text-align: center;
    line-height: 1.1;
  }

  .platter-core b {
    display: block;
    font-size: 22px;
    font-weight: 700;
    color: #2f7cf6;
    font-variant-numeric: tabular-nums;
  }

  .platter-core b span {
    font-size: 15px;
    font-weight: 600;
    color: #8a93a3;
  }

  .platter-core em {
    display: block;
    margin-top: 3px;
    font-style: normal;
    font-size: 10px;
    color: #9aa6b8;
    letter-spacing: 0.5px;
  }

  .progress-info {
    flex: 1;
    min-width: 0;
  }

  .progress-title {
    display: flex;
    align-items: center;
    font-size: 16px;
    font-weight: 600;
    color: #1f2329;
  }

  .title-dots {
    display: inline-block;
    width: 1em;
    overflow: hidden;
    vertical-align: bottom;
    font-style: normal;
  }

  .title-dots::after {
    content: '...';
    display: inline-block;
    animation: ellipsis 1.4s steps(4, end) infinite;
  }

  .progress-sub {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 7px;
    font-size: 12.5px;
    color: #8a93a3;
  }

  .progress-sub .current-path {
    color: #2f7cf6;
    font-weight: 600;
  }

  .mono {
    font-family: Consolas, Monaco, 'SFMono-Regular', monospace;
  }

  .progress-bar {
    margin-top: 12px;
    height: 8px;
    border-radius: 999px;
    background: #eef1f6;
    overflow: hidden;
  }

  .progress-fill {
    position: relative;
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, #4da3ff, #2f7cf6 55%, #3ec6ff);
    background-size: 200% 100%;
    transition: width 0.6s cubic-bezier(0.35, 0.8, 0.3, 1);
    animation: gradient-shift 2.2s linear infinite;
  }

  .progress-fill::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      110deg,
      transparent 20%,
      rgba(255, 255, 255, 0.55) 50%,
      transparent 80%
    );
    transform: translateX(-100%);
    animation: shine 1.5s ease-in-out infinite;
  }

  .disk-list {
    border: 1px solid #edf0f5;
    background: #fafbfc;
    border-radius: 10px;
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .disk-row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    height: 34px;
    padding: 0 10px;
    border-radius: 7px;
    font-size: 12.5px;
    color: #7b8494;
    overflow: hidden;
    transition:
      background 0.25s ease,
      color 0.25s ease;
  }

  .row-icon {
    flex-shrink: 0;
    width: 14px;
    height: 14px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .row-icon svg {
    width: 14px;
    height: 14px;
    display: block;
  }

  .row-path {
    font-weight: 500;
    min-width: 74px;
    flex-shrink: 0;
  }

  .row-model {
    flex: 1;
    min-width: 0;
    color: #a3abb8;
    font-size: 11.5px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .row-state {
    font-size: 11.5px;
    color: #a3abb8;
    flex-shrink: 0;
  }

  .disk-row.is-done {
    color: #529b2e;
    background: rgba(103, 194, 58, 0.06);
  }

  .disk-row.is-done .row-state {
    color: #67a83a;
  }

  .disk-row.is-done .row-icon {
    animation: pop 0.3s cubic-bezier(0.2, 1.4, 0.4, 1);
  }

  .disk-row.is-active {
    background: rgba(64, 158, 255, 0.1);
    color: #2f7cf6;
    font-weight: 600;
  }

  .disk-row.is-active .row-state {
    color: #2f7cf6;
  }

  .disk-row.is-active .row-model {
    color: #6ea7ef;
  }

  .disk-row.is-active::before {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      105deg,
      transparent 15%,
      rgba(64, 158, 255, 0.18) 50%,
      transparent 85%
    );
    transform: translateX(-100%);
    animation: row-sweep 1.6s ease-in-out infinite;
    pointer-events: none;
  }

  .disk-row.is-active .row-icon {
    animation: spin 1.1s linear infinite;
  }

  .disk-list-empty {
    height: 68px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    color: #a3abb8;
  }

  .processing-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 16px 2px 4px;
  }

  .foot-hint {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 12px;
    color: #909399;
    line-height: 1.5;
  }

  .hint-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #f0b429;
    box-shadow: 0 0 0 3px rgba(240, 180, 41, 0.18);
    flex-shrink: 0;
  }

  .dialog-footer {
    padding: 16px 20px;
    text-align: right;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes pop {
    0% {
      transform: scale(0.4);
      opacity: 0;
    }
    100% {
      transform: scale(1);
      opacity: 1;
    }
  }

  @keyframes ellipsis {
    0% {
      width: 0;
    }
    100% {
      width: 1em;
    }
  }

  @keyframes gradient-shift {
    0% {
      background-position: 0% 0;
    }
    100% {
      background-position: 200% 0;
    }
  }

  @keyframes shine {
    0% {
      transform: translateX(-100%);
    }
    60%,
    100% {
      transform: translateX(100%);
    }
  }

  @keyframes row-sweep {
    0% {
      transform: translateX(-100%);
    }
    65%,
    100% {
      transform: translateX(100%);
    }
  }
</style>
