<template>
  <el-dialog
    v-model="dialogVisible"
    title="新建网络"
    width="620px"
    destroy-on-close
    @close="handleClose"
    id="net-edit-dialog"
  >
    <div v-if="currentStep === 0">
      <el-table
        ref="spareTableRef"
        :data="deviceList"
        row-key="device"
        style="width: 100%"
        @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="55" :selectable="checkRowSelectable" />
        <el-table-column property="device" label="物理网口" width="120" />
        <el-table-column property="speed" label="速率" width="120" />
        <el-table-column property="state" label="状态" width="100" />
        <el-table-column property="actual_duplex" label="模式" width="180" />
      </el-table>
    </div>
    <div v-if="currentStep === 1">
      <el-tabs v-model="activeTab">
        <el-tab-pane label="IPv4" name="ipv4">
          <div style="padding-right: 20px; padding-left: 20px">
            <el-form ref="formRef" :model="formData" label-width="130px">
              <div style="margin-bottom: 10px">
                <!-- DHCP/手动单选 -->
                <el-radio-group
                  v-model="formData.ipv4_method"
                  style="
                    display: flex;
                    flex-direction: column;
                    gap: 12px;
                    align-items: flex-start; /* 选项之间的垂直间距 */
                  "
                >
                  <el-radio label="dhcp">自动取得网络设置(DHCP)</el-radio>
                  <el-radio label="static">手动设置网络配置</el-radio>
                </el-radio-group>
              </div>

              <!-- IP地址 -->
              <el-form-item label="IP 地址:" label-position="left">
                <el-input
                  v-model="formData.ipv4_addresses[0].address"
                  placeholder="192.168.10.111"
                  :disabled="formData.ipv4_method === 'dhcp'"
                />
              </el-form-item>

              <!-- 子网掩码 -->
              <el-form-item label="子网掩码 (mask):" label-position="left">
                <el-input
                  v-model="formData.ipv4_addresses[0].mask"
                  placeholder="255.255.255.0"
                  :disabled="formData.ipv4_method === 'dhcp'"
                />
              </el-form-item>

              <!-- 网关 + 问号提示气泡 -->
              <el-form-item label="网关:" label-position="left">
                <div class="input-with-tip">
                  <el-input
                    v-model="formData.gateway4"
                    placeholder="192.168.10.1"
                    :disabled="formData.ipv4_method === 'dhcp'"
                  />
                  <el-tooltip content="网关说明：访问跨网段流量出口地址" placement="right">
                    <el-icon class="tip-icon">
                      <InfoFilled />
                    </el-icon>
                  </el-tooltip>
                </div>
              </el-form-item>

              <!-- DNS Server -->
              <el-form-item label="DNS Server:" label-position="left">
                <el-input
                  v-model="dnsInputText"
                  placeholder="多个DNS用英文逗号分隔，如 192.168.10.1,223.5.5.5"
                  :disabled="formData.ipv4_method === 'dhcp'"
                  @blur="handleDnsInputConfirm"
                  @keyup.enter="handleDnsInputConfirm"
                  clearable
                />
                <template #hint>输入多个DNS以英文逗号分隔，回车/失焦自动保存到数组</template>
              </el-form-item>

              <!--              <div>-->
              <!--                <el-checkbox v-model="formData.defaultGateway" label="设为默认网关" />-->
              <!--              </div>-->
              <!-- 设为默认网关 -->
              <!-- MTU配置 -->
              <el-form-item label="MTU 值:" label-position="left">
                <el-select v-model="formData.mtu" placeholder="选择MTU">
                  <el-option label="9000" value="9000" />
                  <el-option label="8992" value="8992" />
                  <el-option label="1500" value="1500" />
                </el-select>
              </el-form-item>
            </el-form>
          </div>
        </el-tab-pane>

        <el-tab-pane label="IPv6" name="ipv6">
          <div class="empty-tab-text">IPv6配置区域（可自行扩展表单）</div>
        </el-tab-pane>
      </el-tabs>
    </div>
    <!-- 顶部Tab切换 -->

    <!-- 弹窗底部按钮 -->
    <template #footer>
      <div class="dialog-footer">
        <el-button
          v-if="currentStep <= 1 && currentStep !== 0"
          @click="
            () => {
              currentStep--
            }
          "
          :disabled="currentStep === 0"
          >上一步</el-button
        >
        <el-button type="primary" :loading="submitting" @click="nextStep">
          {{ currentStep >= 1 ? '完成' : '下一步' }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
  import { defineEmits, defineProps, ref, type PropType } from 'vue'
  import { InfoFilled } from '@element-plus/icons-vue'
  import { ElMessage } from 'element-plus'
  import {
    AddressMethod,
    BondMode,
    InterfaceState,
    InterfaceType,
    IPVersion,
    NetworkDeviceInterface,
    NetworkInterface
  } from '@/entity/network'
  import { fetchGetNetworkDeviceList } from '@/api/network'
  import { submitNetworkConfig } from '@/composables/useNetworkConfigSubmit'
  import { notifyDhcpSwitch } from '@/utils/network/host-switch'

  const deviceList = ref<NetworkDeviceInterface[]>([])
  const currentStep = ref(0)
  /** 提交中，避免重复点击 */
  const submitting = ref(false)
  // 父组件传入控制弹窗显示
  const props = defineProps({
    visible: {
      type: Boolean,
      default: false
    },
    /**
     * 已配置的接口列表。
     * 用来取「改前的地址」：只有知道这块网口原来是不是当前访问所用的地址，
     * 才能判断改完 IP 之后页面要不要跳转。
     */
    interfaceList: {
      type: Array as PropType<NetworkInterface[]>,
      default: () => []
    }
  })

  // Tab激活项
  const activeTab = ref('ipv4')

  // 表单数据
  const formRef = ref(null)
  const formData = ref<NetworkInterface>({
    device: '',
    name: '',
    type: InterfaceType.ETHERNET,
    state: InterfaceState.UP,
    mac_address: '',
    description: '',
    namespace: '',
    speed: '',
    ipv4_addresses: [
      {
        address: '',
        prefix: '',
        label: '',
        mask: '255.255.255.0',
        version: IPVersion.IPv4
      }
    ],
    ipv6_addresses: [],
    ipv4_method: AddressMethod.STATIC,
    ipv6_method: AddressMethod.NONE,
    gateway4: '',
    gateway6: '',
    routes: [],
    dns_servers: [],
    dns_search_domains: [],
    mtu: 1500,
    enabled: true,
    auto_start: true,
    vlan_id: 0,
    parent_interface: '',
    updated_at: null,
    created_at: null,
    is_expanded: true,
    bonder: { mode: BondMode.BOND_MODE_UNKNOWN, slave_interfaces: [] }
  })

  const emit = defineEmits(['update:visible', 'emitReload'])

  const checkRowSelectable = (row: NetworkDeviceInterface) => {
    return !row.enable
  }
  const spareTableRef = ref()
  const selectNetworkDevice = ref<NetworkDeviceInterface>(null)
  // 2. 单选核心逻辑：只能保留一条选中
  const handleSelectionChange = (selectedRows: NetworkDeviceInterface[]) => {
    // 选中超过1条时，只保留最新选中的那一条
    if (selectedRows.length > 1) {
      const latestRow = selectedRows[selectedRows.length - 1]
      // 先清空全部选中，再单独选中最新行
      spareTableRef.value.clearSelection()
      spareTableRef.value.toggleRowSelection(latestRow, true)
    }
    selectNetworkDevice.value = selectedRows[0]
  }

  // 下一步
  const nextStep = () => {
    // 提交表单信息
    if (currentStep.value === 1) {
      formData.value.name = selectNetworkDevice.value.device
      Object.assign(formData.value, selectNetworkDevice.value)
      handleConfirm()
    } else {
      if (!selectNetworkDevice.value) {
        ElMessage.info('必须选择一个网络接口!')
        return
      }
      currentStep.value++
    }
  }
  const loadingDeviceList = () => {
    fetchGetNetworkDeviceList(null).then((res) => {
      deviceList.value = res
    })
  }

  const dnsInputText = ref('')

  // 处理输入确认（回车/失去焦点触发）
  const handleDnsInputConfirm = () => {
    const raw = dnsInputText.value.trim()
    if (!raw) {
      formData.value.dns_servers = []
      return
    }
    // 按英文逗号分割、去空格、过滤空字符串
    const dnsList = raw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
    // 去重后赋值给数组
    formData.value.dns_servers = [...new Set(dnsList)]
  }

  // 弹窗双向绑定
  const dialogVisible = ref(false)
  watch(
    () => props.visible,
    (val) => {
      dialogVisible.value = val
      if (val) {
        // 打开弹窗时重置表单
        currentStep.value = 0
        selectNetworkDevice.value = null
        loadingDeviceList()
      }
    },
    { immediate: true }
  )
  watch(dialogVisible, (val) => {
    emit('update:visible', val)
  })

  // 监听数组变化，同步回填到输入框（编辑回显）
  watch(
    formData.value.dns_servers,
    (newArr) => {
      dnsInputText.value = newArr.join(',')
    },
    { immediate: true }
  )

  // 关闭弹窗
  const handleClose = () => {
    dialogVisible.value = false
  }

  // 确认提交
  const handleConfirm = async () => {
    if (submitting.value) return

    const payload = JSON.parse(JSON.stringify(formData.value)) as NetworkInterface
    // 同一块网口可能已经配过 IP：取原配置才能判断当前访问地址是否会被改掉
    const origin = props.interfaceList.find((item) => item.name === payload.name) ?? null

    submitting.value = true
    try {
      const res = await submitNetworkConfig(payload, origin)

      if (res.status === 'failed') {
        if (res.error) ElMessage.error(res.error)
        return
      }

      handleClose()

      if (res.status === 'switching') {
        // 即将跳到新地址，不再刷新列表：旧连接此时可能已经断了
        ElMessage.success(`配置已生效，正在切换到 ${res.plan?.toIp}`)
        return
      }

      emit('emitReload')

      if (res.status === 'dhcp') {
        ElMessage.success('已切换为 DHCP 模式')
        void notifyDhcpSwitch()
        return
      }
      ElMessage.success('网络配置保存成功')
    } finally {
      submitting.value = false
    }
  }
</script>

<style scoped>
  #net-edit-dialog .el-dialog__body {
    padding: 0 0 !important;
    position: relative;
  }

  .input-with-tip {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .vlan-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .tip-icon {
    color: #409eff;
    cursor: pointer;
    font-size: 16px;
  }

  .empty-tab-text {
    padding: 40px 0;
    text-align: center;
    color: #999;
  }

  .dialog-footer {
    text-align: right;
  }

  :deep(.vlan-tip-popper) {
    line-height: 1.6;
  }

  :deep(.tip-red) {
    color: #f53f3f;
    font-weight: bold;
  }
</style>
