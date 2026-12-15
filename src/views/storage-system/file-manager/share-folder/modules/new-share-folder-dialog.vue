<template>
  <ElDialog
    v-model="dialogVisible"
    :title="dialogType === 'add' ? '新建共享目录' : '编辑共享目录'"
    width="30%"
    align-center
    class="dialog"
  >
    <ElForm ref="formRef" :model="sysShareFolderFormDto" :rules="rules" label-width="80px">
      <div v-if="currentStep == 0">
        <ElFormItem label="存储空间" prop="storage_space">
          <el-select
            v-model="sysShareFolderFormDto.mount_path"
            :disabled="props.type === 'edit' || sysShareFolderFormDto.folder_path.length > 0"
            placeholder="其选择存储空间"
          >
            <el-option
              v-for="item in storage_space_list.records"
              :key="item.mount_status"
              :label="item.space_name"
              :value="item.mount_path"
            />
          </el-select>
        </ElFormItem>
        <!--存储空间的显示基本信息-->
        <ElFormItem v-if="getStorageSpaceItem(sysShareFolderFormDto.mount_path)">
          <div>可用空间:</div>
          <div>{{ getStorageSpaceItem(sysShareFolderFormDto.mount_path)?.free_size }}</div>
          <el-divider style="margin: 10px 0" />
          <div>文件系统:</div>
          <div>{{ getStorageSpaceItem(sysShareFolderFormDto.mount_path)?.file_system }}</div>
          <el-divider style="margin: 10px 0" />
        </ElFormItem>
        <ElFormItem label="文件夹" prop="folder_name">
          <ElInput
            v-model="sysShareFolderFormDto.folder_name"
            :disabled="props.type === 'edit' || sysShareFolderFormDto.folder_path.length > 0"
            placeholder="请输入文件夹名"
          />
        </ElFormItem>
      </div>

      <!--      各个协议的共享设置-->
      <div v-if="currentStep == 1" style="height: 400px">
        <span style="font-size: 15px">协议设置</span>
        <!--     给一个多选框自己选择需要共享出来的协议-->
        <div style="margin-top: 10px; padding-left: 20px">
          <el-tabs v-model="activeName" class="demo-tabs">
            <el-tab-pane label="Samba" name="Samba">
              <div>
                <div>
                  <el-checkbox
                    v-model="samba_share_folder_config.recycle.recycle_path"
                    true-value="#recycle"
                    false-value=""
                  >
                    <div class="checkbox-title">开启回收站</div>
                  </el-checkbox>
                  <div style="margin-left: 25px"
                    >删除的文件会存放在自动生成一个#recycle的文件夹下，会占用额外存储空间</div
                  >
                </div>
                <!--                <div>-->
                <!--                  <el-checkbox v-model="defaultSambaShareConfigDto.auditLog">-->
                <!--                    <div class="checkbox-title">审计日志</div>-->
                <!--                  </el-checkbox>-->
                <!--                  <div style="margin-left: 25px">记录该共享目录下的文件操作</div>-->
                <!--                </div>-->
              </div>
            </el-tab-pane>
            <el-tab-pane label="Webdav" name="Webdav">WebDav</el-tab-pane>
            <el-tab-pane label="Rsync" name="Rsync">RSYNC</el-tab-pane>
            <el-tab-pane label="NFS" name="NFS">
              <div>
                <!-- 编辑/取消编辑按钮：仅当已有NFS配置时显示 -->
                <div style="margin-bottom: 10px; text-align: right">
                  <el-button v-if="!nfsEditing" type="primary" size="small" @click="startNfsEdit">
                    编辑
                  </el-button>
                  <el-button
                    v-if="!nfsEditing && hasExistingNfsConfig"
                    type="danger"
                    za
                    size="small"
                    @click="clearNfsConfig"
                  >
                    清空配置
                  </el-button>
                  <el-button
                    v-if="nfsEditing && hasExistingNfsConfig"
                    size="small"
                    @click="cancelNfsEdit"
                  >
                    取消编辑
                  </el-button>
                </div>
                <ElFormItem label="服务器IP">
                  <ElInput
                    v-model="nfs_share_folder_config.client_address"
                    :disabled="!nfsEditing"
                    placeholder="请输入服务器IP地址"
                  />
                </ElFormItem>
                <ElFormItem label="权限">
                  <el-select
                    v-model="nfs_share_folder_config.perm"
                    :disabled="!nfsEditing"
                    placeholder="请选择权限"
                  >
                    <el-option label="只读" value="ro" />
                    <el-option label="可读写" value="rw" />
                  </el-select>
                </ElFormItem>
                <ElFormItem label="Squash">
                  <el-select
                    v-model="nfs_share_folder_config.squash"
                    :disabled="!nfsEditing"
                    placeholder="请选择Squash模式"
                  >
                    <el-option label="no_root_squash" value="no_root_squash" />
                    <el-option label="root_squash" value="root_squash" />
                    <el-option label="all_squash" value="all_squash" />
                  </el-select>
                </ElFormItem>
                <ElFormItem
                  v-if="
                    nfs_share_folder_config.squash === 'root_squash' ||
                    nfs_share_folder_config.squash === 'all_squash'
                  "
                  label="指定用户"
                >
                  <el-select
                    v-model="selectedNfsSquashUser"
                    :disabled="!nfsEditing"
                    placeholder="请选择用户"
                    value-key="uid"
                    filterable
                    @change="handleNfsSquashUserChange"
                  >
                    <el-option
                      v-for="user in nfsUserList"
                      :key="user.uid"
                      :label="user.user_alias"
                      :value="user"
                    />
                  </el-select>
                </ElFormItem>
                <ElFormItem label="启动异步">
                  <el-checkbox
                    v-model="nfs_share_folder_config.sync_mode"
                    :disabled="!nfsEditing"
                    true-value="async"
                    false-value="sync"
                  >
                  </el-checkbox>
                </ElFormItem>
              </div>
            </el-tab-pane>
            <el-tab-pane label="FTP" name="FTP">FTP</el-tab-pane>
          </el-tabs>
        </div>
      </div>

      <!--  选中用户组-->
      <div v-if="currentStep == 2">
        <span style="font-size: 15px; margin-bottom: 10px">权限设置</span>
        <div
          style="
            margin-top: 10px;
            margin-bottom: 10px;
            display: flex;
            justify-content: space-between;
          "
        >
          <el-select v-model="tableType" style="width: 150px">
            <el-option label="用户列表" value="localUser" />
            <el-option label="用户组列表" value="localGroup" />
          </el-select>
          <el-input
            style="width: 200px"
            class="responsive-input"
            placeholder="Type something"
            :prefix-icon="Search"
          />
        </div>
        <div>
          <el-table
            v-if="tableType === 'localUser'"
            ref="selectGroupTableRef"
            :data="userDataList.records"
            row-key="uid"
            style="width: 100%"
            height="350"
            :reserve-selection="true"
            @sort-change="handleUserSortChange"
          >
            <el-table-column
              type="index"
              label="序号"
              width="60"
              align="center"
              :index="(index) => (loadUserListParams.current - 1) * loadUserListParams.size + index + 1"
            />
            <el-table-column
              property="user_name"
              label="用户名"
              align="center"
              sortable="custom"
            ></el-table-column>
            <el-table-column property="user_alias" label="别名" align="center" sortable="custom" />
            <el-table-column property="write" label="禁止访问" align="center">
              <template #default="scope">
                <el-checkbox
                  v-model="scope.row.basic_permission.fb"
                  true-value="fb"
                  false-label=""
                  @change="handleUserCheckboxChange(scope.row, 'fb')"
                />
              </template>
            </el-table-column>
            <el-table-column property="write" label="可读写" align="center">
              <template #default="scope">
                <el-checkbox
                  v-model="scope.row.basic_permission.rw"
                  true-value="rw"
                  false-label=""
                  @change="handleUserCheckboxChange(scope.row, 'rw')"
                />
              </template>
            </el-table-column>
            <el-table-column property="readOnly" label="只读" align="center">
              <template #default="scope">
                <el-checkbox
                  v-model="scope.row.basic_permission.ro"
                  true-value="ro"
                  false-label=""
                  @change="handleUserCheckboxChange(scope.row, 'ro')"
                />
              </template>
            </el-table-column>
            <el-table-column property="custom" label="自定义" align="center">
              <template #default="scope">
                <el-checkbox
                  :disabled="true"
                  @change="handleUserCheckboxChange(scope.row, 'custom')"
                />
              </template>
            </el-table-column>
          </el-table>

          <el-table
            v-if="tableType === 'localGroup'"
            ref="selectGroupTableRef"
            :data="groupDataList.records"
            row-key="gid"
            style="width: 100%"
            height="350"
            :reserve-selection="true"
            @sort-change="handleGroupSortChange"
          >
            <el-table-column
              type="index"
              label="序号"
              width="60"
              align="center"
              :index="(index) => (loadGroupListParams.current - 1) * loadGroupListParams.size + index + 1"
            />
            <el-table-column
              property="group_name"
              label="用户组"
              align="center"
              sortable="custom"
            ></el-table-column>
            <el-table-column property="group_alias" label="别名" align="center" sortable="custom" />
            <el-table-column property="write" label="禁止访问" align="center">
              <template #default="scope">
                <el-checkbox
                  v-model="scope.row.basic_permission.fb"
                  true-value="fb"
                  false-label=""
                  @change="handleGroupCheckboxChange(scope.row, 'fb')"
                />
              </template>
            </el-table-column>
            <el-table-column property="write" label="可读写" align="center">
              <template #default="scope">
                <el-checkbox
                  v-model="scope.row.basic_permission.rw"
                  true-value="rw"
                  false-label=""
                  @change="handleGroupCheckboxChange(scope.row, 'rw')"
                />
              </template>
            </el-table-column>
            <el-table-column property="readOnly" label="只读" align="center">
              <template #default="scope">
                <el-checkbox
                  v-model="scope.row.basic_permission.ro"
                  true-value="ro"
                  false-label=""
                  @change="handleGroupCheckboxChange(scope.row, 'ro')"
                />
              </template>
            </el-table-column>
            <el-table-column property="custom" label="自定义" align="center">
              <template #default="scope">
                <el-checkbox
                  :disabled="true"
                  @change="handleGroupCheckboxChange(scope.row, 'custom')"
                />
              </template>
            </el-table-column>
          </el-table>
        </div>
        <el-pagination
          v-if="userDataList.total > 0 && tableType === 'localUser'"
          background
          :page-sizes="[10, 20, 40, 60]"
          layout="sizes, prev, pager, next"
          :total="userDataList.total"
          :current-page="userDataList.current"
          :page-size="userDataList.size"
          @current-change="handleUserPageChange"
          @size-change="handleUserSizeChange"
          style="display: flex !important; justify-content: center !important; margin-top: 10px"
        />
        <el-pagination
          v-if="groupDataList.total > 0 && tableType === 'localGroup'"
          background
          :page-sizes="[10, 20, 40, 60]"
          layout="sizes, prev, pager, next"
          :total="groupDataList.total"
          :current-page="groupDataList.current"
          :page-size="groupDataList.size"
          @current-change="handleGroupPageChange"
          @size-change="handleGroupSizeChange"
          style="display: flex !important; justify-content: center !important; margin-top: 10px"
        />
      </div>
    </ElForm>
    <template #footer>
      <el-button v-if="currentStep == 1" style="float: left" @click="addSysGroup"
        >高级设置</el-button
      >
      <el-button
        v-if="currentStep <= 3 && currentStep != 0 && !(props.type === 'edit' && currentStep === 1)"
        @click="prevStep"
        >上一步
      </el-button>
      <el-button type="primary" @click="nextStep"> {{ getButtonTxt() }} </el-button>
    </template>
  </ElDialog>
