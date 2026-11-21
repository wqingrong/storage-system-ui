<template>
  <div class="art-full-height">
    <div class="tree-container">
      <div class="right-content art-full-height" style="margin-bottom: 40px">
        <ElCard class="art-table-card" shadow="never">
          <ArtTableHeader v-model:columns="columnChecks" :loading="loading" @refresh="refreshData">
            <template #left>
              <ElSpace wrap>
                <ElButton @click="showGroupDialog('add')">添加端口</ElButton>
                <ElButton @click="handleDeleteGroups"
                  >删除用户组({{ selectedGroupRows.length }})</ElButton
                >
              </ElSpace>
            </template>
          </ArtTableHeader>
          <ArtTable
            :loading="loading"
            :data="data"
            :columns="columns"
            :pagination="pagination"
            @selection-change="handleSelectionChange"
            @pagination:size-change="handleSizeChange"
            @pagination:current-change="handleCurrentChange"
          >
          </ArtTable>
        </ElCard>
      </div>
    </div>
    <!-- 用户弹窗 -->
    <UserDialog v-model:visible="dialogVisible" :type="dialogType" @submit="handleDialogSubmit" />
    <!--    用户组弹出-->
    <GroupDialog
      v-model:visible="dialogAddGroupVisible"
      :type="dialogType"
      :groupData="currentGroupItem"
      @groupAddSubmit="handleAddGroupDialogSubmit"
      @groupEditSubmit="handleEditGroupDialogSubmit"
    />
  </div>
</template>

<script setup lang="ts">
  import { useTable } from '@/composables/useTable'
  import { fetchAddGroup, fetchDelGroups, fetchEditGroup } from '@/api/system-manage'
  import { fetchParesPortList } from '@/api/safety-protection'
  import UserDialog from './modules/user-dialog.vue'
  import SysGroup = Api.Sys.SysGroup
  import GroupDialog from '@views/storage-system/safety-protection/firewall-port-manager/modules/group-dialog.vue'
  import ArtButtonTable from '@/components/core/forms/art-button-table/index.vue'
  import { ElMessageBox, ElTag } from 'element-plus'

  const dialogType = ref<Form.DialogType>('add')
  const dialogVisible = ref(false)
  const dialogAddGroupVisible = ref(false)
  let currentGroupItem = ref<SysGroup>()
  const selectedGroupRows = ref<SysGroup[]>([])

  // 当前选中的用户组选项
  defineOptions({ name: 'GroupsManager' })

  const showGroupDialog = (type: Form.DialogType, row?: SysGroup): void => {
    dialogType.value = type
    dialogAddGroupVisible.value = true
    if (type === 'edit') {
      currentGroupItem.value = row
    }
  }
  // 当前开放端口的对象结构
  interface OpenPort {
    port: string
    protocol: string
    source_ip: string
    dest_ip: string
    action: string
    enable: boolean
    serviceNam: string
  }

  /**
   * 处理弹窗提交事件
   */
  const handleDialogSubmit = async () => {
    dialogVisible.value = false
  }

  // 添加用户组请求接口
  const handleAddGroupDialogSubmit = async (formData: Api.Dto.SysGroupParams) => {
    fetchAddGroup(formData).then(() => {
      // 触发刷新操作
      refreshData()
    })
    dialogAddGroupVisible.value = false
  }

  // 编辑用户组信息接口
  const handleEditGroupDialogSubmit = async (formData: Api.Dto.SysGroupParams) => {
    fetchEditGroup(formData).then(() => {
      dialogAddGroupVisible.value = false
      refreshData()
    })
  }

  // 删除选中的用户组...
  const handleDeleteGroups = () => {
    let deleteGroupDtoList = ref<Api.Dto.DeleteSysGroupParams[]>([])
    if (selectedGroupRows.value.length > 0) {
      for (let i = 0; i < selectedGroupRows.value.length; i++) {
        deleteGroupDtoList.value.push({
          group_name: selectedGroupRows.value[i].group_name,
          gid: selectedGroupRows.value[i].gid
        })
      }

      ElMessageBox.confirm(
        `确定要删除选中的${deleteGroupDtoList.value.length}条数据吗？`,
        '删除用户组',
        {
          confirmButtonText: '确定',
          cancelButtonText: '取消',
          type: 'info'
        }
      ).then(() => {
        fetchDelGroups(deleteGroupDtoList.value).then(() => {
          refreshData()
        })
      })
    }
  }
  const {
    data,
    columns,
    columnChecks,
    loading,
    pagination,
    refreshData,
    handleSizeChange,
    handleCurrentChange
  } = useTable({
    core: {
      apiFn: fetchParesPortList,
      apiParams: {
        current: 1,
        size: 20,
        type: 'port',
        gid: 0,
        order_by: '',
        sort: ''
      },
      columnsFactory: () => [
        {
          type: 'selection'
        },
        {
          prop: 'port',
          label: '端口'
        },
        {
          prop: 'protocol',
          label: '协议'
        },
        {
          prop: 'server_name',
          label: '服务名'
        },
        {
          prop: 'source_ip',
          label: '访问规则'
        },
        {
          prop: 'enable',
          label: '状态',
          formatter: (row: any) => {
            if (row.enable) {
              return h(ElTag, { type: 'success' }, () => '开启')
            } else {
              return h(ElTag, { type: 'danger' }, () => '关闭')
            }
          }
        },
        {
          prop: 'operation',
          label: '操作',
          width: 120,
          fixed: 'right', // 固定列
          formatter: (row) =>
            h('div', [
              h(ArtButtonTable, {
                type: 'edit',
                onClick: () => showGroupDialog('edit', row)
              })
            ])
        }
      ]
    }
  })

  /**
   * 处理表格行选择变化
   */
  const handleSelectionChange = (selection: Api.Sys.SysGroup[]): void => {
    selectedGroupRows.value = selection
  }
</script>

<style lang="scss" scoped>
  .tree-container {
    box-sizing: border-box;
    display: flex;
    gap: 16px;
    height: 100%;

    .left-sidebar {
      flex-shrink: 0;
      width: 230px;
      height: 100%;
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
</style>
