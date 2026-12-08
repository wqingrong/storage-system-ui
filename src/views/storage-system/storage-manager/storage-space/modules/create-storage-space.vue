<template>
  <!-- 弹窗容器 -->
  <el-dialog v-model="dialogVisible" title="创建存储空间" width="600px" @close="handleClose(false)">
    <!-- 步骤1：配置存储空间容量 -->
    <div style="background: white" v-if="currentStep === 0">
      <div style="font-size: 16px">配置存储空间容量</div>
      <div class="form-box">
        <p style="margin-bottom: 15px"
          >存储空间是用来存储数据,在存储池上创建。请先选择或创建存储池，然后继续</p
        >
        <el-form :model="createStorageSpaceFormData">
          <el-form-item label="存储池:" label-position="left" label-width="200px">
            <el-select
              v-model="createStorageSpaceFormData.vg_name"
              placeholder="请选择存储池"
              style="width: 300px"
            >
              <el-option
                v-for="item in storagePoolList"
                :label="item.pool_name"
                :value="item.vg_name"
                :key="item.vg_name"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="总容量:" label-position="left" label-width="200px">
            <span>{{
              getTargetStoragePoolItem(createStorageSpaceFormData.vg_name)?.storage_size
            }}</span>
          </el-form-item>
          <el-form-item label="可用容量:" label-position="left" label-width="200px">
            <span>{{
              getTargetStoragePoolItem(createStorageSpaceFormData.vg_name)?.free_size
            }}</span>
          </el-form-item>

          <el-form-item label="分配大小:" label-position="left" label-width="200px">
            <el-input
              v-model="createStorageSpaceFormData.space_size"
              placeholder="输入存储空间大小"
              type="number"
              :disabled="proportionFilled"
              :style="{ width: isLvmPool ? '220px' : '300px' }"
            />
            <!-- LVM 池可选单位：最小 MB，最大到存储池总容量的单位为止 -->
            <el-select
              v-if="isLvmPool"
              v-model="createStorageSpaceFormData.unit"
              placeholder="单位"
              :disabled="proportionFilled"
              style="width: 90px; margin-left: 8px"
            >
              <el-option v-for="item in availableUnits" :label="item" :value="item" :key="item" />
            </el-select>
          </el-form-item>

          <!-- 分配大小与按比例分配互斥：填了其一，另一个禁用 -->
          <el-form-item
            v-if="isLvmPool"
            label="按比例分配:"
            label-position="left"
            label-width="200px"
          >
            <el-input
              v-model="createStorageSpaceFormData.max_space_size"
              placeholder="输入最大空间比例(1-100)"
              type="number"
              :min="1"
              :max="100"
              :disabled="spaceSizeFilled"
              style="width: 220px"
            />
            <span style="margin-left: 8px">%</span>
          </el-form-item>

          <!-- 软 RAID（LVM）空间是定长卷，写满直接报 ENOSPC，所以单独给一个预警水位 -->
          <el-form-item
            v-if="isLvmPool"
            label="容量预警比例:"
            label-position="left"
            label-width="200px"
          >
            <el-input
              v-model="createStorageSpaceFormData.space_warn_pct"
              placeholder="输入容量预警比例(70-99)"
              type="number"
              :min="MIN_SPACE_WARN_PCT"
              :max="MAX_SPACE_WARN_PCT"
              style="width: 220px"
            />
            <span style="margin-left: 8px">%</span>
            <span class="form-hint">使用率超过该比例时提示，默认 {{ DEFAULT_SPACE_WARN_PCT }}%</span>
          </el-form-item>

          <el-form-item label="存储空间描述:" label-position="left" label-width="200px">
            <el-input
              v-model="createStorageSpaceFormData.desc_txt"
              placeholder="可选，输入存储空间描述"
              style="width: 300px"
            />
          </el-form-item>
        </el-form>
      </div>
    </div>

    <!-- 步骤2：选择文件系统 -->
    <div v-else-if="currentStep === 1">
      <div style="font-size: 16px">请选择文件系统 </div>
      <div class="form-box">
        <el-radio-group v-model="createStorageSpaceFormData.file_system" class="radio-group">
          <div v-for="file_system in fileSystemList" :key="file_system.value" class="radio-item">
            <el-radio
              class="radio-button"
              :value="file_system.value"
              :disabled="file_system.disable"
              >{{ file_system.label }}
            </el-radio>
            <div style="font-size: 14px !important">
              <span>{{ file_system.desc_txt }}</span>
            </div>
          </div>
        </el-radio-group>
      </div>
    </div>

    <!-- 步骤3：确认配置 -->
    <div v-else-if="currentStep === 2">
      <div style="font-size: 16px">存储空间配置信息</div>
      <div class="form-box">
        <!-- 表格结构 超出一定数量时显示滚动条-->
        <div>
          <div>
            <div class="form-item">
              <div style="width: 50%">存储池</div>
              <div style="width: 50%">{{
                getTargetStoragePoolItem(createStorageSpaceFormData.vg_name)?.pool_name
              }}</div>
            </div>
            <el-divider style="margin: 12px 0" />
          </div>
        </div>
        <!--        ---------------------------------------->
        <!-- 分配大小与按比例分配互斥展示：单位是%时显示比例，否则显示配置容量 -->
        <div v-if="createStorageSpaceFormData.unit !== '%'">
          <div class="form-item">
            <div style="width: 50%">配置容量</div>
            <div style="width: 50%"
              >{{ createStorageSpaceFormData.space_size }}{{ createStorageSpaceFormData.unit }}</div
            >
          </div>
          <el-divider style="margin: 12px 0" />
        </div>
        <div v-else>
          <div class="form-item">
            <div style="width: 50%">按比例分配</div>
            <div style="width: 50%">{{ createStorageSpaceFormData.max_space_size || '-' }}%</div>
          </div>
          <el-divider style="margin: 12px 0" />
        </div>
        <div v-if="isLvmPool">
          <div class="form-item">
            <div style="width: 50%">容量预警比例</div>
            <div style="width: 50%">{{ createStorageSpaceFormData.space_warn_pct || '-' }}%</div>
          </div>
          <el-divider style="margin: 12px 0" />
        </div>
        <div>
          <div class="form-item">
            <div style="width: 50%">文件系统</div>
            <div style="width: 50%"> {{ createStorageSpaceFormData.file_system }}</div>
          </div>
          <el-divider style="margin: 12px 0" />
        </div>
        <div>
          <div class="form-item">
            <div style="width: 50%">描述信息</div>
            <div style="width: 50%"> {{ createStorageSpaceFormData.desc_txt }}</div>
          </div>
          <el-divider style="margin: 12px 0" />
        </div>
      </div>
    </div>
    <!--创建成功的显示框-->
    <div v-else-if="currentStep === 3">
      <el-result
        v-if="resultResponse?.success"
        icon="success"
        style="height: 100px"
        title="存储池创建成功"
      />
      <el-result v-else icon="error" style="height: 100px" title="存储空间创建失败" />
      <div class="form-box">
        <div>
          <div class="form-item">
            <div style="width: 50%">存储池</div>
            <div style="width: 50%">{{ resultResponse?.storage_pool_name }}</div>
          </div>
          <el-divider style="margin: 12px 0" />

          <div class="form-item">
            <div style="width: 50%">存储空间</div>
            <div style="width: 50%">{{ resultResponse?.storage_space_name }}</div>
          </div>
          <el-divider style="margin: 12px 0" />

          <div class="form-item">
            <div style="width: 50%">容量</div>
            <div style="width: 50%">{{ resultResponse?.space_size }}</div>
          </div>
          <el-divider style="margin: 12px 0" />
          <div class="form-item">
            <div style="width: 50%">描述信息</div>
            <div style="width: 50%">{{ resultResponse?.desc_txt }}</div>
          </div>
          <el-divider style="margin: 12px 0" />
        </div>
      </div>
    </div>
    <!-- 底部按钮 -->
    <template #footer>
      <!--      <el-button v-if="currentStep == 1" style="float: left" @click="advancedSetup"-->
      <!--        >高级设置</el-button-->
      <!--      >-->
      <el-button
        v-if="currentStep <= 3 && currentStep != 0"
        @click="prevStep"
        :disabled="currentStep === 0 || resultResponse?.success"
        >上一步</el-button
      >
      <el-button type="primary" @click="nextStep" :disabled="isNextDisabled">
        {{ currentStep >= 2 ? '完成' : '下一步' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
  import { computed, ref, reactive, watch } from 'vue'
  import { fetchGetStoragePoolSimpleList, fetchNewtStorageSpace } from '@/api/system-manage'
  import { Disk } from '@/typings/disk'
  import { PoolType } from '@/enums/appEnum'

  interface Props {
    visible: boolean
    // 只展示指定类型的存储池（如 ZFS），不传则展示全部
    filterPoolType?: string
    // 默认选中的存储池名（pool_name，两类存储池都唯一）
    defaultPoolName?: string
  }
  // 软 RAID 存储空间容量预警：与后端 entity.DefaultLVMSpaceWarnPct / Min.. / Max.. 保持一致
  const DEFAULT_SPACE_WARN_PCT = 85
  const MIN_SPACE_WARN_PCT = 70
  const MAX_SPACE_WARN_PCT = 99

  // 创建存储空间的表单信息
  const createStorageSpaceFormData = reactive<Disk.Device.StorageSpaceFormData>({
    storage_pool_name: '',
    pool_type: '',
    vg_name: '',
    desc_txt: '',
    space_size: '',
    file_system: '',
    unit: '',
    max_space_size: '',
    space_warn_pct: DEFAULT_SPACE_WARN_PCT
  })

  // 创建获取当前选中的存储空间对象
  const getTargetStoragePoolItem = (vg_name: string) => {
    return storagePoolList.value.find((item) => item.vg_name === vg_name)
  }

  // ---------- LVM 分配大小：数值 + 单位，另有按比例分配（与 ZFS 创建弹窗同一套交互） ----------
  const LVM_UNITS = ['MB', 'GB', 'TB', 'PB'] as const
  type LvmUnit = (typeof LVM_UNITS)[number]

  const isLvmPool = computed(
    () => createStorageSpaceFormData.pool_type === PoolType.POOL_TYPE_SOFT_LVM
  )

  /** 把 "1.82TB"、"500.00GB"、"G" 这类容量文本里的单位归一成可选档位 */
  const normalizeUnit = (raw?: string): LvmUnit => {
    const letters = (raw ?? '').toUpperCase().replace(/[^A-Z]/g, '')
    const map: Record<string, LvmUnit> = {
      B: 'MB',
      KB: 'MB',
      M: 'MB',
      MB: 'MB',
      G: 'GB',
      GB: 'GB',
      T: 'TB',
      TB: 'TB',
      P: 'PB',
      PB: 'PB'
    }
    return map[letters] ?? 'GB'
  }

  /** 当前存储池总容量的单位：可选单位到它为止（500GB 的池只有 MB / GB） */
  const poolMaxUnit = computed<LvmUnit>(() =>
    normalizeUnit(getTargetStoragePoolItem(createStorageSpaceFormData.vg_name)?.storage_size)
  )

  const availableUnits = computed<LvmUnit[]>(() => {
    const max = LVM_UNITS.indexOf(poolMaxUnit.value)
    return LVM_UNITS.slice(0, max >= 0 ? max + 1 : 1)
  })

  // 分配大小与按比例分配互斥：填了其一，另一个输入框禁用
  const spaceSizeFilled = computed(() => createStorageSpaceFormData.space_size !== '')
  const proportionFilled = computed(() => createStorageSpaceFormData.max_space_size !== '')

  /** 选一个落在可选范围内的默认单位，优先用存储池自身的单位 */
  const pickUnit = (poolUnit?: string): LvmUnit => {
    const unit = normalizeUnit(poolUnit)
    if (availableUnits.value.includes(unit)) {
      return unit
    }
    return availableUnits.value[availableUnits.value.length - 1] ?? 'MB'
  }

  // 按比例分配时单位固定为 %；切回分配大小时恢复成存储池对应的单位
  watch(proportionFilled, (filled) => {
    if (!isLvmPool.value) {
      return
    }
    createStorageSpaceFormData.unit = filled
      ? '%'
      : pickUnit(getTargetStoragePoolItem(createStorageSpaceFormData.vg_name)?.unit)
  })

  const fileSystemList = [
    {
      label: 'zfs',
      value: 'zfs',
      desc_txt:
        '高可靠、强安全、易管理、超大规模于一体的现代文件系统，核心优势在于数据永不静默损坏、写时复制保障一致性、存储池化管理、内置 RAID 与快照 / 克隆 / 压缩 / 去重',
      disable: false
    },
    {
      label: 'btrfs',
      value: 'btrfs',
      desc_txt: '支持快照 / 克隆、空间配额、数据校验，适合需要高级数据管理的场景。',
      disable: false
    },
    {
      label: 'ext4',
      value: 'ext4',
      desc_txt: '兼容性强（适配旧系统）、稳定性高，是 Linux 系统的基础选择。',
      disable: false
    },
    {
      label: 'xfs ',
      value: 'xfs ',
      desc_txt: '读写性能出色，支持超大容量存储，适合高负载的大文件场景。',
      disable: false
    }
  ]

  // 创建成功的返回值
  const resultResponse = ref<Disk.Device.NewStorageSpaceResult>()
  const props = defineProps<Props>()

  const emit = defineEmits<{
    (e: 'update:visible', value: boolean): void
    (e: 'call-storage-method', methodName: string, ...args: any[]): void
  }>()

  // 弹窗显隐
  const dialogVisible = ref(false)
  // 当前步骤（0=步骤1，1=步骤2，2=步骤3）
  const currentStep = ref(0)

  // 监听visible变化
  watch(
    () => props.visible,
    (newVal) => {
      dialogVisible.value = newVal
      if (newVal) {
        // 弹窗打开的情况
        resetSteps()
        loadingStoragePoolList()
      }
    }
  )

  watch(
    () => createStorageSpaceFormData.vg_name,
    (newVal) => {
      let item = getTargetStoragePoolItem(newVal)
      if (item) {
        createStorageSpaceFormData.storage_pool_name = item.pool_name
        createStorageSpaceFormData.pool_type = item.pool_type
        if (item.pool_type === PoolType.POOL_TYPE_SOFT_LVM) {
          // LVM 分配大小 = 数值 + 单位（MB/GB/TB/PB），比例模式下单位固定 %
          if (!proportionFilled.value) {
            createStorageSpaceFormData.unit = pickUnit(item.unit)
          }
        } else {
          // ZFS 池沿用原逻辑：单位由存储池决定，也不提供按比例分配
          createStorageSpaceFormData.unit = item.unit
          createStorageSpaceFormData.max_space_size = ''
        }
        if (createStorageSpaceFormData.pool_type === PoolType.POOL_TYPE_ZFS) {
          createStorageSpaceFormData.file_system = 'zfs'
          // ZFS 存储空间不用这个阈值（容量水位的告警在池级），提交时传 0
          createStorageSpaceFormData.space_warn_pct = 0
          fileSystemList.forEach((item) => {
            item.disable = item.label !== 'zfs'
          })
        } else {
          createStorageSpaceFormData.file_system = 'btrfs'
          // 在 ZFS 池上填过的值切回来要复原，否则会带着 0 一路提交
          if (!createStorageSpaceFormData.space_warn_pct) {
            createStorageSpaceFormData.space_warn_pct = DEFAULT_SPACE_WARN_PCT
          }
          fileSystemList.forEach((item) => {
            item.disable = item.label === 'zfs'
          })
        }
      }
    }
  )

  const storagePoolList = ref<Disk.Device.StoragePoolSimpleInfo[]>([])
  const loadingStoragePoolList = () => {
    fetchGetStoragePoolSimpleList().then((res) => {
      let records = res.records
      if (props.filterPoolType) {
        records = records.filter(
          (item: Disk.Device.StoragePoolSimpleInfo) => item.pool_type === props.filterPoolType
        )
      }
      storagePoolList.value = records
      if (storagePoolList.value.length > 0) {
        // 优先选中指定的存储池，否则默认选中第一个
        // 按 pool_name 匹配：ZFS 池的 vg_name 是 "/zpool1-RAIDZ1"，软 RAID 是卷组名，两者命名规则不同
        const target = storagePoolList.value.find(
          (item) => item.pool_name === props.defaultPoolName
        )
        createStorageSpaceFormData.vg_name = target
          ? target.vg_name
          : storagePoolList.value[0].vg_name
      }
    })
  }

  // 重置步骤和表单,设置默认信息
  const resetSteps = () => {
    currentStep.value = 0
    createStorageSpaceFormData.file_system = 'btrfs'
    createStorageSpaceFormData.unit = ''
    createStorageSpaceFormData.space_size = ''
    createStorageSpaceFormData.max_space_size = ''
    createStorageSpaceFormData.space_warn_pct = DEFAULT_SPACE_WARN_PCT
    createStorageSpaceFormData.vg_name = ''
    createStorageSpaceFormData.storage_pool_name = ''
    createStorageSpaceFormData.desc_txt = ''
  }

  // 关闭弹窗
  const handleClose = (isRefresh: boolean) => {
    if (isRefresh) {
      emit('call-storage-method', 'refreshStorageSpaceData', '参数1', '参数2')
    }
    emit('update:visible', false)
  }

  // 下一步按钮是否禁用：步骤1 需选存储池，分配大小 / 按比例分配二选一，比例需在 1~100
  const isNextDisabled = computed(() => {
    if (currentStep.value !== 0) {
      return false
    }
    if (!createStorageSpaceFormData.vg_name) {
      return true
    }
    const pct = createStorageSpaceFormData.max_space_size
    if (pct !== '' && !(Number(pct) >= 1 && Number(pct) <= 100)) {
      return true
    }
    if (!spaceSizeFilled.value && !proportionFilled.value) {
      return true
    }
    // 分配大小必须是正数；比例已单独校验区间
    if (spaceSizeFilled.value && !(Number(createStorageSpaceFormData.space_size) > 0)) {
      return true
    }
    // 软 RAID 的容量预警比例必须落在 70~99（后端同样会校验，这里只是提前拦）
    if (isLvmPool.value) {
      const warnPct = Number(createStorageSpaceFormData.space_warn_pct)
      if (!(warnPct >= MIN_SPACE_WARN_PCT && warnPct <= MAX_SPACE_WARN_PCT)) {
        return true
      }
    }
    return false
  })

  // 下一步
  const nextStep = () => {
    // 提交表单信息
    if (currentStep.value === 2) {
      // 后端 space_warn_pct 是 int，输入框给的是字符串，这里统一转成数字再提交
      const payload: Disk.Device.StorageSpaceFormData = {
        ...createStorageSpaceFormData,
        space_warn_pct: isLvmPool.value
          ? Number(createStorageSpaceFormData.space_warn_pct || DEFAULT_SPACE_WARN_PCT)
          : 0
      }
      fetchNewtStorageSpace(payload)
        .then((res) => {
          resultResponse.value = res
          currentStep.value++
        })
        .catch(() => {
          currentStep.value++
        })
    } else if (currentStep.value === 3) {
      handleClose(true)
    } else {
      currentStep.value++
    }
  }

  // 上一步
  const prevStep = () => {
    currentStep.value--
  }
</script>

<style scoped>
  .el-dialog__body {
    padding: 0 !important;
  }

  .form-box {
    padding: 20px;
  }

  .form-item {
    height: 20px;
    display: flex;
    align-items: center;
  }

  /* 字段旁的说明文字：比表单主文字低一级，不抢视线 */
  .form-hint {
    margin-left: 8px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .radio-group {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
  }

  .radio-button {
    margin-bottom: 10px; /* 调整间距 */
  }

  .radio-group {
    /* 若需要竖向排列，可加flex布局（也可用direction="vertical"） */
    display: flex;
    flex-direction: column;
    gap: 12px; /* 选项之间的垂直间距 */
  }

  /* 单个选项容器：控制单选按钮和描述的布局 */
  .radio-item {
    width: 100%;
    display: flex;
    align-items: flex-start; /* 单选按钮和描述顶部对齐（可选） */
    flex-direction: column;
    cursor: pointer; /* 鼠标悬浮手型，提升体验 */
  }

  /* 单选按钮：可选（调整样式） */
  .radio-button {
    /* 固定单选按钮的位置，避免被描述文字挤压 */
    flex-shrink: 0;
  }

  /* 可选：选中时描述文字的样式（增强交互） */
  .radio-item :deep(.el-radio__input.is-checked) + .el-radio__label + .radio-desc {
    color: #1989fa; /* 匹配Element UI的主色调，可自定义 */
    font-weight: 500;
  }
</style>