</template>

<script setup lang="ts">
  import { ElMessageBox, ElTable, FormInstance, FormRules } from 'element-plus'
  import {
    fetchGetGroupList,
    fetchGetStorageSpaceList,
    fetchQueryUserList
  } from '@/api/system-manage'
  import {
    fetchDeleteNfsShareConfigs,
    fetchEditSambaShare,
    fetchGetSambaShareConfig,
    fetchNewShareFolder,
    fetchSetNfsShareConfig
  } from '@/api/share-folder'
  import { Search } from '@element-plus/icons-vue'
  import { Disk } from '@/typings/disk'
  import { REGULAR } from '@/enums/formEnum'
  import { ref } from 'vue'
  import { deepEqual } from '@/utils/tools'
  import { NFSShareFolderConfig } from '@/entity/share-folder'

  interface Props {
    visible: boolean
    type: string
    shareFolder?: Partial<Api.Sys.ShareFolder>
  }

  interface Emits {
    (e: 'update:visible', value: boolean): void
    (e: 'refreshData'): void
  }

  const selectGroupTableRef = ref(ElTable)
  const groupDialogVisible = ref(false)
  const tableType = ref('localUser')

  // 作为表单参数的变量用，可以修改的
  const samba_share_folder_config = ref<Api.Sys.SambaShareFolderConfig>({
    folder_path: '',
    share_name: '',
    recycle: { recycle_path: '' },
    permission: { write_group_list: [], write_user_list: [], read_group_list: [], read_user_list: [] }
  })

  // 这个是只读的配置信息，用来判断两个变量直接是否发生了变化
  const roSambaShareFolderConfig = ref<Api.Sys.SambaShareFolderConfig>({
    folder_path: '',
    share_name: '',
    recycle: { recycle_path: '' },
    permission: { write_group_list: [], write_user_list: [], read_group_list: [], read_user_list: [] }
  })

  const nfs_share_folder_config = ref(new NFSShareFolderConfig())
  const roNfsShareFolderConfig = ref(new NFSShareFolderConfig())
  const nfsEditing = ref(true)
  // 是否已有已存在的NFS配置（非新增）
  const hasExistingNfsConfig = ref(false)
  const nfsUserList = ref<Api.Sys.SysUser[]>([])
  const selectedNfsSquashUser = ref<Api.Sys.SysUser | null>(null)

  // 监听Squash模式变化，加载用户列表
  watch(
    () => nfs_share_folder_config.value.squash,
    (newVal) => {
      if (newVal === 'root_squash' || newVal === 'all_squash') {
        fetchQueryUserList({
          user_name: '',
          user_alias: '',
          order_by: 'desc',
          sort: 'create_time',
          current: 1,
          size: 999
        }).then((res) => {
          nfsUserList.value = res.records
        })
      } else {
        nfsUserList.value = []
        selectedNfsSquashUser.value = null
        nfs_share_folder_config.value.squash_user = new NFSShareFolderConfig().squash_user
      }
    }
  )

  // 选中squash用户时更新配置
  const handleNfsSquashUserChange = (user: Api.Sys.SysUser | null) => {
    if (user) {
      nfs_share_folder_config.value.squash_user = {
        user_name: user.user_name,
        user_alias: user.user_alias,
        group_name: user.master_group?.group_name || '',
        group_alias: user.master_group?.group_alias || '',
        uid: user.uid,
        gid: user.master_group?.gid || 0
      }
    }
  }

  // 开始编辑NFS配置
  const startNfsEdit = () => {
    nfsEditing.value = true
  }

  // 取消编辑NFS配置，恢复到原始值
  const cancelNfsEdit = () => {
    nfs_share_folder_config.value = JSON.parse(JSON.stringify(roNfsShareFolderConfig.value))
    // 恢复squash用户选中状态
    if (
      nfs_share_folder_config.value.squash === 'root_squash' ||
      nfs_share_folder_config.value.squash === 'all_squash'
    ) {
      const uid = nfs_share_folder_config.value.squash_user?.uid
      if (uid && nfsUserList.value.length > 0) {
        selectedNfsSquashUser.value = nfsUserList.value.find((u) => u.uid === uid) || null
      }
    }
    nfsEditing.value = false
  }

  // 清空NFS配置
  const clearNfsConfig = () => {
    ElMessageBox.confirm('确定要清空当前NFS共享配置吗？清空后该配置将无法恢复。', '清空NFS配置', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
      .then(() => {
        fetchDeleteNfsShareConfigs([nfs_share_folder_config.value]).then(() => {
          // 重置为默认值
          nfs_share_folder_config.value = new NFSShareFolderConfig()
          nfs_share_folder_config.value.folder_path = sysShareFolderFormDto.value.folder_path
          roNfsShareFolderConfig.value = new NFSShareFolderConfig()
          roNfsShareFolderConfig.value.folder_path = sysShareFolderFormDto.value.folder_path
          hasExistingNfsConfig.value = false
          nfsEditing.value = true
          selectedNfsSquashUser.value = null
        })
      })
      .catch(() => {})
  }

  const activeName = ref('Samba')

  // 获取当前按钮显示的文字
  const getButtonTxt = () => {
    switch (currentStep.value) {
      case 0:
        if (sysShareFolderFormDto.value.folder_path) {
          return '下一步'
        } else {
          return '创建'
        }
      case 1:
        if (activeName.value === 'NFS') {
          return '保存'
        }
        return '下一步'
      case 2:
        if (activeName.value === 'Samba') {
          if (deepEqual(samba_share_folder_config.value, roSambaShareFolderConfig.value)) {
            return '完成'
          } else {
            return '保存'
          }
        } else {
          return '完成'
        }
      case 3:
        return '完成'
      default:
        return '' // 或者返回一个默认值
    }
  }

  const handleUserCheckboxChange = (item: Api.Sys.SysUser, type: string) => {
    if (type === 'fb') {
      item.basic_permission.fb = 'fb'
      item.basic_permission.rw = ''
      item.basic_permission.ro = ''
      samba_share_folder_config.value.permission.read_user_list =
        samba_share_folder_config.value.permission.read_user_list.filter(
          (user_name) => user_name !== item.user_name
        )
      samba_share_folder_config.value.permission.write_user_list =
        samba_share_folder_config.value.permission.write_user_list.filter(
          (user_name) => user_name !== item.user_name
        )
    }
    if (type === 'rw') {
      item.basic_permission.fb = ''
      item.basic_permission.ro = ''
      if (item.basic_permission.rw) {
        samba_share_folder_config.value.permission.read_user_list =
          samba_share_folder_config.value.permission.read_user_list.filter(
            (user_name) => user_name !== item.user_name
          )
        if (!samba_share_folder_config.value.permission.write_user_list.includes(item.user_name)) {
          samba_share_folder_config.value.permission.write_user_list.push(item.user_name)
        }
      } else {
        item.basic_permission.fb = 'fb'
        samba_share_folder_config.value.permission.read_user_list =
          samba_share_folder_config.value.permission.read_user_list.filter(
            (user_name) => user_name !== item.user_name
          )
        samba_share_folder_config.value.permission.write_user_list =
          samba_share_folder_config.value.permission.write_user_list.filter(
            (user_name) => user_name !== item.user_name
          )
      }
    }
    if (type === 'ro') {
      item.basic_permission.rw = ''
      item.basic_permission.fb = ''
      if (item.basic_permission.ro) {
        samba_share_folder_config.value.permission.write_user_list =
          samba_share_folder_config.value.permission.write_user_list.filter(
            (user_name) => user_name !== item.user_name
          )
        if (!samba_share_folder_config.value.permission.read_user_list.includes(item.user_name)) {
          samba_share_folder_config.value.permission.read_user_list.push(item.user_name)
        }
      } else {
        item.basic_permission.fb = 'fb'
        samba_share_folder_config.value.permission.read_user_list =
          samba_share_folder_config.value.permission.read_user_list.filter(
            (user_name) => user_name !== item.user_name
          )
        samba_share_folder_config.value.permission.write_user_list =
          samba_share_folder_config.value.permission.write_user_list.filter(
            (user_name) => user_name !== item.user_name
          )
      }
    }
  }

  // 用户组信息权限的变化
  const handleGroupCheckboxChange = (item: Api.Sys.SysGroup, type: string) => {
    if (type === 'fb') {
      item.basic_permission.fb = 'fb'
      item.basic_permission.rw = ''
      item.basic_permission.ro = ''
      samba_share_folder_config.value.permission.read_group_list =
        samba_share_folder_config.value.permission.read_group_list.filter(
          (group_name) => group_name !== item.group_name
        )
      samba_share_folder_config.value.permission.write_group_list =
        samba_share_folder_config.value.permission.write_group_list.filter(
          (group_name) => group_name !== item.group_name
        )
    }
    if (type === 'rw') {
      item.basic_permission.fb = ''
      item.basic_permission.ro = ''
      if (item.basic_permission.rw) {
        samba_share_folder_config.value.permission.read_group_list =
          samba_share_folder_config.value.permission.read_group_list.filter(
            (group_name) => group_name !== item.group_name
          )
        if (!samba_share_folder_config.value.permission.write_group_list.includes(item.group_name)) {
          samba_share_folder_config.value.permission.write_group_list.push(item.group_name)
        }
      } else {
        item.basic_permission.fb = 'fb'
        samba_share_folder_config.value.permission.read_group_list =
          samba_share_folder_config.value.permission.read_group_list.filter(
            (group_name) => group_name !== item.group_name
          )
        samba_share_folder_config.value.permission.write_group_list =
          samba_share_folder_config.value.permission.write_group_list.filter(
            (group_name) => group_name !== item.group_name
          )
      }
    }
    if (type === 'ro') {
      item.basic_permission.rw = ''
      item.basic_permission.fb = ''
      if (item.basic_permission.ro) {
        samba_share_folder_config.value.permission.write_group_list =
          samba_share_folder_config.value.permission.write_group_list.filter(
            (group_name) => group_name !== item.group_name
          )
        if (!samba_share_folder_config.value.permission.read_group_list.includes(item.group_name)) {
          samba_share_folder_config.value.permission.read_group_list.push(item.group_name)
        }
      } else {
        item.basic_permission.fb = 'fb'
        samba_share_folder_config.value.permission.read_group_list =
          samba_share_folder_config.value.permission.read_group_list.filter(
            (group_name) => group_name !== item.group_name
          )
        samba_share_folder_config.value.permission.write_group_list =
          samba_share_folder_config.value.permission.write_group_list.filter(
            (group_name) => group_name !== item.group_name
          )
      }
    }
  }

  // 打开添加用户组弹窗..
  const addSysGroup = () => {
    groupDialogVisible.value = true
  }
  //  创建文件夹表单信息
  const sysShareFolderFormDto = ref<Api.Dto.NewShareFolderParams>({
    folder_name: '',
    mount_path: '',
    folder_path: ''
  })

  const props = defineProps<Props>()
  const emit = defineEmits<Emits>()
  const currentStep = ref(0)

  // 对话框显示控制
  const dialogVisible = computed({
    get: () => props.visible,
    set: (value) => emit('update:visible', value)
  })

  const dialogType = computed(() => props.type)

  // 表单实例
  const formRef = ref<FormInstance>()

  // 表单验证规则
  const rules: FormRules = {
    mount_path: [{ required: true, message: '请选择存储空间', trigger: 'blur' }],
    folder_name: [
      { required: true, max: 50, min: 1, message: '文件夹长度为1~50个字符', trigger: 'blur' },
      {
        pattern: REGULAR.CREATE_DIR,
        message: '文件夹名称仅允许中文、英文、数字、下划线、短横线、点和空格',
        trigger: 'blur'
      }
    ]
  }

  // 返回的表单信息
  const groupDataList = ref<Api.result.GroupList>({
    current: 0,
    size: 0,
    total: 0,
    records: []
  })

  //  返回的用户列表
  const userDataList = ref<Api.result.UserList>({
    current: 0,
    size: 0,
    total: 0,
    records: []
  })

  const handleGroupPageChange = (page: number) => {
    loadGroupListParams.value.current = page
    loadGroupDataList()
  }

  const handleGroupSizeChange = (size: number) => {
    loadGroupListParams.value.size = size
    loadGroupListParams.value.current = 1
    loadGroupDataList()
  }

  // 用户组 / 别名列排序：走服务端排序，重新请求当前页数据
  const handleGroupSortChange = ({
    prop,
    order
  }: {
    prop: string
    order: 'ascending' | 'descending' | null
  }) => {
    if (order === 'ascending') {
      loadGroupListParams.value.sort = prop
      loadGroupListParams.value.order_by = 'asc'
    } else if (order === 'descending') {
      loadGroupListParams.value.sort = prop
      loadGroupListParams.value.order_by = 'desc'
    } else {
      // 取消排序时恢复默认的创建时间倒序
      loadGroupListParams.value.sort = 'create_time'
      loadGroupListParams.value.order_by = 'desc'
    }
    loadGroupListParams.value.current = 1
    loadGroupDataList()
  }

  const handleUserPageChange = (page: number) => {
    loadUserListParams.value.current = page
    loadLocalUserList()
  }

  const handleUserSizeChange = (size: number) => {
    loadUserListParams.value.size = size
    loadUserListParams.value.current = 1
    loadLocalUserList()
  }

  // 用户名 / 别名列排序：走服务端排序，重新请求当前页数据
  const handleUserSortChange = ({
    prop,
    order
  }: {
    prop: string
    order: 'ascending' | 'descending' | null
  }) => {
    if (order === 'ascending') {
      loadUserListParams.value.sort = prop
      loadUserListParams.value.order_by = 'asc'
    } else if (order === 'descending') {
      loadUserListParams.value.sort = prop
      loadUserListParams.value.order_by = 'desc'
    } else {
      // 取消排序时恢复默认的创建时间倒序
      loadUserListParams.value.sort = 'create_time'
      loadUserListParams.value.order_by = 'desc'
    }
    loadUserListParams.value.current = 1
    loadLocalUserList()
  }

  // 当前选中的用户组选项

  const storage_space_list = ref<Disk.Device.StorageSpaceList>({
    records: [],
    total: 0,
    size: 0,
    current: 1
  })

  //  获取当前选中存储空间值的值
  const getStorageSpaceItem = (mount_path: string) => {
    let item = storage_space_list.value.records.filter((item) => item.mount_path === mount_path)
    if (item.length > 0) {
      return item[0]
    }
    return null
  }

  // 加载存储空间信息
  const loadStorageSpaceList = () => {
    fetchGetStorageSpaceList().then((res) => {
      storage_space_list.value = res
      // 新建共享目录时默认选中第一个存储空间
      if (
        props.type === 'add' &&
        !sysShareFolderFormDto.value.mount_path &&
        res.records.length > 0
      ) {
        sysShareFolderFormDto.value.mount_path = res.records[0].mount_path
      }
    })
  }

  const loadGroupListParams = ref<Api.Dto.GetGroupListDto>({
    current: 1,
    size: 10,
    gid: 0,
    group_name: '',
    sort: 'create_time', // 排序的字段
    order_by: 'desc' // 升序asc 还是降序 desc
  })

  const loadUserListParams = ref<Api.Dto.QueryUserListDto>({
    user_name: '',
    user_alias: '',
    order_by: 'desc',
    sort: 'create_time',
    current: 1,
    size: 20
  })

  // 加载用户组列表
  const loadGroupDataList = async () => {
    fetchGetGroupList(loadGroupListParams.value).then((res) => {
      groupDataList.value = res
      if (activeName.value === 'Samba') {
        groupDataList.value.records.forEach((item) => {
          // 默认全部都是禁止运行的
          item.basic_permission.fb = 'fb'
          if (samba_share_folder_config.value.permission.write_group_list.includes(item.group_name)) {
            item.basic_permission.rw = 'rw'
            item.basic_permission.fb = ''
            item.basic_permission.ro = ''
          }
          if (samba_share_folder_config.value.permission.read_group_list.includes(item.group_name)) {
            item.basic_permission.ro = 'ro'
            item.basic_permission.fb = ''
            item.basic_permission.rw = ''
          }
        })
      }
    })
  }

  // 加载用户列表
  const loadLocalUserList = () => {
    fetchQueryUserList(loadUserListParams.value).then((res) => {
      userDataList.value = res
      // 加载samba配置的权限信息
      if (activeName.value === 'Samba') {
        userDataList.value.records.forEach((item) => {
          // 默认全部都是禁止运行的
          item.basic_permission.fb = 'fb'
          if (samba_share_folder_config.value.permission.write_user_list.includes(item.user_name)) {
            item.basic_permission.rw = 'rw'
            item.basic_permission.fb = ''
            item.basic_permission.ro = ''
          }
          if (samba_share_folder_config.value.permission.read_user_list.includes(item.user_name)) {
            item.basic_permission.ro = 'ro'
            item.basic_permission.fb = ''
            item.basic_permission.rw = ''
          }
        })
      }
    })
  }

  const loadProtocolConfig = (protocol: string) => {
    switch (protocol) {
      case 'Samba':
        fetchGetSambaShareConfig({ path: sysShareFolderFormDto.value.folder_path }).then((res) => {
          // 新建的共享目录还没有 samba 配置，接口返回空配置，需要用当前表单的路径/目录名补齐
          res.folder_path = res.folder_path || sysShareFolderFormDto.value.folder_path
          res.share_name = res.share_name || sysShareFolderFormDto.value.folder_name
          res.recycle = res.recycle || { recycle_path: '' }
          res.permission = res.permission || {
            write_group_list: [],
            write_user_list: [],
            read_group_list: [],
            read_user_list: []
          }
          samba_share_folder_config.value = JSON.parse(JSON.stringify(res))
          roSambaShareFolderConfig.value = JSON.parse(JSON.stringify(res))
        })
        return
      case 'Webdav':
        ElMessage.error('Webdav 未对接')
        return
      case 'Rsync':
        console.log('Rsync')
        ElMessage.error('Rsync 未对接')
        return
      case 'NFS':
        // 加载nfs配置文件信息....
        nfs_share_folder_config.value.folder_path = sysShareFolderFormDto.value.folder_path
        // 编辑模式下，若已有NFS配置则加载并设为只读；否则可直接编辑
        if (props.type === 'edit' && props.shareFolder?.nfs_share_folder_config) {
          const existing = JSON.parse(JSON.stringify(props.shareFolder.nfs_share_folder_config))
          nfs_share_folder_config.value = existing
          roNfsShareFolderConfig.value = JSON.parse(JSON.stringify(existing))
          hasExistingNfsConfig.value = true
          nfsEditing.value = false
          // 恢复squash用户选中状态
          if (existing.squash === 'root_squash' || existing.squash === 'all_squash') {
            if (existing.squash_user?.uid && nfsUserList.value.length > 0) {
              selectedNfsSquashUser.value =
                nfsUserList.value.find((u) => u.uid === existing.squash_user.uid) || null
            }
          }
        } else {
          hasExistingNfsConfig.value = false
          nfsEditing.value = true
        }
        break
      case 'FTP':
        ElMessage.error('FTP 未对接')
        break
      default:
        console.log('default')
    }
  }

  /**
   * 初始化表单数据
   * 根据对话框类型（新增/编辑）填充表单
   */
  const initFormData = () => {
    const isEdit = props.type === 'edit' && props.shareFolder
    // 编辑模式下跳过第一步（存储空间/文件夹名），直接进入协议配置
    currentStep.value = isEdit ? 1 : 0
    if (isEdit) {
      sysShareFolderFormDto.value.folder_path = props.shareFolder.folder?.folder_path
        ? props.shareFolder.folder?.folder_path
        : ''
      sysShareFolderFormDto.value.mount_path = props.shareFolder.storage_space?.mount_path
        ? props.shareFolder.storage_space?.mount_path
        : ''
      sysShareFolderFormDto.value.folder_name = props.shareFolder.folder?.folder_name
        ? props.shareFolder.folder?.folder_name
        : ''
      loadProtocolConfig(activeName.value)
    } else {
      sysShareFolderFormDto.value.folder_path = ''
      sysShareFolderFormDto.value.mount_path = ''
      sysShareFolderFormDto.value.folder_name = ''
      // 新建模式下重置 samba 配置，避免残留上一次弹窗的数据
      const emptySambaConfig = {
        folder_path: '',
        share_name: '',
        recycle: { recycle_path: '' },
        permission: {
          write_group_list: [],
          write_user_list: [],
          read_group_list: [],
          read_user_list: []
        }
      }
      samba_share_folder_config.value = JSON.parse(JSON.stringify(emptySambaConfig))
      roSambaShareFolderConfig.value = JSON.parse(JSON.stringify(emptySambaConfig))
    }
    loadStorageSpaceList()
    // 每次打开弹窗重置分页到第一页与默认排序
    loadUserListParams.value.current = 1
    loadGroupListParams.value.current = 1
    loadUserListParams.value.sort = 'create_time'
    loadUserListParams.value.order_by = 'desc'
    loadGroupListParams.value.sort = 'create_time'
    loadGroupListParams.value.order_by = 'desc'
  }

  /**
   * 监听对话框状态变化
   * 当对话框打开时初始化表单数据并清除验证状态
   */
  watch(
    () => [props.visible, props.type, props.shareFolder],
    ([visible]) => {
      if (visible) {
        initFormData()
        nextTick(() => {
          formRef.value?.clearValidate()
        })
      }
    },
    { immediate: true }
  )

  // 监听表格类型的变化,渲染对应的表格
  watch(tableType, () => {
    if (tableType.value === 'localUser') {
      loadLocalUserList()
    }
    if (tableType.value === 'localGroup') {
      loadGroupDataList()
    }
  })

  watch(
    () => activeName.value,
    () => {
      loadProtocolConfig(activeName.value)
    }
  )

  watch(
    () => currentStep.value,
    (newValue) => {
      if (newValue == 2) {
        nextTick(() => {
          if (activeName.value === 'Samba') {
            if (tableType.value === 'localUser') {
              loadLocalUserList()
            }
            if (tableType.value === 'localGroup') {
              loadGroupDataList()
            }
          }
        })
      }
    }
  )

  // 保存samba的配置
  const saveSambaShareConfig = () => {
    if (
      !samba_share_folder_config.value.folder_path ||
      !samba_share_folder_config.value.share_name
    ) {
      ElMessage.error('共享目录路径或名称缺失，请返回上一步重新选择')
      return
    }
    fetchEditSambaShare(samba_share_folder_config.value).then((res) => {
      samba_share_folder_config.value = JSON.parse(JSON.stringify(res))
      roSambaShareFolderConfig.value = JSON.parse(JSON.stringify(res))
      emit('refreshData')
      dialogVisible.value = false
    })
  }

  // 保存NFS的配置
  const saveNFSShareConfig = () => {
    // 校验ClientAddress格式：IP地址，可选带/掩码（0-32）
    const client_address = nfs_share_folder_config.value.client_address.trim()
    if (!client_address) {
      ElMessage.error('请输入服务器IP地址')
      return
    }
    const ipWithMaskRegex = /^(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})(\/(\d{1,2}))?$/
    const match = client_address.match(ipWithMaskRegex)
    if (!match) {
      ElMessage.error(
        '服务器IP地址格式不正确，请输入有效的IP地址（如 192.168.1.1 或 192.168.1.0/24）'
      )
      return
    }
    // 校验IP每个段是否在0-255范围内
    const ipParts = match[1].split('.')
    const isValidIp = ipParts.every((part) => {
      const num = parseInt(part, 10)
      return num >= 0 && num <= 255
    })
    if (!isValidIp) {
      ElMessage.error('IP地址不合法，每个段取值范围为 0~255')
      return
    }
    // 如果存在掩码，校验掩码范围 0-32
    if (match[3] !== undefined) {
      const mask = parseInt(match[3], 10)
      if (mask < 0 || mask > 32) {
        ElMessage.error('子网掩码不合法，取值范围为 0~32')
        return
      }
    }

    nfs_share_folder_config.value.folder_path = sysShareFolderFormDto.value.folder_path
    fetchSetNfsShareConfig(nfs_share_folder_config.value).then(() => {
      emit('refreshData')
      dialogVisible.value = false
    })
  }

  // 下一步
  const nextStep = () => {
    // 提交表单信息
    if (currentStep.value === 0 && sysShareFolderFormDto.value.folder_path.length === 0) {
      formRef.value?.validate((valid) => {
        if (valid) {
          fetchNewShareFolder(sysShareFolderFormDto.value).then((res) => {
            sysShareFolderFormDto.value = res
            loadProtocolConfig(activeName.value)
            currentStep.value++
          })
        }
      })
    } else if (currentStep.value === 0 && sysShareFolderFormDto.value.folder_name.length > 0) {
      currentStep.value++
      return
    }
    // 协议参数设置这边做限制
    if (currentStep.value === 1) {
      if (activeName.value === 'NFS') {
        saveNFSShareConfig()
        return
      }
      currentStep.value++
      return
    }
    if (activeName.value === 'Samba') {
      if (
        currentStep.value === 2 &&
        !deepEqual(samba_share_folder_config.value, roSambaShareFolderConfig.value)
      ) {
        saveSambaShareConfig()
      } else if (
        currentStep.value === 2 &&
        deepEqual(samba_share_folder_config.value, roSambaShareFolderConfig.value)
      ) {
        if (props.type === 'add') {
          emit('refreshData')
        }
        dialogVisible.value = false
      }
      return
    }
  }

  // 上一步
  const prevStep = () => {
    // 编辑模式没有第一步，最低回到协议配置
    const minStep = props.type === 'edit' ? 1 : 0
    if (currentStep.value > minStep) {
      currentStep.value--
    }
  }
</script>

<style scoped>
  :deep(#master-groups .el-table__header-wrapper .el-checkbox) {
    display: none;
  }

  .form-box {
    padding: 20px;
  }

  .form-item {
    height: 20px;
    display: flex;
    align-items: center;
  }
</style>
