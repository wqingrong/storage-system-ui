<!-- 用户管理 -->
<!-- art-full-height 自动计算出页面剩余高度 -->
<!-- art-table-card 一个符合系统样式的 class，同时自动撑满剩余高度 -->
<!-- 更多 useTable 使用示例请移步至 功能示例 下面的 高级表格示例或者查看官方文档 -->
<!-- useTable 文档：https://www.artd.pro/docs/zh/guide/hooks/use-table.html -->
<template>
  <div class="user-page art-full-height">
    <!-- 搜索栏 -->
    <UserSearch v-model="searchForm" @search="handleSearch" @reset="resetSearchParams"></UserSearch>

    <ElCard class="art-table-card" shadow="never">
      <!-- 表格头部 -->
      <ArtTableHeader v-model:columns="columnChecks" :loading="loading" @refresh="refreshData">
        <template #left>
          <ElSpace wrap>
            <ElButton @click="showDialog('add')" v-ripple>新增用户</ElButton>
            <ElButton @click="deleteUsers" :disabled="selectedRows.length === 0" v-ripple
              >删除用户</ElButton
            >
          </ElSpace>
        </template>
      </ArtTableHeader>

      <!-- 表格 -->
      <ArtTable
        :loading="loading"
        :data="data"
        :columns="columns"
        :pagination="pagination"
        @selection-change="handleSelectionChange"
        @sort-change="handleSortChange"
        @pagination:size-change="handleSizeChange"
        @pagination:current-change="handleCurrentChange"
      >
      </ArtTable>

      <!-- 用户弹窗 -->
      <UserDialog
        v-model:visible="dialogVisible"
        :type="dialogType"
        :user-data="currentUserData"
        @refresh-data="refreshData"
      />
    </ElCard>
  </div>
</template>

