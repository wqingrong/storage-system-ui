<template>
  <div class="demo-collapse">
    <el-collapse v-for="item in disk_device_list" :key="item.device" @change="handleChange(item)">
      <el-collapse-item
        name="1"
        :class="currentSelectItemDevice == item.device ? 'active-item' : ''"
      >
        <template #title>
          <div style="display: flex; flex-direction: row; align-items: center">
            <img
              class="disk-status-img"
              :class="{ 'is-unknown': !hasHealthCheck(item.disk_health?.health_status) }"
              :src="getDiskHealthStatusImage(item.disk_health?.health_status)"
            />
            <div
              style="
                display: flex;
                flex-direction: column;
                align-content: center;
                justify-content: center;
                width: 80%;
              "
            >
              <!-- 第一行：设置为flex布局并两端对齐 -->
              <div style="display: flex; justify-self: flex-start; width: 100%">
                <div style="width: 60%"
                  ><span
                    >硬盘 {{ item.device }} - ({{ item.serial_number }}) ({{ item.model }})</span
                  ></div
                >
                <div style="width: 40%">
                  <span>{{ item.total_size }}</span>
                </div>
              </div>
              <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 8px">
                <span class="health-tag" :class="healthToneClass(item.disk_health?.health_status)">
                  {{ healthText(item.disk_health?.health_status) }}
                </span>
                <span v-if="item.disk_health?.last_check_time" class="health-last-time">
                  最后检测：{{ item.disk_health.last_check_time }}
                </span>
                <ElTag v-if="item.use" type="success" size="small">已使用</ElTag>
                <ElTag v-else type="info" size="small">未使用</ElTag>
              </div>
            </div>
          </div>
        </template>
        <div style="margin-left: 80px; width: 80%">
          <div class="detail-item">
            <div class="detail-label">
              <span>位置:</span>
            </div>
            <div class="detail-value">
              <span>{{ item.device_path }}</span>
            </div>
          </div>
          <div class="detail-item">
            <div class="detail-label">
              <span>配置用途:</span>
            </div>
            <div class="detail-value">
              <span>{{ item.use }}</span>
            </div>
          </div>
          <div class="detail-item">
            <div class="detail-label">
              <span>序列号:</span>
            </div>
            <div class="detail-value">
              <span>{{ item.serial_number }}</span>
            </div>
          </div>
          <div class="detail-item">
            <div class="detail-label">
              <span>接口类型:</span>
            </div>
            <div class="detail-value">
              <span>{{ item.interface_type }}</span>
            </div>
          </div>
          <div class="detail-item">
            <div class="detail-label">
              <span>健康状态:</span>
            </div>
            <div class="detail-value">
              <span class="detail-status" :class="healthToneClass(item.disk_health?.health_status)">
                {{ healthText(item.disk_health?.health_status) }}
              </span>
            </div>
          </div>
          <div class="detail-item">
            <div class="detail-label">
              <span>健康值:</span>
            </div>
            <div class="detail-value">
              <span>{{ item.disk_health?.health_value || '-' }}</span>
            </div>
          </div>
          <div class="detail-item">
            <div class="detail-label">
              <span>温度:</span>
            </div>
            <div class="detail-value">
              <span>{{ item.disk_health?.temperature || '-' }}</span>
            </div>
          </div>
          <div class="detail-item">
            <div class="detail-label">
              <span>运行天数:</span>
            </div>
            <div class="detail-value">
              <span>{{ item.disk_health?.running_time || '-' }}</span>
            </div>
          </div>
        </div>
      </el-collapse-item>
    </el-collapse>
  </div>
</template>

<script lang="ts" setup>
  import { ref } from 'vue'
  import { fetchGetDiscDeviceDetailList } from '@/api/system-manage'
  import { HealthStatus } from '@/enums/appEnum'
  import { Disk } from '@/typings/disk'

  const disk_device_list = ref<Disk.Device.DiskDeviceDetail[]>([])

  /** 空状态或 Unknown 都表示该磁盘还没有检测结果，页面统一显示「未检测」 */
  const hasHealthCheck = (status?: string) => !!status && status !== HealthStatus.UNKNOWN

  const healthText = (status?: string) => {
    switch (status) {
      case HealthStatus.OK:
        return '良好'
      case HealthStatus.WARNING:
        return '异常'
      case HealthStatus.CRITICAL:
        return '损坏'
      default:
        return '未检测'
    }
  }

  const healthToneClass = (status?: string) => {
    if (!hasHealthCheck(status)) return 'status-unknown'
    if (status === HealthStatus.OK) return 'status-good'
    if (status === HealthStatus.WARNING) return 'status-warning'
    return 'status-bad'
  }

  const getDiskHealthStatusImage = (status?: string) => {
    if (status === HealthStatus.OK) {
      return new URL('/src/assets/img/disk-img/disk-ok.png', import.meta.url).href
    }
    return new URL('/src/assets/img/disk-img/disk-error.png', import.meta.url).href
  }

  const currentSelectItemDevice = ref('')
  const handleChange = (item: Disk.Device.DiskDeviceDetail) => {
    if (currentSelectItemDevice.value === item.device) {
      currentSelectItemDevice.value = ''
    } else {
      currentSelectItemDevice.value = item.device
    }
  }

  const loadDiskDeviceDetailList = async () => {
    const res = await fetchGetDiscDeviceDetailList()
    if (res) {
      disk_device_list.value = res.records
    }
  }

  onMounted(() => {
    loadDiskDeviceDetailList()
  })

  // 父组件在健康检测结束后调用，刷新各磁盘的健康状态
  defineExpose({ refresh: loadDiskDeviceDetailList })
</script>
<style scoped>
  .active-item {
    background-color: #5e91e2 !important;
  }

  .disk-status-img {
    width: 60px;
    height: 60px;
    margin: 10px;
  }

  /* 未检测的磁盘用灰度图标，避免看起来像已判定故障 */
  .disk-status-img.is-unknown {
    opacity: 0.55;
    filter: grayscale(1);
  }

  .detail-item {
    display: flex;
    justify-self: flex-start;
    width: 100%;
  }

  /* 标签居左，固定宽度让内容对齐 */
  .detail-label {
    width: 60%;
    color: #666;
    flex-shrink: 0; /* 防止标签被压缩 */
  }

  .detail-value {
    width: 40%;
    color: #333;
  }

  /* 硬盘状态的样式（和示例一致） */
  .status-good {
    color: #4caf50;
    font-weight: 500;
  }

  .status-warning {
    color: #ec6f30;
    font-weight: 500;
  }

  .status-bad {
    color: #e80536;
    font-weight: 500;
  }

  .status-unknown {
    color: #909399;
    font-weight: 500;
  }

  .detail-status {
    font-size: inherit;
  }

  .health-last-time {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
</style>
