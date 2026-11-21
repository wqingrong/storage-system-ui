<template>
  <div class="demo-collapse">
    <el-empty
      v-if="storagePoolList === null || storagePoolList.length === 0"
      :image-size="300"
      description="未创建存储池"
    />
    <el-collapse v-else v-for="item in storagePoolList" :key="item.pool_name">
      <el-collapse-item name="1">
        <template #title>
          <div style="display: flex; flex-direction: row; align-items: center">
            <img
              style="width: 50px; height: 50px; margin-left: 10px; margin-right: 10px"
              :src="getStoragePoolStatus(item.pool_status).imageUrl"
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
                  ><span>{{ item.pool_name }} </span></div
                >
                <div style="width: 40%; display: flex; align-items: center; /* 仅垂直居中 */">
                  <el-progress :percentage="item.use_ratio" style="width: 70%" />
                </div>
              </div>
              <!--              第二行-->
              <div style="display: flex; justify-self: flex-start; width: 100%">
                <div style="width: 60%">
                  <span :style="{ color: getStoragePoolStatus(item.pool_status).color }">{{
                    getStoragePoolStatus(item.pool_status).statusTxt
                  }}</span>
                </div>
                <div style="width: 40%">
                  <span style="color: #2b8dfa">{{ item.storage_size }} </span>
                  <span>| {{ item.free_size }}可用</span>
                </div>
              </div>
            </div>
            <div
              style="
                text-align: center;
                display: flex; /* 开启flex布局 */
                align-items: center; /* 垂直居中 */
                justify-content: center; /* 水平居中（可替代text-align: center） */
                width: 40px; /* 给容器设置宽高，避免容器被内容撑开（按需调整） */
                height: 40px; /* 建议设置，否则垂直居中效果不明显 */
                cursor: pointer; /* 鼠标悬浮显示手型，提升交互体验 */
              "
              @click.stop="showMenu($event, 'storage_pool', item)"
            >
              <el-icon style="font-size: 20px">
                <MoreFilled />
              </el-icon>
            </div>
          </div>
        </template>
        <div style="margin-left: 10px; width: 100%; background: #f4f6f9; padding: 5px">
          <div class="detail-item">
            <div class="detail-label">
              <span>RAID类别:</span>
            </div>
            <div class="detail-value">
              <span>{{ item.raid_detail_info.grade }}</span>
            </div>
          </div>
          <div class="detail-item">
            <div class="detail-label">
              <span>块大小:</span>
            </div>
            <div class="detail-value">
              <span>{{ item.raid_detail_info.chunk_size }}</span>
            </div>
          </div>
          <div class="detail-item">
            <div class="detail-label">
              <span>卷组名称:</span>
            </div>
            <div class="detail-value">
              <span> {{ item.vg_name }}</span>
            </div>
          </div>
          <div class="detail-item">
            <div class="detail-label">
              <span>总容量:</span>
            </div>
            <div class="detail-value">
              <span>{{ item.storage_size }}</span>
            </div>
          </div>
          <div class="detail-item">
            <div class="detail-label">
              <span>RAID状态:</span>
            </div>
            <div class="detail-value">
              <span class="detail-value">{{ item.raid_detail_info.status }}</span>
            </div>
          </div>
          <div class="detail-item">
            <div class="detail-label">
              <span>描述信息:</span>
            </div>
            <div class="detail-value">
              <span>待定...</span>
            </div>
          </div>
          <!--          这里要塞一个表格进来-->
          <div>
            <el-table
              :data="item.raid_detail_info.disk_device_list"
              style="width: 100%"
              @current-change="handleCurrentChange"
            >
              <el-table-column
                property="raid_met_data.order_number"
                label="RAID顺序"
                width="100"
                min-width="100"
              />
              <el-table-column
                v-if="
                  item.raid_detail_info.grade === RaidGrade.RAID_10 ||
                  item.raid_detail_info.grade === RaidGrade.RAID_60
                "
                property="raid_met_data.raid_class"
                label="归属raid单元"
                width="120"
              />
              <el-table-column property="device" label="盘符" width="120" />
              <el-table-column property="model" label="硬盘类型" width="120" />
              <el-table-column property="serial_number" label="序列号" />
              <el-table-column property="total_size" label="容量" />
              <el-table-column property="use" label="用途" />
              <el-table-column property="disk_health.health_status" label="健康状态" />
              <el-table-column property="raid_met_data.status" label="硬盘状态" />
              <!-- 新增：操作列 -->
              <el-table-column label="操作" width="120" align="center">
                <template #default="scope">
                  <el-dropdown trigger="click">
                    <span class="el-dropdown-link" style="cursor: pointer">
                      操作 <i class="el-icon-arrow-down el-icon--right"></i>
                    </span>
                    <template #dropdown>
                      <el-dropdown-menu>
                        <el-dropdown-item
                          v-if="
                            scope.row.raid_met_data.status === 'active sync' ||
                            scope.row.raid_met_data.status === 'ONLINE'
                          "
                          @click="handleKickDisk(item, scope.row)"
                          >踢盘
                        </el-dropdown-item>
                        <el-dropdown-item
                          v-if="scope.row.raid_met_data.status === 'active sync'"
                          @click="handleDiskOrientation(item, scope.row)"
                          >定位
                        </el-dropdown-item>

                        <el-dropdown-item
                          v-if="scope.row.raid_met_data.status === 'active sync'"
                          divided
                          @click="handleDiskDetail(item, scope.row)"
                          >详情
                        </el-dropdown-item>
                        <el-dropdown-item
                          v-if="scope.row.raid_met_data.status === 'removed'"
                          divided
                          @click="sortRaidImportDisk(item, scope.row)"
                          >引入
                        </el-dropdown-item>
                        <el-dropdown-item
                          v-if="
                            scope.row.raid_met_data.status === 'DEGRADED' ||
                            scope.row.raid_met_data.status === 'FAULTED'
                          "
                          divided
                          @click="onlineDisk(item, scope.row)"
                          >上线
                        </el-dropdown-item>
                        <el-dropdown-item
                          v-if="
                            scope.row.raid_met_data.status === 'DEGRADED' ||
                            scope.row.raid_met_data.status === 'FAULTED'
                          "
                          divided
                          @click="zfsReplaceDisk(item, scope.row)"
                          >替换
                        </el-dropdown-item>
                      </el-dropdown-menu>
                    </template>
                  </el-dropdown>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </div>
        <!--        存储空间显示列表-->
        <div
          v-for="spaceItem in item.storage_space_list"
          :key="spaceItem.volume_name"
          style="margin-top: 15px; margin-left: 50px; width: 80%"
        >
          <div style="display: flex; flex-direction: row; align-items: center">
            <img
              style="width: 50px; height: 50px"
              :src="getStorageSpaceStatusImage(spaceItem.mount_status)"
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
                  ><span>{{ spaceItem.space_name }}</span></div
                >
                <div style="width: 40%; display: flex; align-items: center; /* 仅垂直居中 */">
                  <el-progress :percentage="spaceItem.use_ratio" style="width: 60%" />
                </div>
              </div>
              <!--              第二行-->
              <div style="display: flex; justify-self: flex-start; width: 100%">
                <div style="width: 60%">
                  <span v-if="spaceItem.mount_status === 'MOUNTED'" style="color: #4caf50"
                    >已挂载</span
                  >
                  <span v-else style="color: #ec6f30">异常</span>
                </div>
                <div style="width: 40%">
                  <span style="color: #2b8dfa">{{ spaceItem.space_size }} </span>
                  <span>| {{ spaceItem.free_size }}可用</span>
                </div>
              </div>
            </div>
            <div
              style="
                text-align: center;
                display: flex; /* 开启flex布局 */
                align-items: center; /* 垂直居中 */
                justify-content: center; /* 水平居中（可替代text-align: center） */
                width: 40px; /* 给容器设置宽高，避免容器被内容撑开（按需调整） */
                height: 40px; /* 建议设置，否则垂直居中效果不明显 */
                cursor: pointer; /* 鼠标悬浮显示手型，提升交互体验 */
              "
              @click.stop="showMenu($event, 'storage_space', spaceItem)"
            >
              <el-icon style="font-size: 20px">
                <MoreFilled />
              </el-icon>
            </div>
          </div>
          <div style="background: #f4f6f9; padding: 5px">
            <div class="detail-item">
              <div class="detail-label">
                <span>文件系统:</span>
              </div>
              <div class="detail-value">
                <span>{{ spaceItem.file_system }}</span>
              </div>
            </div>
            <div v-if="spaceItem.file_system === 'ZFS'" class="detail-item">
              <div class="detail-label">
                <span>数据集:</span>
              </div>
              <div class="detail-value">
                <span>{{ spaceItem.volume_name }}</span>
              </div>
            </div>
            <div class="detail-item">
              <div class="detail-label">
                <span>挂载点:</span>
              </div>
              <div class="detail-value">
                <span>{{ spaceItem.mount_path }}</span>
              </div>
            </div>
            <div class="detail-item">
              <div class="detail-label">
                <span>挂载状态:</span>
              </div>
              <div class="detail-value">
                <span>{{ spaceItem.mount_status }}</span>
              </div>
            </div>
          </div>
        </div>
      </el-collapse-item>
    </el-collapse>
    <!-- 右键菜单组件 -->
    <ArtMenuRight
      ref="menuRef"
      :menu-items="menuItems"
      :submenu-width="140"
      :border-radius="10"
      @select="handleSelect"
      @show="onMenuShow"
      @hide="onMenuHide"
    />
    <disk-selected-dialog
      v-model:viable="diskDialogVisible"
      v-model:pool-item="optionPoolItem"
      v-model:option-disk-item="optionDiskItem"
      v-model:option="option"
      @refresh-storage-list="refreshStorageSpaceData"
    />
  </div>
