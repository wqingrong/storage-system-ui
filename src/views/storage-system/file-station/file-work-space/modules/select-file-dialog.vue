<template>
  <ElDialog
    v-model="dialogVisible"
    title="选择路径"
    width="80%"
    align-center
    class="menu-container"
  >
    <div>
      <div class="tree-container" style="height: 550px">
        <div>
          <ElCard class="art-table-card" shadow="never" style="margin-top: 0">
            <template #header>
              <b>挂载点</b>
            </template>
            <ElScrollbar style="width: 100%; overflow-x: auto">
              <div style="min-width: 100px; width: max-content">
                <ElTree
                  ref="treeRef"
                  :data="treeData"
                  :props="treeProps"
                  node-key="id"
                  default-expand-all
                  highlight-current
                  @node-click="(treeNode) => handleNodeClick(treeNode, true)"
                >
                  <template #default="{ node }">
                    <ThemeSvg :src="folder" style="width: 18px; height: 18px" />
                    {{ node.label }}
                  </template>
                </ElTree>
              </div>
            </ElScrollbar>
          </ElCard>
        </div>
        <div class="right-content">
          <div class="menu-container" style="margin-bottom: 10px">
            <ElSpace wrap>
              <ElButton @click="handleNewDirectory">新建文件夹</ElButton>
              <ElButton @click="handleRenameFileInfo" :disabled="selectionFileInfoRows.length !== 1"
                >重命名</ElButton
              >
              <ElButton
                @click="handleDeleteFileInfos"
                :loading="deleteSubmitting"
                :disabled="selectionFileInfoRows.length === 0"
                >删除</ElButton
              >
            </ElSpace>
          </div>
          <ElCard class="art-table-card" shadow="never" style="height: 500px">
            <ArtTableHeader
              v-model:columns="columnChecks"
              :loading="loading"
              @refresh="refreshData"
              layout="search, refresh, size, fullscreen, columns"
            >
              <template #left>
                <div class="art-table-breadcrumb">
                  <!-- 返回上一级按钮 -->
                  <el-button
                    text
                    :disabled="pathHistory.length <= 1"
                    @click="goBack"
                    :icon="ArrowLeft"
                  />

                  <!-- 前进下一级按钮 -->
                  <el-button
                    text
                    :disabled="forwardStack.length === 0"
                    @click="goForward"
                    :icon="ArrowRight"
                  />

                  <!-- 当前路径显示 -->
                  <span class="path-name">{{ currentPathName }}</span>
                </div>
              </template>
            </ArtTableHeader>

            <ArtTable
              rowKey="id"
              :data="data"
              :columns="columns"
              :border="false"
              :pagination="pagination"
              @sort-change="handleSortChange"
              @row-dblclick="dbClickWorkSpaceFile"
              @selection-change="handleSelectionFileInfo"
              @pagination:size-change="handleSizeChange"
              @pagination:current-change="handleCurrentChange"
              @row-contextmenu="handleRowContextMenu"
            >
            </ArtTable>
          </ElCard>
        </div>
      </div>

      <!-- 右键悬浮菜单 重构 -->
      <div
        v-if="contextMenuVisible"
        class="file-context-menu"
        :style="{ left: contextMenuX + 'px', top: contextMenuY + 'px' }"
        @click.stop
      >
        <div class="menu-item" @click="contextMenuRename">重命名</div>
        <div class="divider"></div>
        <div class="menu-item" @click="contextMenuComputeFileAttribute">属性</div>
        <div v-if="rightClickRow?.is_dir" class="menu-item" @click="contextMenuOpenDir"
          >进入文件夹</div
        >
      </div>

      <create-dir-dialog
        v-model:visible="createDirVisible"
        type="create"
        :father_path="currentPathName ? currentPathName : ''"
        @create-directory="submitCreateDirectory"
      />
      <rename-dialog
        v-model:visible="renameVisible"
        :file-info="selectionFileInfoRows.length > 0 ? selectionFileInfoRows[0] : { name: '' }"
        @submit-rename="submitRename"
      />
      <!--   查看文件属性菜单信息-->
      <file-attribute-dialog
        v-model:visible="attributeVisible"
        :file-info="selectionFileInfoRows.length > 0 ? selectionFileInfoRows[0] : { name: '' }"
      />
    </div>
    <!-- 底部按钮区域 -->
    <div class="dialog-footer">
      <ElButton @click="handleCancel">取消</ElButton>
      <ElButton type="primary" @click="handleConfirm">确定</ElButton>
    </div>
  </ElDialog>
