<template>
  <el-dialog v-model="dialogViable" title="磁盘列表" width="600px" @close="handleDialogClose">
    <div class="form-box">
      <!-- 操作工具栏 -->
      <div class="toolbar">
        <el-button type="warning" :disabled="selectedDisk === null" @click="openFormatDialog">
          格式化选中磁盘
        </el-button>
      </div>

      <el-table
        ref="spareTableRef"
        :data="disk_device_list"
        row-key="device"
        style="width: 100%; margin-top: 10px"
        @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="55" />
        <el-table-column property="device" label="盘符" width="90" />
        <el-table-column property="model" label="型号" min-width="150" show-overflow-tooltip />
        <el-table-column property="total_size" label="容量" width="80" />
        <!-- format 来自后端 utils.IsFormatDisk(wipefs)：盘上还有分区/文件系统签名时为 true，需先格式化 -->
        <el-table-column label="磁盘状态" width="104">
          <template #default="scope">
            <el-tag
              :type="scope.row.format ? 'warning' : 'success'"
              size="small"
              :title="
                scope.row.format
                  ? '磁盘上存在分区 / 文件系统 / RAID 残留签名，需先格式化才能加入阵列'
                  : '磁盘无残留签名，可直接加入阵列'
              "
            >
              {{ scope.row.format ? '需格式化' : '无需格式化' }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <template #footer>
      <el-button type="primary" :disabled="confirmDisable" @click="confirmImport">确定</el-button>
    </template>

    <!-- 格式化磁盘弹窗 -->
    <disk-format-dialog
      v-model:formatDialogVisible="formatDialogVisible"
      v-model:disk_device_list="disk_device_list"
      v-model:format-device-list="formatDeviceList"
    />
  </el-dialog>
</template>

<script setup lang="ts">
  import { ref, watch } from 'vue'
  import { Disk } from '@/typings/disk'
  import { fetchGetFreeDiscDeviceList } from '@/api/system-manage'
  import { fetchPoolImportDisk, fetchPoolReplaceDisk } from '@/api/storage-service'
  import { ElCheckbox, ElMessageBox } from 'element-plus'
  import DiskFormatDialog from '@views/storage-system/storage-manager/disk-manager/modules/disk-format-dialog.vue'

  /** 弹窗所需的存储池最小信息（软RAID场景传完整StoragePool，ZFS场景可只传名称/类型） */
  interface PoolItemLike {
    pool_name: string
    pool_type: string
    raid_detail_info?: { grade?: string; device_path?: string }
  }

  interface Props {
    viable: boolean
    poolItem: PoolItemLike
    optionDiskItem: any
    option: string
    /** 可选：外部传入的raid等级（ZFS场景为vdev分组类型，如 mirror/raidz2），缺省回退 poolItem.raid_detail_info.grade */
    raid_grade?: string
    /** 可选：外部传入的raid设备路径（ZFS场景为分组dev_path），缺省回退 poolItem.raid_detail_info.device_path */
    raid_device_path?: string
  }

  const disk_device_list = ref<Disk.Device.DeviceMessage[]>([])
  const dialogViable = ref(false)
  const spareTableRef = ref()
  const selectedDisk = ref<Disk.Device.DeviceMessage | null>(null)
  const props = defineProps<Props>()
  const emit = defineEmits<{
    (e: 'update:viable', value: boolean): void
    (e: 'refreshStorageList'): void
  }>()
  const confirmDisable = ref(true)

  // ===== 格式化相关 =====
  const formatDialogVisible = ref(false)
  const formatDeviceList = ref<Disk.Device.DeviceMessage[]>([])

  // 打开格式化弹窗
  const openFormatDialog = () => {
    if (!selectedDisk.value) return
    formatDeviceList.value = [selectedDisk.value]
    formatDialogVisible.value = true
  }

  // 格式化完成后刷新磁盘列表
  watch(formatDialogVisible, (newVal) => {
    if (!newVal) {
      // 格式化弹窗关闭时刷新磁盘列表
      loadingDiskList()
    }
  })

  const loadingDiskList = () => {
    fetchGetFreeDiscDeviceList().then((res) => {
      disk_device_list.value = res.records
    })
  }

  watch(
    () => props.viable,
    (newValue) => {
      dialogViable.value = props.viable
      if (newValue) {
        console.log('打开了弹窗》》', props.poolItem)
        loadingDiskList()
      } else {
        console.log('关闭了弹窗》》')
      }
    }
  )

  const handleSelectionChange = (val: any[]) => {
    // 当选中超过1个时，只保留最后一个
    if (val.length > 1) {
      spareTableRef.value.clearSelection()
      spareTableRef.value.toggleRowSelection(val[val.length - 1], true)
    }
    selectedDisk.value = val.length > 0 ? val[0] : null
    confirmDisable.value = !selectedDisk.value
  }

  interface PoolImportDiskParams {
    pool_name: string
    pool_type: string
    grade: string
    raid_device_path: string
    disk_device_basic: any
  }

  const confirmImport = () => {
    switch (props.option) {
      case 'sortRaidImportDisk': {
        const params: PoolImportDiskParams = {
          pool_name: props.poolItem.pool_name,
          pool_type: props.poolItem.pool_type,
          grade: props.raid_grade ?? props.poolItem.raid_detail_info?.grade ?? '',
          raid_device_path: props.raid_device_path ?? props.poolItem.raid_detail_info?.device_path ?? '',
          disk_device_basic: selectedDisk.value
        }
        fetchPoolImportDisk(params).then(() => {
          emit('refreshStorageList')
          handleDialogClose()
        })
        return
      }
      case 'zfsReplaceDisk': {
        const params = {
          pool_name: props.poolItem.pool_name,
          pool_type: props.poolItem.pool_type,
          grade: props.raid_grade ?? props.poolItem.raid_detail_info?.grade ?? '',
          raid_device_path: props.raid_device_path ?? props.poolItem.raid_detail_info?.device_path ?? '',
          is_force: false,
          older_disk_device: props.optionDiskItem,
          newer_disk_device: selectedDisk.value
        }
        const checked = ref<boolean | string | number>(false)
        ElMessageBox({
          title: '换盘提示',
          message: () =>
            h(
              ElCheckbox,
              {
                modelValue: checked.value,
                'onUpdate:modelValue': (val: boolean | string | number) => {
                  checked.value = val
                }
              },
              () => ['强制替换']
            ),
          confirmButtonText: '确认',
          cancelButtonText: '取消',
          beforeClose: (action, _, done) => {
            if (action === 'confirm') {
              params.is_force = !!checked.value
              fetchPoolReplaceDisk(params).then(() => {
                emit('refreshStorageList')
                handleDialogClose()
                done()
              })
            }
          }
        }).catch(() => {
          ElMessage.info('已取消换盘操作')
        })
        return
      }
      default: {
        ElMessage.error('未知类型操作')
      }
    }
  }

  // 关闭弹窗
  const handleDialogClose = () => {
    emit('update:viable', false)
    selectedDisk.value = null
    confirmDisable.value = true
  }
</script>

<style>
  .el-dialog__body {
    padding: 0px !important;
  }

  .form-box {
    padding: 20px;
  }

  .toolbar {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .form-item {
    height: 20px;
    display: flex;
    align-items: center;
  }

  .el-divider--horizontal {
    margin: 10px 0 !important;
  }
</style>