</template>

<script lang="ts" setup>
  import { computed, nextTick, ref, defineExpose } from 'vue'
  import {
    fetchDestroyStorageSpace,
    fetchGetStoragePoolList,
    fetchMountStorageSpace,
    fetchUmountStorageSpace
  } from '@/api/system-manage'
  import { Disk } from '@/typings/disk'
  import type { MenuItemType } from '@/components/core/others/art-menu-right/index.vue'
  import ArtMenuRight from '@/components/core/others/art-menu-right/index.vue'
  import { MoreFilled } from '@element-plus/icons-vue'
  import {
    fetchDestroySoftRaid,
    fetchDestroyZPool,
    fetchImportZPool,
    fetchPoolImportDisk,
    fetchPoolKickDisk,
    fetchReloadSoftRaid,
    fetchStopSoftRaid,
    fetchStopZPool
  } from '@/api/storage-service'
  import { Api } from '@/typings/api'
  import { getStoragePoolStatus } from '@utils/tools'
  import DiskSelectedDialog from '@views/storage-system/storage-manager/storage-space/modules/disk-selected-dialog.vue'
  import { RaidGrade } from '@/enums/formEnum'

  const storagePoolList = ref<Disk.Device.StoragePool[]>([])
  const diskDialogVisible = ref(false)
  const optionPoolItem = ref<Disk.Device.StoragePool>({}) // 当前选中的存储池
  const optionDiskItem = ref(null) // 当前需要操作的磁盘
  const option = ref('')
  const getStorageSpaceStatusImage = (status: string) => {
    if (status) {
      return new URL('/src/assets/img/svg/storage-space.svg', import.meta.url).href
    }
  }

  onMounted(() => {
    refreshStorageSpaceData()
  })
  const refreshStorageSpaceData = () => {
    fetchGetStoragePoolList().then((res) => {
      if (res) {
        storagePoolList.value = res.records
      }
    })
  }

  defineExpose({
    refreshStorageSpaceData
  })

  interface User {
    date: string
    name: string
    address: string
  }

  const currentRow = ref()
  const handleCurrentChange = (val: User | undefined) => {
    currentRow.value = val
  }

  const menuRef = ref<InstanceType<typeof ArtMenuRight>>()
  const lastAction = ref('')
  const menuContainer = ref('')
  const menuItemData = ref<Disk.Device.StoragePool>({} as Disk.Device.StoragePool)
  /**
   * 右键菜单选项配置
   */
  const menuItems = computed((): MenuItemType[] => {
    if (menuContainer.value === 'storage_pool') {
      return [
        {
          key: 'raid_mount',
          label: 'raid挂载',
          icon: '&#xe67a;'
        },
        {
          key: 'raid_umount',
          label: 'raid卸载',
          icon: '&#xe701;'
        },
        {
          key: 'raid_destroy',
          label: 'raid销毁',
          icon: '&#xe6d4;',
          showLine: true
        }
      ]
    } else if (menuContainer.value === 'storage_space') {
      return [
        {
          key: 'space_mount',
          label: '存储空间挂载',
          icon: '&#xe67a;'
        },
        {
          key: 'space_umount',
          label: '存储空间卸载',
          icon: '&#xe701;'
        },
        {
          key: 'space_destroy',
          label: '存储空间销毁',
          icon: '&#xe6d4;',
          showLine: true
        }
      ]
    } else {
      return []
    }
  })

  /**
   * 处理菜单项选择
   * @param item 选中的菜单项
   */
  const handleSelect = (item: MenuItemType) => {
    lastAction.value = `${item.label} (${item.key})`
    if (menuItemData.value) {
      switch (item.key) {
        case 'raid_mount':
          if (menuItemData.value.pool_type === 'ZFS') {
            let dto: Api.Dto.ZPoolOperationParams = {
              uuid: menuItemData.value.uuid,
              pool_name: menuItemData.value.pool_name,
              device_path: menuItemData.value.vg_name
            }
            fetchImportZPool(dto).then(() => {
              refreshStorageSpaceData()
            })
          } else {
            let dto: Api.Dto.ReloadSoftRaidParams = {
              uuid: menuItemData.value.raid_detail_info.uuid,
              device_path: menuItemData.value.raid_detail_info.device_path,
              disk_device_list: menuItemData.value.raid_detail_info.disk_device_list
            }
            fetchReloadSoftRaid(dto).then(() => {
              refreshStorageSpaceData()
            })
          }
          break
        case 'raid_umount':
          if (menuItemData.value.pool_type === 'ZFS') {
            let dto: Api.Dto.StopZPool = {
              uuid: menuItemData.value.uuid,
              pool_name: menuItemData.value.pool_name,
              device_path: menuItemData.value.vg_name
            }
            fetchStopZPool(dto).then(() => {
              refreshStorageSpaceData()
            })
          } else {
            let dto: Api.Dto.StopSoftRaidParams = {
              uuid: menuItemData.value.raid_detail_info.uuid,
              device_path: menuItemData.value.raid_detail_info.device_path
            }
            fetchStopSoftRaid(dto).then(() => {
              refreshStorageSpaceData()
            })
          }
          break
        case 'raid_destroy':
          if (menuItemData.value.pool_type === 'ZFS') {
            let dto: Api.Dto.DestroyZPool = {
              uuid: menuItemData.value.uuid,
              pool_name: menuItemData.value.pool_name,
              device_path: menuItemData.value.vg_name
            }
            fetchDestroyZPool(dto).then(() => {
              refreshStorageSpaceData()
            })
          } else {
            let dto: Api.Dto.DestroySoftRaidParams = {
              uuid: menuItemData.value.raid_detail_info.uuid,
              device_path: menuItemData.value.raid_detail_info.device_path,
              disk_device_list: menuItemData.value.raid_detail_info.disk_device_list
            }
            fetchDestroySoftRaid(dto).then(() => {
              refreshStorageSpaceData()
            })
          }
          break
        case 'space_mount':
          storageSpaceMount(menuItemData.value)
          break
        case 'space_umount':
          storageSpaceUmount(menuItemData.value)
          break
        case 'space_destroy':
          destroyStorageSpace(menuItemData.value)
          break
        default:
          break
      }
    }
  }

  //  存储空间的挂载
  const storageSpaceMount = (menuItemData: any) => {
    const mountDto = ref<Api.Dto.MountStorageSpaceParams>({
      file_system: menuItemData.file_system,
      vg_name: menuItemData?.vg_name,
      volume_name: menuItemData?.volume_name
    })
    fetchMountStorageSpace(mountDto.value)
      .then((res) => {
        console.log(res)
      })
      .finally(() => {
        refreshStorageSpaceData()
      })
  }

  // 存储空间的卸载
  const storageSpaceUmount = (menuItemData: any) => {
    const mountDto = ref<Api.Dto.UmountStorageSpaceParams>({
      file_system: menuItemData.file_system,
      vg_name: menuItemData?.vg_name,
      volume_name: menuItemData?.volume_name
    })
    fetchUmountStorageSpace(mountDto.value)
      .then((res) => {
        console.log(res)
      })
      .catch((err) => {
        console.log(err)
      })
      .finally(() => {
        refreshStorageSpaceData()
      })
  }
  // 存储空间的卸载
  const destroyStorageSpace = (menuItemData: any) => {
    const paramsDto = ref<Api.Dto.DestroyStorageSpaceParams>({
      file_system: menuItemData.file_system,
      vg_name: menuItemData?.vg_name,
      volume_name: menuItemData?.volume_name
    })
    fetchDestroyStorageSpace(paramsDto.value)
      .then((res) => {
        console.log(res)
      })
      .catch((err) => {
        console.log(err)
      })
      .finally(() => {
        refreshStorageSpaceData()
      })
  }

  /**
   * 显示右键菜单
   * @param e 鼠标事件
   * @param container
   * @param itemData
   */
  const showMenu = (e: MouseEvent, container: string, itemData: any) => {
    e.preventDefault()
    e.stopPropagation()
    menuItemData.value = itemData
    menuContainer.value = container
    nextTick(() => {
      menuRef.value?.show(e)
    })
  }

  /**
   * 菜单显示回调
   */
  const onMenuShow = () => {
    console.log('菜单显示')
  }

  /**
   * 菜单隐藏回调
   */
  const onMenuHide = () => {
    console.log('菜单隐藏')
  }

  interface PoolKickDiskParams {
    pool_name: string
    pool_type: string
    grade: string
    disk_device: string
    raid_device: string
    serial_number: string
    wwn: string
  }
  // 踢盘
  const handleKickDisk = (poolItem: any, row: any) => {
    // 在这里写你的编辑逻辑
    const params: PoolKickDiskParams = {
      pool_name: poolItem.pool_name,
      pool_type: poolItem.pool_type,
      grade: poolItem.raid_detail_info.grade,
      disk_device: row.device_path,
      raid_device: poolItem.raid_detail_info.device_path,
      serial_number: row.serial_number,
      wwn: row.wwn
    }
    fetchPoolKickDisk(params).then(() => {
      refreshStorageSpaceData()
    })
  }

  // 定位
  const handleDiskOrientation = (poolItem: any, row: any) => {
    console.log('删除当前行数据：', row)
    console.log('item>>', poolItem)
  }

  // 查看详情
  const handleDiskDetail = (poolItem: any, row: any) => {
    console.log('查看详情：', row)
    console.log('item>>', poolItem)
  }

  // 重新引入硬盘
  const sortRaidImportDisk = (poolItem: any, row: any) => {
    optionPoolItem.value = poolItem
    optionDiskItem.value = row
    option.value = 'sortRaidImportDisk'
    diskDialogVisible.value = true
  }

  //  zfs存储池重新上线磁盘
  const onlineDisk = (poolItem: any, row: any) => {
    const params = {
      pool_name: poolItem.pool_name,
      pool_type: poolItem.pool_type,
      grade: poolItem.raid_detail_info.grade,
      raid_device_path: poolItem.raid_detail_info.device_path,
      disk_device_basic: row
    }
    fetchPoolImportDisk(params).then(() => {
      // 页面刷新一下
      refreshStorageSpaceData()
    })
  }

  // zfs进行替换磁盘操作
  const zfsReplaceDisk = (poolItem: any, row: any) => {
    optionPoolItem.value = poolItem
    optionDiskItem.value = row
    diskDialogVisible.value = true
    option.value = 'zfsReplaceDisk'
  }
</script>
<style scoped>
  .active-item {
    background-color: #5e91e2 !important;
  }

  .detail-item {
    display: flex;
    justify-self: flex-start;
    width: 100%;
  }

  /* 标签居左，固定宽度让内容对齐 */
  .detail-label {
    width: 40%;
    color: #666;
    flex-shrink: 0; /* 防止标签被压缩 */
  }

  .detail-value {
    width: 60%;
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
</style>