</template>

<script setup lang="ts">
  import { useTable } from '@/composables/useTable'
  import { ref, onMounted } from 'vue' // 加入 nextTick
  import {
    fetchGetDirInfoList,
    fetchGetFileInfoList,
    fetchGetStoragePathList,
    fetchNewFolder,
    fetchRenamePath
  } from '@/api/file-station-service'
  import { FileStoryField, SortType } from '@/enums/formEnum'
  import folder from '@imgs/svg/folder.svg'
  import { ElIcon, ElMessageBox } from 'element-plus'
  import { Folder, Document, ArrowRight, ArrowLeft } from '@element-plus/icons-vue'
  import CreateDirDialog from '@views/storage-system/file-station/file-work-space/modules/create-dir-dialog.vue'
  import RenameDialog from '@views/storage-system/file-station/file-work-space/modules/rename-dialog.vue'
  import { fetchSubmitDeleteDirectory } from '@/api/task-service'
  import type { RenamePathReq } from '@/entity/file-station'
  import FileAttributeDialog from '@views/storage-system/file-station/file-work-space/modules/file-attribute-dialog.vue'

  interface Props {
    visible: boolean
  }
  interface Emits {
    (e: 'update:visible', value: any): void
    (e: 'submitRename', formData: any): void
  }

  const props = defineProps<Props>()
  const emit = defineEmits<Emits>()

  const dialogVisible = computed({
    get: () => props.visible,
    set: (value) => emit('update:visible', value)
  })

  watch(
    () => props.visible,
    (value) => {
      if (value) {
        loadingRootPath()
      }
    }
  )
  // 右键菜单相关
  /**
   * 表格行右键菜单
   */
  // 右键菜单相关
  const contextMenuVisible = ref(false)
  const contextMenuX = ref(0)
  const contextMenuY = ref(0)
  const rightClickRow = ref<FileInfo | null>(null)

  // 右键行触发
  const handleRowContextMenu = (row: FileInfo, column: any, event: MouseEvent) => {
    event.preventDefault()
    // 阻止冒泡，不会被外层点击立刻关闭
    event.stopPropagation()
    rightClickRow.value = row
    // 同步选中行，保证删除/重命名读取数据正常
    handleSelectionFileInfo([row])
    // 鼠标屏幕坐标，精准定位
    contextMenuX.value = event.clientX
    contextMenuY.value = event.clientY
    contextMenuVisible.value = true
  }

  // 空白处关闭菜单
  const closeContextMenu = () => {
    contextMenuVisible.value = false
    selectionFileInfoRows.value = []
  }

  // 右键菜单 - 重命名
  const contextMenuRename = () => {
    contextMenuVisible.value = false
    if (!rightClickRow.value) return
    renameVisible.value = true
  }

  // 右键菜单 - 进入文件夹
  const contextMenuOpenDir = async () => {
    contextMenuVisible.value = false
    if (!rightClickRow.value || !rightClickRow.value.is_dir) return
    await dbClickWorkSpaceFile(rightClickRow.value)
  }

  const contextMenuComputeFileAttribute = () => {
    attributeVisible.value = true
    contextMenuVisible.value = false
  }

  const createDirVisible = ref(false)
  const renameVisible = ref(false)
  const attributeVisible = ref(false)
  defineOptions({ name: 'TreeTable' })

  interface FileListParams {
    path: string
    sort_field: number
    sort_type: string
  }

  const workSpaceFileInfoParams = ref<FileListParams>({
    path: '',
    sort_field: 1,
    sort_type: SortType.ASC
  })

  class FileInfo {
    id: string
    name: string
    size: string
    total_bytes: number
    is_dir: boolean
    path: string
    ownerName: string
    group_name: string
    permission: string
    modify_time: string
    children: any
    extension: string

    // 构造函数：new 时自动初始化所有字段
    constructor(
      id: string = '',
      name: string = '',
      size: string = '',
      is_dir: boolean = false,
      path: string = '',
      ownerName: string = '',
      group_name: string = '',
      permission: string = '',
      modify_time: string = '',
      extension: string = '',
      total_bytes: number = 0,
      children: any = []
    ) {
      this.id = id
      this.name = name
      this.total_bytes = total_bytes
      this.size = size
      this.is_dir = is_dir
      this.path = path
      this.ownerName = ownerName
      this.group_name = group_name
      this.permission = permission
      this.modify_time = modify_time
      this.children = children
      this.extension = extension
    }
  }

  /** 删除请求提交中，避免重复提交 */
  const deleteSubmitting = ref(false)

  const handleDeleteFileInfos = async () => {
    if (deleteSubmitting.value) return
    if (selectionFileInfoRows.value.length === 0) return

    const rows = selectionFileInfoRows.value.map((row) => ({ ...row }))
    const dirCount = rows.filter((row) => row.is_dir).length
    const fileCount = rows.length - dirCount

    const typeParts: string[] = []
    if (dirCount > 0) typeParts.push(`${dirCount} 个文件夹`)
    if (fileCount > 0) typeParts.push(`${fileCount} 个文件`)

    const names = rows.map((row) => row.name).filter(Boolean)
    const preview =
      names.length <= 3 ? names.join('、') : `${names.slice(0, 3).join('、')} 等 ${names.length} 项`

    try {
      await ElMessageBox.confirm(
        `即将删除 ${typeParts.join('、')}：\n${preview}\n\n删除后将无法恢复，是否继续？`,
        '删除确认',
        {
          confirmButtonText: '确定删除',
          cancelButtonText: '取消',
          type: 'warning',
          confirmButtonClass: 'el-button--danger',
          customClass: 'file-delete-confirm',
          // 不自动聚焦「确定删除」，避免回车误删
          autofocus: false,
          distinguishCancelAndClose: true
        }
      )
    } catch {
      // 用户取消
      return
    }

    deleteSubmitting.value = true
    try {
      await fetchSubmitDeleteDirectory({ path_list: rows.map((item) => item.path) })
      // 删除是异步任务，这里只把列表拉一次；稍后用户刷新即可看到最终结果
      selectionFileInfoRows.value = []
      refreshData()
    } finally {
      deleteSubmitting.value = false
    }
  }

  // 新建文件夹的弹窗
  const handleNewDirectory = () => {
    createDirVisible.value = true
  }

  // 点击确定创建文件夹
  const submitCreateDirectory = (params: any) => {
    fetchNewFolder(params).then((res) => {
      let nodeValue = new FileInfo()
      Object.assign(nodeValue, res)
      data.value.push(res)
      let node = treeRef.value.getNode(pathHistory.value.at(-1)?.id)
      if (node) {
        node.data.children.push(nodeValue)
      }
    })
  }

  const handleRenameFileInfo = () => {
    renameVisible.value = true
  }

  // 提交了确定重命名的请求参数
  // 请求体严格对齐后端 entity.RenameFileParams：{ name, path, id }
  const submitRename = async (params: FileInfo) => {
    const newName = String(params?.name ?? '').trim()
    if (!newName) {
      ElMessage.warning('名称不能为空')
      return
    }
    if (/[\\/:*?"<>|]/.test(newName)) {
      ElMessage.warning('名称不能包含 \\ / : * ? " < > |')
      return
    }
    // 弹窗回传的是副本，path / id 仍是重命名前的值，可直接作为请求参数
    const body: RenamePathReq = { name: newName, path: params.path, id: params.id }
    if (!body.path || !body.id) {
      ElMessage.warning('缺少路径信息，请刷新列表后重试')
      refreshData()
      return
    }

    try {
      const res = await fetchRenamePath(body)
      const renamed = Object.assign(new FileInfo(), res)

      // 目录重命名后 id（加密路径）会变：只改字段会让 node-key 停在旧值，
      // 必须删掉旧节点再按新数据插入，子节点丢弃等展开时按新路径重拉
      if (renamed.is_dir) {
        const node = treeRef.value?.getNode(body.id)
        if (node) {
          const parentData = node.parent?.data
          const parentId = Array.isArray(parentData) ? '' : parentData?.id
          treeRef.value.remove(body.id)
          if (parentId) treeRef.value.append({ ...renamed, children: [] }, parentData)
          else treeRef.value.append({ ...renamed, children: [] })
        }
      }
      refreshData()
    } catch {
      refreshData()
    }
  }
  // 多选选中的文件列表
  const selectionFileInfoRows = ref<FileInfo[]>([])
  const treeData = ref([])
  const treeRef = ref() // 加这行

  const pathHistory = ref<FileInfo[]>([]) // 路径历史栈
  const forwardStack = ref<FileInfo[]>([]) // 前进栈
  const currentPathName = computed(() => pathHistory.value.at(-1)?.path) // 当前路径名

  // 返回上一级
  const goBack = () => {
    if (pathHistory.value.length <= 1) {
      ElMessage.warning('已经是最顶层目录')
      return
    }
    // 把当前路径压入前进栈
    forwardStack.value.push(pathHistory.value.pop()!)
    // 刷新数据（切换到上一级目录）
    handleNodeClick(pathHistory.value.at(-1)!, false)
  }

  // 前进下一级
  const goForward = () => {
    if (forwardStack.value.length === 0) {
      ElMessage.warning('没有可前进的目录')
      return
    }
    const nextNode = forwardStack.value.pop()!
    pathHistory.value.push(nextNode)
    handleNodeClick(nextNode, false)
  }

  const loadNodeChildren = async (node: FileInfo) => {
    if (node.children && node.children.length > 0) return
    const res = await fetchGetDirInfoList({
      path: node.path,
      size: 1,
      current: 1,
      sort_field: FileStoryField.NAME,
      sort_type: SortType.ASC
    })

    if (res.records) {
      node.children = res.records.map((item: FileInfo) => {
        return { ...new FileInfo(), ...item }
      })
    }
  }
  //  加载顶层的列表名称
  const loadingRootPath = () => {
    fetchGetStoragePathList().then((res) => {
      treeData.value = res.map((item: any) => {
        return { ...new FileInfo(), ...item }
      })
      if (treeData.value.length > 0) {
        handleNodeClick(treeData.value[0], true)
      }
    })
  }
  // 树形数据 - 组织架构示例

  const treeProps = {
    children: 'children',
    label: 'name'
  }

  const handleNodeClick = async (data: any, isHistory: boolean) => {
    // 节流...
    Object.assign(searchParams, { path: data.path })
    await refreshData()
    await loadNodeChildren(data)
    if (isHistory) pathHistory.value.push(data)
  }

  const dbClickWorkSpaceFile = async (row: FileInfo) => {
    if (!row.is_dir) return
    let targetNode = treeRef.value.getNode(row.id)

    if (targetNode) {
      await handleNodeClick(targetNode.data, true)
      treeRef.value.setCurrentKey(targetNode.data.id, true)
      scrollToTreeNode(targetNode.data.id)
      targetNode.expand()
    }
  }

  // 滚动到指定区域
  const scrollToTreeNode = (nodeId: string) => {
    // 获取树节点对应的 DOM 元素
    const nodeElement = document.querySelector(`[data-key="${nodeId}"]`)
    if (nodeElement) {
      nodeElement.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      })
    }
  }

  // 监听排序字段的变化
  const handleSortChange = (field: any) => {
    console.log(field)
    const sortParams = { sort_field: FileStoryField.NAME, sort_type: SortType.ASC }
    switch (field.prop) {
      case 'name':
        sortParams.sort_field = FileStoryField.NAME
        break
      case 'size':
        sortParams.sort_field = FileStoryField.SIZE
        break
      case 'modify_time':
        sortParams.sort_field = FileStoryField.MODIFY_TIME
        break
      default:
        break
    }
    if (field.order) {
      if (field.order === 'ascending') {
        sortParams.sort_type = SortType.ASC
      }
      if (field.order === 'descending') {
        sortParams.sort_type = SortType.DESC
      }
    }
    Object.assign(searchParams, sortParams)
    refreshData()
  }

  const loadingFetchGetFileInfo = async (params: any) => {
    if (params.path) return fetchGetFileInfoList(params)
    return { records: [] }
  }

  const {
    data,
    columns,
    columnChecks,
    loading,
    pagination,
    refreshData,
    searchParams,
    handleSizeChange,
    handleCurrentChange
  } = useTable({
    core: {
      apiFn: loadingFetchGetFileInfo,
      apiParams: {
        current: 1,
        size: 20,
        ...workSpaceFileInfoParams.value
      },
      columnsFactory: () => [
        {
          type: 'selection',
          width: 55,
          align: 'center'
        },
        {
          prop: 'name',
          label: '文件名',
          sortable: 'custom',
          formatter: (row: any) => {
            // 判断是文件夹还是文件
            const isFolder = row.is_dir
            const iconColor = isFolder ? '#E6A23C' : '#909399'
            const iconName = isFolder ? Folder : Document

            return h('div', { style: 'display: flex; align-items: center; gap: 6px;' }, [
              // 图标
              h(
                ElIcon,
                {
                  color: iconColor,
                  style: 'width: 18px; height: 18px;font-size:18px'
                },
                () => h(iconName)
              ),

              // 文件名
              h('span', {}, row.name)
            ])
          }
        },
        {
          prop: 'extension',
          label: '类型',
          formatter: (row: any) => (row.is_dir ? '文件夹' : row.extension)
        },
        {
          prop: 'permission',
          label: '权限'
        },
        {
          prop: 'size',
          label: '大小',
          sortable: 'custom'
        },
        {
          prop: 'modify_time',
          label: '修改时间',
          sortable: 'custom'
        }
      ]
    }
  })

  // 当前选中的行数据
  const handleSelectionFileInfo = (selectionRows: FileInfo[]) => {
    selectionFileInfoRows.value = selectionRows
  }

  const handleConfirm = () => {}
  const handleCancel = () => {}