<script setup lang="ts">
  import ArtButtonTable from '@/components/core/forms/art-button-table/index.vue'
  import { useTable } from '@/composables/useTable'
  import { fetchDeleteUsers, fetchQueryUserList } from '@/api/system-manage'
  import UserSearch from './modules/user-search.vue'
  import UserDialog from './modules/user-dialog.vue'
  import { ElMessageBox } from 'element-plus'

  defineOptions({ name: 'UsersManager' })

  type UserListItem = Api.Sys.SysUser

  /**
   * 内置管理员：用户名为 sys_admin 且主组为 administrators（后端 entity/enums.go 的
   * BuiltinUserName / BuiltinUserGroup），删除会被后端拒绝，列表里也不允许勾选。
   */
  const isBuiltinUser = (row: UserListItem): boolean =>
    row.user_name === 'sys_admin' && row.master_group?.group_name === 'administrators'

  // 弹窗相关
  const dialogType = ref<Form.DialogType>('add')
  const dialogVisible = ref(false)
  const currentUserData = ref<Partial<UserListItem>>({})

  // 选中行
  const selectedRows = ref<UserListItem[]>([])

  // 搜索表单
  const searchForm = ref<Api.Dto.QueryUserListDto>({
    user_name: '',
    user_alias: '',
    order_by: 'desc',
    sort: 'create_time',
    current: 1,
    size: 50
  })

  const {
    columns,
    columnChecks,
    data,
    loading,
    pagination,
    getData,
    searchParams,
    resetSearchParams,
    handleSizeChange,
    handleCurrentChange,
    refreshData
  } = useTable({
    // 核心配置
    core: {
      apiFn: fetchQueryUserList,
      apiParams: {
        ...searchForm.value
      },
      columnsFactory: () => [
        {
          // 勾选列：内置用户不可选中，全选也会跳过它们
          type: 'selection',
          selectable: (row: UserListItem) => !isBuiltinUser(row)
        },
        { type: 'index', width: 80, label: '序号' }, // 序号
        {
          prop: 'uid',
          label: 'UID',
          sortable: 'custom'
        },
        {
          prop: 'user_name',
          label: '用户名',
          sortable: 'custom',
          formatter: (row: UserListItem) =>
            isBuiltinUser(row)
              ? h('span', { class: 'builtin-user' }, [
                  row.user_name,
                  h('span', { class: 'builtin-user__tag' }, '内置')
                ])
              : row.user_name
        },
        { prop: 'user_alias', label: '用户别名', sortable: 'custom' },
        {
          prop: 'master_group.group_name',
          label: '用户主组',
          sortable: 'custom'
        },
        {
          prop: 'user_desc',
          label: '描述信息',
          sortable: 'custom'
        },
        {
          prop: 'create_time',
          label: '创建日期',
          sortable: 'custom'
        },
        {
          prop: 'operation',
          label: '操作',
          width: 120,
          fixed: 'right', // 固定列
          formatter: (row) =>
            h('div', [
              //   调用显示弹窗,对用户信息进行编辑操作
              h(ArtButtonTable, {
                type: 'edit',
                onClick: () => showDialog('edit', row)
              })
            ])
        }
      ]
    }
  })

  /**
   * 搜索处理
   * @param params 参数
   */
  const handleSearch = (params: Record<string, any>) => {
    // 只同步搜索字段，避免覆盖表头排序维护的 sort / order_by
    searchParams.user_name = params.user_name || ''
    searchParams.user_alias = params.user_alias || ''
    getData()
  }

  /**
   * 表头排序（服务端排序，字段需与后端白名单一致）
   */
  const handleSortChange = ({
    prop,
    order
  }: {
    prop: string
    order: 'ascending' | 'descending' | null
  }) => {
    if (order === 'ascending' || order === 'descending') {
      // 「用户主组」列在前端按 master_group.group_name 展示，后端排序字段为 group_name
      searchParams.sort = prop === 'master_group.group_name' ? 'group_name' : prop
      searchParams.order_by = order === 'ascending' ? 'asc' : 'desc'
    } else {
      searchParams.sort = 'create_time'
      searchParams.order_by = 'desc'
    }
    getData()
  }

  /**
   * 显示用户弹窗
   */
  const showDialog = (type: Form.DialogType, row?: UserListItem): void => {
    dialogType.value = type
    currentUserData.value = row || {}
    nextTick(() => {
      dialogVisible.value = true
    })
  }

  /**
   * 删除用户
   */
  const deleteUsers = (): void => {
    // 双保险：内置用户即便被外部逻辑塞进选中集也不提交，后端会整批拒绝
    const deleteUserDto = ref<Api.Dto.DeleteUserDto[]>([])
    for (const row of selectedRows.value) {
      if (isBuiltinUser(row)) continue
      deleteUserDto.value.push({
        uid: row.uid,
        user_name: row.user_name
      })
    }
    if (deleteUserDto.value.length === 0) return
    ElMessageBox.confirm(`确定要删除选中的${deleteUserDto.value.length}条数据吗？`, '删除用户', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'info'
    }).then(() => {
      fetchDeleteUsers(deleteUserDto.value).then(() => {
        refreshData()
      })
    })
  }

  /**
   * 处理表格行选择变化
   */
  const handleSelectionChange = (selection: UserListItem[]): void => {
    selectedRows.value = selection
  }
</script>

<style lang="scss" scoped>
  .user-page {
    // 内置用户标记：vnode 由 formatter 生成、拿不到 scoped 属性，必须靠 :deep 命中
    // 注意 :deep(...) 不能作父选择器拼 &__tag（sass 报 "can't have a suffix"），拆成两条同级写
    :deep(.builtin-user) {
      display: inline-flex;
      gap: 6px;
      align-items: center;
    }

    :deep(.builtin-user__tag) {
      padding: 1px 6px;
      font-size: 11px;
      line-height: 16px;
      color: var(--art-gray-600);
      background-color: var(--art-gray-200);
      border-radius: 4px;
    }

    :deep(.user) {
      .avatar {
        width: 40px;
        height: 40px;
        margin-left: 0;
        border-radius: 6px;
      }

      > div {
        margin-left: 10px;

        .user-name {
          font-weight: 500;
          color: var(--art-text-gray-800);
        }
      }
    }
  }
</style>
