<template>
  <div class="storage-space">
    <div class="menu-container" style="margin-bottom: 10px">
      <ElSpace wrap>
        <!--        <ElButton>状态信息</ElButton>-->
        <ElButton @click="handleCreateStoragePool">创建存储池</ElButton>
        <ElButton @click="handleCreateStorageSpace">创建存储空间</ElButton>
        <ElButton @click="statusPolicyVisible = true">状态管理</ElButton>
      </ElSpace>
    </div>
    <!--    存储空间详细信息显示-->
    <StorageSpace
      ref="storageSpaceRef"
      @create-storage-space="handleCreateStorageSpaceInPool"
      @create-storage-pool="handleCreateStoragePool"
    />
    <!--    创建存储空间弹窗-->
    <CreateStorageSpace
      v-model:visible="createStorageSpaceDialogVisible"
      :default-pool-name="createSpaceDefaultPoolName"
      @call-storage-method="handleCallStorageMethod"
    />
    <!--    创建存储池弹窗（与磁盘管理页共用同一套选盘/RAID 流程）-->
    <CreateStoragePoll v-model:visible="createStoragePoolDialogVisible" />
    <!--    状态管理：LVM 各状态的告警等级配置，改动即时生效 -->
    <StatusPolicyDialog v-model:visible="statusPolicyVisible" domain="lvm" />
  </div>
</template>

<script setup lang="ts">
  import { onActivated, onBeforeUnmount, onDeactivated, onMounted } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import StorageSpace from './modules/storage-space.vue'
  import CreateStorageSpace from '@views/storage-system/storage-manager/storage-space/modules/create-storage-space.vue'
  import CreateStoragePoll from '@views/storage-system/storage-manager/disk-manager/modules/create-storage-poll.vue'
  import StatusPolicyDialog from '@/components/custom/status-policy-dialog/index.vue'
  defineOptions({ name: 'StorageSpace' })
  // LVM 状态管理弹窗
  const statusPolicyVisible = ref(false)
  const createStorageSpaceDialogVisible = ref(false)
  // 打开弹窗时默认选中的存储池（为空则选列表第一个）
  const createSpaceDefaultPoolName = ref('')
  const handleCreateStorageSpace = () => {
    createSpaceDefaultPoolName.value = ''
    createStorageSpaceDialogVisible.value = true
  }
  /** 由存储池「操作」菜单触发：在该池上创建存储空间 */
  const handleCreateStorageSpaceInPool = (poolName: string) => {
    createSpaceDefaultPoolName.value = poolName
    createStorageSpaceDialogVisible.value = true
  }
  // 创建存储池弹窗
  const createStoragePoolDialogVisible = ref(false)
  const handleCreateStoragePool = () => {
    createStoragePoolDialogVisible.value = true
  }
  // 子组件实例：需按方法名动态调用，这里用 any 承接（原 ref(null) 会让调用处报不可调用）
  const storageSpaceRef = ref<any>(null)
  const handleCallStorageMethod = (methodName: any, ...args: any) => {
    // 校验：实例存在 + 方法存在
    if (storageSpaceRef.value && typeof storageSpaceRef.value[methodName] === 'function') {
      // 执行 StorageSpace 的方法并返回结果（可选）
      return storageSpaceRef?.value[methodName](...args)
    } else {
      console.warn(`StorageSpace 中不存在方法：${methodName}`)
    }
  }
  // 关闭后刷新列表：新建的存储池要立刻出现在本页（后端建完会停掉阵列，此处显示为「已停止」，挂载后才可建空间）
  watch(createStoragePoolDialogVisible, (visible) => {
    if (!visible) handleCallStorageMethod('refreshStorageSpaceData')
  })

  const route = useRoute()
  const router = useRouter()
  // 创建弹窗延迟打开：等页面切换动画走完再弹，避免遮罩与页面切换同时动画造成卡顿
  const CREATE_DIALOG_DELAY = 500
  let createDialogTimer: ReturnType<typeof setTimeout> | null = null
  const clearCreateDialogTimer = () => {
    if (createDialogTimer) {
      clearTimeout(createDialogTimer)
      createDialogTimer = null
    }
  }

  /** 从仪表盘空状态「创建 LVM 存储池」带 ?create=1 跳转而来：延迟打开创建弹窗并立即清理参数 */
  const consumeCreateQuery = () => {
    if (route.query.create !== '1') return
    const query = { ...route.query }
    delete query.create
    router.replace({ path: route.path, query })
    clearCreateDialogTimer()
    createDialogTimer = setTimeout(() => {
      createDialogTimer = null
      handleCreateStoragePool()
    }, CREATE_DIALOG_DELAY)
  }
  onMounted(consumeCreateQuery)
  onActivated(consumeCreateQuery)
  onDeactivated(clearCreateDialogTimer)
  onBeforeUnmount(clearCreateDialogTimer)
</script>

<style lang="scss" scoped>
  @use './style';

  /* 页面撑满剩余高度，供空状态卡片铺满内容区 */
  .storage-space {
    display: flex;
    flex-direction: column;
    min-height: var(--art-full-height, calc(100vh - 100px));
  }
</style>