</script>

<style lang="scss" scoped>
  .tree-container {
    box-sizing: border-box;
    display: flex;
    gap: 16px;
    height: 100%;

    .left-sidebar {
      flex-shrink: 0;
      width: 300px;
      max-width: 800px;
      height: 100%;
      overflow: hidden; /* 重要 */
    }

    /* 让树节点不自动换行，才能横向滚动 */
    :deep(.el-tree-node__content) {
      white-space: nowrap;
    }

    .right-content {
      flex-grow: 1;
      min-width: 0;
      height: 100%;
    }

    .art-table-card {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
  }

  @media screen and (max-width: $device-ipad) {
    .tree-container {
      display: block;
      gap: 0;
      height: auto;

      .left-sidebar {
        width: 100%;
        height: auto;
        margin-bottom: 20px;
      }
    }
  }
  /* 面包屑样式：和表头对齐、紧凑美观 */
  .art-table-breadcrumb {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 32px;
  }

  /* 当前路径文字样式 */
  .path-name {
    margin-left: 4px;
    font-size: 13px;
    color: #303133;
    font-weight: 500;
  }
  .file-context-menu {
    position: fixed;
    z-index: 99999;
    width: 120px;
    background: #fff;
    border: 1px solid #e4e7ed;
    border-radius: 4px;
    box-shadow: 0 2px 12px 0 rgba(0, 0, 0, 0.08);
    padding: 4px 0;

    .menu-item {
      padding: 7px 16px;
      font-size: 13px;
      cursor: pointer;
      &:hover {
        background-color: #f5f7fa;
        color: #409eff;
      }
    }

    .divider {
      height: 1px;
      margin: 4px 0;
      background-color: #e4e7ed;
    }
  }
  // 底部按钮
  .dialog-footer {
    line-height: 50px;
    margin-bottom: 0px;
    height: 50px;
    float: right;
    margin-top: 9px;
  }
</style>
