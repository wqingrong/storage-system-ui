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
          <div class="pool-head">
            <div class="pool-head-row">
              <!-- 容量环：把「用了多少」变成一眼可读的形状 -->
              <div class="pool-ring">
                <svg viewBox="0 0 88 88" aria-hidden="true">
                  <circle class="ring-track" cx="44" cy="44" r="36" />
                  <circle
                    class="ring-value"
                    cx="44"
                    cy="44"
                    r="36"
                    :stroke="ringColor(item)"
                    :stroke-dasharray="ringDash(item)"
                  />
                </svg>
                <div class="ring-text">
                  <b class="num">{{ usedPercent(item) }}<i>%</i></b>
                  <span>已用</span>
                </div>
              </div>

              <div class="pool-main">
                <div class="pool-title">
                  <span class="pool-name" :title="item.pool_name">{{ item.pool_name }}</span>
                  <span class="pill" :class="statusTone(item)">
                    <i class="dot"></i>{{ getPoolStatus(item).statusTxt }}
                  </span>
                  <span v-if="item.raid_detail_info?.grade" class="pill info">
                    {{ item.raid_detail_info.grade }}
                  </span>
                </div>
                <div class="pool-sub" :title="poolSubline(item)">{{ poolSubline(item) }}</div>
                <div class="pool-chips">
                  <span class="chip">块大小 {{ item.raid_detail_info?.chunk_size || '—' }}</span>
                  <span class="chip">阵列状态 {{ item.raid_detail_info?.status || '—' }}</span>
                  <span class="chip">成员盘 {{ memberDisks(item).length }} 块</span>
                </div>
              </div>

              <div class="pool-ops" @click.stop>
                <button
                  class="op-btn"
                  type="button"
                  @click="showMenu($event, 'storage_pool', item)"
                >
                  操作
                  <el-icon>
                    <ArrowDown />
                  </el-icon>
                </button>
              </div>
            </div>

            <!-- 同步/重建进度：有任务时横贯标题区下方，折叠状态也看得到 -->
            <div v-if="getPoolProgress(item) > 0" class="pool-progress">
              <span class="pp-label">{{ getPoolProgressLabel(item) }}</span>
              <el-progress
                class="pp-bar"
                :percentage="getPoolProgress(item)"
                :stroke-width="5"
                :color="getPoolProgressColor(item)"
              />
            </div>
          </div>
        </template>
        <div class="pool-body">
          <!-- 关键指标：容量、盘数、空间数，先给结论 -->
          <div class="pool-kpis">
            <div class="kpi">
              <span>总容量</span>
              <b class="num">{{ item.storage_size || '—' }}</b>
            </div>
            <div class="kpi">
              <span>已用 / 可用</span>
              <b class="num">{{ item.use_size || '—' }} / {{ item.free_size || '—' }}</b>
            </div>
            <div class="kpi">
              <span>成员磁盘</span>
              <b class="num">{{ memberDisks(item).length }}<i>块</i></b>
              <em :class="diskHealthTone(item)">{{ diskHealthText(item) }}</em>
            </div>
            <div class="kpi">
              <span>存储空间</span>
              <b class="num">{{ spaces(item).length }}<i>个</i></b>
              <em v-if="unmountedSpaces(item)" class="warn"
                >{{ unmountedSpaces(item) }} 个未挂载</em
              >
              <em v-else class="ok">全部已挂载</em>
            </div>
          </div>

          <div class="pool-sec">
            <span class="sec-title">成员磁盘</span>
            <span class="sec-count">{{ memberDisks(item).length }} 块</span>
            <i class="sec-line"></i>
            <span class="sec-hint">active sync 为阵列正常同步状态</span>
          </div>

          <div class="pool-table">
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
              <el-table-column property="serial_number" label="序列号" show-overflow-tooltip />
              <el-table-column property="total_size" label="容量" />
              <el-table-column property="use" label="用途" show-overflow-tooltip />
              <el-table-column
                property="disk_health.health_status"
                label="健康状态"
                min-width="104"
              >
                <template #default="scope">
                  <span
                    class="pill"
                    :class="scope.row.disk_health?.health_status === 'OK' ? 'ok' : 'error'"
                  >
                    <i class="dot"></i>{{ scope.row.disk_health?.health_status || '未知' }}
                  </span>
                </template>
              </el-table-column>
              <el-table-column
                property="raid_met_data.status"
                label="硬盘状态"
                min-width="130"
                show-overflow-tooltip
              />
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

          <div class="pool-sec">
            <span class="sec-title">存储空间</span>
            <span class="sec-count">{{ spaces(item).length }} 个</span>
            <i class="sec-line"></i>
            <span v-if="unmountedSpaces(item)" class="sec-hint warn">
              有 {{ unmountedSpaces(item) }} 个未挂载
            </span>
          </div>

          <div v-if="!spaces(item).length" class="space-empty"> 该存储池下还没有创建存储空间</div>
          <div v-else class="space-list">
            <div
              v-for="spaceItem in item.storage_space_list"
              :key="spaceItem.volume_name"
              class="space-row"
            >
              <div class="space-id" :title="spacePath(spaceItem)">
                <span class="space-name">{{ spaceItem.space_name }}</span>
                <span class="space-path">{{ spacePath(spaceItem) }}</span>
              </div>
              <span class="pill" :class="spaceItem.mount_status === 'MOUNTED' ? 'ok' : 'warn'">
                <i class="dot"></i>
                {{ spaceItem.mount_status === 'MOUNTED' ? '已挂载' : '未挂载' }}
              </span>
              <div class="space-usage">
                <div class="bar">
                  <i :style="{ width: clampRatio(spaceItem.use_ratio) + '%' }"></i>
                </div>
                <span class="num">{{ clampRatio(spaceItem.use_ratio) }}%</span>
              </div>
              <div class="space-cap num">
                <b>{{ spaceItem.free_size || '—' }}</b> 可用
                <span>/ {{ spaceItem.space_size || '—' }}</span>
              </div>
              <button
                class="icon-btn"
                type="button"
                title="更多操作"
                @click.stop="showMenu($event, 'storage_space', spaceItem)"
              >
                <el-icon>
                  <MoreFilled />
                </el-icon>
              </button>
            </div>
          </div>
        </div>
      </el-collapse-item>
    </el-collapse>
    <!-- 右键菜单组件：默认 120px 装不下「存储空间挂载」，放宽到 150px -->
    <ArtMenuRight
      ref="menuRef"
      :menu-items="menuItems"
      :menu-width="150"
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
  import { computed, defineExpose, nextTick, onBeforeUnmount, ref } from 'vue'
  import {
    fetchDestroyStorageSpace,
    fetchGetStoragePoolList,
    fetchMountStorageSpace,
    fetchUmountStorageSpace
  } from '@/api/system-manage'
  import { Disk } from '@/typings/disk'
  import type { MenuItemType } from '@/components/core/others/art-menu-right/index.vue'
  import ArtMenuRight from '@/components/core/others/art-menu-right/index.vue'
  import { ElMessageBox } from 'element-plus'
  import { ArrowDown, MoreFilled } from '@element-plus/icons-vue'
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
  import { PoolStatus } from '@/enums/appEnum'
  import { getStoragePoolStatus } from '@utils/tools'
  import DiskSelectedDialog from '@views/storage-system/storage-manager/storage-space/modules/disk-selected-dialog.vue'
  import { RaidGrade } from '@/enums/formEnum'

  const storagePoolList = ref<Disk.Device.StoragePool[]>([])
  const diskDialogVisible = ref(false)
  const optionPoolItem = ref<Disk.Device.StoragePool>({}) // 当前选中的存储池
  const optionDiskItem = ref(null) // 当前需要操作的磁盘
  const option = ref('')
  /**
   * RAID 同步/重建进度，0 表示当前没有进行中的操作。
   * 限制在 0.1~100：避免出现「进度条在跑但数字显示 0%」，也防止异常值把条撑破。
   */
  const getPoolProgress = (item: Disk.Device.StoragePool) => {
    const value = item.raid_detail_info?.status_progress ?? 0
    if (!(value > 0)) return 0
    // 保留一位小数：后端是 float32，直接透传会渲染出 63.400001525878906%
    return Math.min(100, Math.max(0.1, Math.round(value * 10) / 10))
  }

  const getPoolProgressLabel = (item: Disk.Device.StoragePool) => {
    const status = (item.pool_status ?? '').toUpperCase()
    if (status.includes('RECOVER')) return '重建进度'
    if (status.includes('SYNC')) return '同步进度'
    return '阵列进度'
  }

  /** 重建用橙色（与「重建中」胶囊同色），同步/校验用蓝色 */
  const getPoolProgressColor = (item: Disk.Device.StoragePool) =>
    getPoolProgressLabel(item) === '重建进度' ? '#e6a23c' : '#2b8dfa'

  /** 状态判断带进度兜底：status 回落成 UNKNOWN 但进度仍在跑时，不显示成「已损坏」 */
  const getPoolStatus = (item: Disk.Device.StoragePool) =>
    getStoragePoolStatus(item.pool_status, getPoolProgress(item))

  /* ===== 视图辅助：容量环 / KPI / 表格与空间行的取值 ===== */

  const memberDisks = (item: Disk.Device.StoragePool) =>
    item.raid_detail_info?.disk_device_list ?? []

  const spaces = (item: Disk.Device.StoragePool) => item.storage_space_list ?? []

  const clampRatio = (value: number | undefined) => {
    if (!value || value <= 0) return 0
    return Math.min(100, Math.round(value))
  }

  const usedPercent = (item: Disk.Device.StoragePool) => clampRatio(item.use_ratio)

  const RING_RADIUS = 36
  const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

  /** 环图用 stroke-dasharray 表示占比：第一段为已用长度，第二段补满整圈 */
  const ringDash = (item: Disk.Device.StoragePool) => {
    const used = (RING_CIRCUMFERENCE * usedPercent(item)) / 100
    return `${used} ${RING_CIRCUMFERENCE}`
  }

  const ringColor = (item: Disk.Device.StoragePool) => {
    const percent = usedPercent(item)
    if (percent >= 90) return '#f56c6c'
    if (percent >= 80) return '#e6a23c'
    return '#409eff'
  }

  /** 把 getStoragePoolStatus 的三态映射到胶囊样式 */
  const statusTone = (item: Disk.Device.StoragePool) => {
    const status = getPoolStatus(item).status
    if (status === 'ERROR') return 'error'
    if (status === 'WARN') return 'warn'
    return 'ok'
  }

  const poolSubline = (item: Disk.Device.StoragePool) => {
    const parts = [item.vg_name, item.storage_size, `${memberDisks(item).length} 块成员盘`]
    return parts.filter(Boolean).join(' · ') || '—'
  }

  const abnormalDisks = (item: Disk.Device.StoragePool) =>
    memberDisks(item).filter((disk) => (disk.disk_health?.health_status ?? '') !== 'OK').length

  const diskHealthText = (item: Disk.Device.StoragePool) => {
    if (!memberDisks(item).length) return '暂无磁盘'
    const abnormal = abnormalDisks(item)
    return abnormal ? `${abnormal} 块异常` : '全部正常'
  }

  const diskHealthTone = (item: Disk.Device.StoragePool) => (abnormalDisks(item) ? 'err' : 'ok')

  const unmountedSpaces = (item: Disk.Device.StoragePool) =>
    spaces(item).filter((space) => space.mount_status !== 'MOUNTED').length

  const spacePath = (space: Disk.Device.StorageSpace) =>
    [space.file_system, space.mount_path || space.volume_name].filter(Boolean).join(' · ') || '—'

  const POLL_INTERVAL = 5000
  let pollTimer: ReturnType<typeof setInterval> | null = null

  /** 只在有同步/重建任务时轮询，任务结束后自动停，避免常驻请求 */
  const syncPolling = () => {
    if (!storagePoolList.value) {
      return
    }
    const running = storagePoolList.value.some((item) => getPoolProgress(item) > 0)
    if (running && !pollTimer) {
      pollTimer = setInterval(() => {
        // 弹窗打开时不刷新，避免替换掉弹窗正在持有的对象引用
        if (!diskDialogVisible.value) refreshStorageSpaceData(true)
      }, POLL_INTERVAL)
    } else if (!running && pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  /** silent: 静默刷新，不弹全屏 loading（供轮询使用） */
  const refreshStorageSpaceData = (silent = false) => {
    fetchGetStoragePoolList(!silent).then((res) => {
      if (res) {
        storagePoolList.value = res.records
        syncPolling()
      }
    })
  }

  onMounted(() => {
    refreshStorageSpaceData()
  })

  onBeforeUnmount(() => {
    if (pollTimer) clearInterval(pollTimer)
    pollTimer = null
  })

  defineExpose({
    refreshStorageSpaceData
  })

  /** 在指定存储池上创建存储空间：弹窗由父页面持有，这里只把池名抛上去 */
  const emit = defineEmits<{
    (e: 'create-storage-space', poolName: string): void
  }>()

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

  /** 阵列是否已停止：只有停止态才允许挂载 / 销毁，运行中只能卸载 */
  const isRaidStopped = (pool?: Disk.Device.StoragePool) =>
    (pool?.pool_status ?? '').toUpperCase() === PoolStatus.POOL_STATUS_STOP

  /** 存储空间是否已挂载：已挂载只能卸载，未挂载才能挂载 / 删除 */
  const isSpaceMounted = (space?: any) => (space?.mount_status ?? '').toUpperCase() === 'MOUNTED'

  /**
   * 右键菜单选项配置
   * 只渲染当前状态下真正可执行的动作，不可用的项直接不出现：
   * - 阵列运行中 → 「创建存储空间」+「卸载」；阵列已停止 → 「挂载」+「销毁」
   * - 存储空间已挂载 → 仅「卸载」；未挂载 → 「挂载」+「销毁」
   * 这样既避免误点，也不会出现一堆灰掉的无效项。
   */
  const menuItems = computed((): MenuItemType[] => {
    if (menuContainer.value === 'storage_pool') {
      // 阵列停止时无法在其上创建存储空间，所以运行中才出现该入口
      return isRaidStopped(menuItemData.value)
        ? [
            {
              key: 'raid_mount',
              label: 'raid挂载',
              icon: '&#xe67a;'
            },
            {
              key: 'raid_destroy',
              label: 'raid销毁',
              icon: '&#xe6d4;',
              danger: true
            }
          ]
        : [
            {
              key: 'pool_create_space',
              label: '创建存储空间',
              icon: '&#xe6cb;',
              showLine: true
            },
            {
              key: 'raid_umount',
              label: 'raid卸载',
              icon: '&#xe701;'
            }
          ]
    } else if (menuContainer.value === 'storage_space') {
      return isSpaceMounted(menuItemData.value)
        ? [
            {
              key: 'space_umount',
              label: '存储空间卸载',
              icon: '&#xe701;'
            }
          ]
        : [
            {
              key: 'space_mount',
              label: '存储空间挂载',
              icon: '&#xe67a;'
            },
            {
              key: 'space_destroy',
              label: '存储空间销毁',
              icon: '&#xe6d4;',
              danger: true
            }
          ]
    } else {
      return []
    }
  })

  /** 销毁类操作不可恢复，统一走一次二次确认 */
  const confirmDanger = (message: string, title: string, action: () => void) => {
    ElMessageBox.confirm(message, title, {
      type: 'warning',
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      confirmButtonClass: 'el-button--danger'
    })
      .then(action)
      .catch(() => {
        // 用户取消，什么都不做
      })
  }

  /** 销毁 RAID：ZFS 走 zpool destroy，软 RAID 走 mdadm 销毁 */
  const destroyRaid = (pool: Disk.Device.StoragePool) => {
    if (pool.pool_type === 'ZFS') {
      const dto: Api.Dto.DestroyZPool = {
        uuid: pool.uuid,
        pool_name: pool.pool_name,
        device_path: pool.vg_name
      }
      fetchDestroyZPool(dto).then(() => {
        refreshStorageSpaceData()
      })
    } else {
      const dto: Api.Dto.DestroySoftRaidParams = {
        uuid: pool.raid_detail_info.uuid,
        device_path: pool.raid_detail_info.device_path,
        disk_device_list: pool.raid_detail_info.disk_device_list
      }
      fetchDestroySoftRaid(dto).then(() => {
        refreshStorageSpaceData()
      })
    }
  }

  /**
   * 处理菜单项选择
   * @param item 选中的菜单项
   */
  const handleSelect = (item: MenuItemType) => {
    lastAction.value = `${item.label} (${item.key})`
    if (menuItemData.value) {
      switch (item.key) {
        case 'pool_create_space':
          emit('create-storage-space', menuItemData.value.pool_name)
          break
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
          confirmDanger(
            `销毁 RAID「${menuItemData.value.pool_name}」后，阵列配置与其上的存储空间将无法恢复，确认继续？`,
            '销毁 RAID',
            () => destroyRaid(menuItemData.value)
          )
          break
        case 'space_mount':
          storageSpaceMount(menuItemData.value)
          break
        case 'space_umount':
          storageSpaceUmount(menuItemData.value)
          break
        case 'space_destroy': {
          const space = menuItemData.value as unknown as Disk.Device.StorageSpace
          confirmDanger(
            `销毁存储空间「${space.space_name}」后，其中的数据将无法恢复，确认继续？`,
            '销毁存储空间',
            () => destroyStorageSpace(space)
          )
          break
        }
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
  /* ===== 每个存储池 = 一张卡片 ===== */
  .demo-collapse {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .demo-collapse :deep(.el-collapse) {
    overflow: hidden;
    background: var(--el-bg-color);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 10px;
    box-shadow: 0 1px 3px rgb(16 24 40 / 4%);
  }

  .demo-collapse :deep(.el-collapse-item__header) {
    height: auto;
    padding: 0;
    line-height: normal;
    border-bottom-color: var(--el-border-color-lighter);
  }

  /* 默认箭头贴边太紧，往内收一点 */
  .demo-collapse :deep(.el-collapse-item__arrow) {
    margin-right: 12px;
  }

  .demo-collapse :deep(.el-collapse-item__wrap) {
    border-bottom: none;
  }

  .demo-collapse :deep(.el-collapse-item__content) {
    padding: 0;
  }

  /* ===== 标题区 ===== */
  .pool-head {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    padding: 14px 18px 12px;
    text-align: left;
  }

  .pool-head-row {
    display: flex;
    gap: 14px;
    align-items: center;
    min-width: 0;
  }

  .pool-ring {
    position: relative;
    flex: none;
    width: 76px;
    height: 76px;
  }

  .pool-ring svg {
    width: 76px;
    height: 76px;
    transform: rotate(-90deg);
  }

  .pool-ring circle {
    fill: none;
    stroke-width: 8;
  }

  .ring-track {
    stroke: var(--el-fill-color);
  }

  .ring-value {
    stroke-linecap: round;
    transition: stroke-dasharray 0.4s ease;
  }

  .ring-text {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    line-height: 1.1;
  }

  .ring-text b {
    font-size: 17px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .ring-text b i {
    margin-left: 1px;
    font-size: 10px;
    font-style: normal;
    color: var(--el-text-color-secondary);
  }

  .ring-text span {
    margin-top: 2px;
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }

  .pool-main {
    flex: 1;
    min-width: 0;
  }

  .pool-title {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .pool-name {
    max-width: 260px;
    overflow: hidden;
    font-size: 15px;
    font-weight: 600;
    color: var(--el-text-color-primary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pool-sub {
    margin-top: 4px;
    overflow: hidden;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pool-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 8px;
  }

  .chip {
    padding: 0 8px;
    font-size: 12px;
    line-height: 20px;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-light);
    border-radius: 5px;
  }

  .pool-ops {
    flex: none;
  }

  .op-btn {
    display: inline-flex;
    gap: 4px;
    align-items: center;
    height: 30px;
    padding: 0 12px;
    font-size: 12.5px;
    color: var(--el-text-color-regular);
    cursor: pointer;
    background: var(--el-bg-color);
    border: 1px solid var(--el-border-color);
    border-radius: 7px;
    transition: all 0.2s;
  }

  .op-btn:hover {
    color: var(--el-color-primary);
    border-color: var(--el-color-primary);
  }

  /* 同步/重建进度条：横贯标题区 */
  .pool-progress {
    display: flex;
    gap: 10px;
    align-items: center;
  }

  .pp-label {
    flex: none;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .pp-bar {
    flex: 1;
  }

  /* ===== 正文区 ===== */
  .pool-body {
    padding: 12px 18px 16px;
  }

  .pool-kpis {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
  }

  .kpi {
    padding: 10px 12px;
    background: var(--el-fill-color-lighter);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 8px;
  }

  .kpi > span {
    display: block;
    margin-bottom: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .kpi > b {
    display: block;
    font-size: 17px;
    font-weight: 600;
    line-height: 1.25;
    color: var(--el-text-color-primary);
  }

  .kpi > b i {
    margin-left: 3px;
    font-size: 11px;
    font-style: normal;
    font-weight: 500;
    color: var(--el-text-color-secondary);
  }

  .kpi > em {
    display: block;
    margin-top: 2px;
    font-size: 11px;
    font-style: normal;
  }

  .kpi > em.ok {
    color: #3d9b43;
  }

  .kpi > em.warn {
    color: #c07a15;
  }

  .kpi > em.err {
    color: #d94444;
  }

  /* 区块标题 */
  .pool-sec {
    display: flex;
    gap: 8px;
    align-items: center;
    margin: 18px 0 8px;
  }

  .sec-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .sec-count {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .sec-line {
    flex: 1;
    height: 1px;
    background: var(--el-border-color-lighter);
  }

  .sec-hint {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .sec-hint.warn {
    color: #c07a15;
  }

  .pool-table {
    overflow: hidden;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 8px;
  }

  .pool-table :deep(.el-table th.el-table__cell) {
    font-weight: 400;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-lighter);
  }

  .pool-table :deep(.el-table__inner-wrapper::before) {
    display: none;
  }

  /* ===== 存储空间 ===== */
  .space-empty {
    padding: 14px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-lighter);
    border-radius: 8px;
  }

  .space-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .space-row {
    display: flex;
    gap: 14px;
    align-items: center;
    padding: 10px 12px;
    background: var(--el-fill-color-lighter);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 8px;
  }

  .space-id {
    width: 150px;
    min-width: 0;
  }

  .space-name {
    display: block;
    overflow: hidden;
    font-size: 13px;
    font-weight: 500;
    color: var(--el-text-color-primary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .space-path {
    display: block;
    overflow: hidden;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .space-usage {
    display: flex;
    flex: 1;
    gap: 10px;
    align-items: center;
    min-width: 0;
  }

  .bar {
    position: relative;
    flex: 1;
    height: 6px;
    overflow: hidden;
    background: var(--el-border-color-lighter);
    border-radius: 3px;
  }

  .bar > i {
    position: absolute;
    inset: 0 auto 0 0;
    min-width: 4px;
    background: var(--el-color-primary);
    border-radius: 3px;
  }

  .space-usage .num {
    flex: none;
    width: 34px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    text-align: right;
  }

  .space-cap {
    flex: none;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .space-cap b {
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    color: var(--el-text-color-secondary);
    cursor: pointer;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 6px;
  }

  .icon-btn:hover {
    color: var(--el-color-primary);
    background: var(--el-bg-color);
    border-color: var(--el-border-color-lighter);
  }

  /* ===== 状态胶囊 ===== */
  .pill {
    display: inline-flex;
    gap: 5px;
    align-items: center;
    height: 22px;
    padding: 0 8px;
    font-size: 12px;
    font-weight: 500;
    white-space: nowrap;
    border-radius: 6px;
  }

  .pill .dot {
    flex: none;
    width: 6px;
    height: 6px;
    background: currentcolor;
    border-radius: 50%;
  }

  .pill.ok {
    color: #3d9b43;
    background: rgb(103 194 58 / 13%);
  }

  .pill.warn {
    color: #c07a15;
    background: rgb(230 162 60 / 15%);
  }

  .pill.error {
    color: #d94444;
    background: rgb(245 108 108 / 13%);
  }

  .pill.info {
    color: #2f6fed;
    background: rgb(47 111 237 / 10%);
  }

  .num {
    font-variant-numeric: tabular-nums;
  }

  /* ===== 响应式 ===== */
  @media (width <= 1024px) {
    .pool-kpis {
      grid-template-columns: repeat(2, 1fr);
    }

    .space-row {
      flex-wrap: wrap;
    }

    .space-usage {
      flex-basis: 100%;
      order: 3;
    }
  }

  @media (width <= 640px) {
    .pool-head-row {
      flex-wrap: wrap;
    }

    .pool-chips {
      display: none;
    }

    .pool-kpis {
      grid-template-columns: 1fr;
    }

    .space-cap {
      display: none;
    }
  }
</style>
