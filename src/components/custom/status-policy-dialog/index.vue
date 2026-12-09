<!--
  存储池状态管理弹窗。

  LVM 与 ZFS 共用一套交互，靠 domain 区分数据源：
  两个域的状态本来就不一样（mdadm 的 clean/degraded/recovering vs zpool 的 ONLINE/DEGRADED/SUSPENDED），
  后端也是两套独立状态域，所以这里只做"同一形态、不同数据"，不做状态合并。

  交互约定：
  - 改一行就提交一行，立即生效，不搞整页保存；
  - locked 的状态级别置灰（池失效/挂起/丢失这类数据安全底线）；
  - no_off 的状态下拉里没有"关闭"选项（冗余已受损，不能静音）。
-->
<template>
  <ElDialog
    v-model="dialogVisible"
    :title="dialogTitle"
    width="820px"
    top="6vh"
    destroy-on-close
    class="status-policy-dialog"
  >
    <div class="sp-tip">
      <ElIcon><InfoFilled /></ElIcon>
      <span>
        默认级别由系统给出，可按现场习惯调整。修改后
        <b>立即生效</b>，下一轮巡检按新级别推送；<b>锁定</b>项代表数据安全底线，不可修改。
      </span>
    </div>

    <div v-loading="loading" class="sp-body">
      <div v-for="group in groups" :key="group.name" class="sp-group">
        <div class="sp-group-head">
          <span class="sp-group-title">{{ group.name }}</span>
          <span class="sp-group-count">{{ group.rows.length }} 项</span>
        </div>
        <ElTable :data="group.rows" size="small" :show-header="true" class="sp-table">
          <ElTableColumn label="状态" width="168">
            <template #default="{ row }">
              <div class="sp-state">
                <span class="sp-state-label">{{ row.label }}</span>
                <span class="sp-state-key">{{ row.event_type }}</span>
              </div>
            </template>
          </ElTableColumn>
          <ElTableColumn label="含义与触发条件" min-width="330">
            <template #default="{ row }">
              <div class="sp-meaning">{{ row.meaning }}</div>
              <div class="sp-trigger">触发：{{ row.trigger }}</div>
            </template>
          </ElTableColumn>
          <ElTableColumn label="近 7 天" width="80" align="center">
            <template #default="{ row }">
              <span :class="['sp-count', { 'is-zero': !row.recent_count }]">{{
                row.recent_count
              }}</span>
            </template>
          </ElTableColumn>
          <ElTableColumn label="告警等级" width="130" align="center">
            <template #default="{ row }">
              <ElTooltip
                :disabled="row.policy !== 'locked'"
                content="数据安全底线状态，级别与开关均不可修改"
                placement="top"
              >
                <ElSelect
                  :model-value="row.level"
                  size="small"
                  :disabled="row.policy === 'locked' || row.saving"
                  class="sp-select"
                  @change="(val: AlertLevel) => handleLevelChange(row, val)"
                >
                  <ElOption
                    v-for="opt in levelOptions(row)"
                    :key="opt.value"
                    :value="opt.value"
                    :label="opt.label"
                  >
                    <span class="sp-option">
                      <i class="sp-dot" :style="{ background: opt.color }" />
                      {{ opt.label }}
                    </span>
                  </ElOption>
                </ElSelect>
              </ElTooltip>
              <div v-if="row.policy === 'no_off'" class="sp-policy-hint">不可关闭</div>
              <div v-else-if="row.policy === 'locked'" class="sp-policy-hint is-locked">已锁定</div>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
    </div>

    <template #footer>
      <div class="sp-footer">
        <ElButton :loading="resetting" @click="handleReset">恢复默认</ElButton>
        <ElButton type="primary" @click="dialogVisible = false">关闭</ElButton>
      </div>
    </template>
  </ElDialog>
</template>

<script setup lang="ts">
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { InfoFilled } from '@element-plus/icons-vue'
  import { fetchAlertRules, resetAlertRules, updateAlertRule } from '@/api/alert-manager'
  import {
    ALERT_LEVEL_META,
    type AlertDomain,
    type AlertLevel,
    type AlertRuleView
  } from '@/entity/alert'

  interface Props {
    visible: boolean
    domain: AlertDomain
    title?: string
  }
  const props = defineProps<Props>()
  const emit = defineEmits<{ 'update:visible': [boolean] }>()

  const dialogVisible = computed({
    get: () => props.visible,
    set: (v: boolean) => emit('update:visible', v)
  })

  const loading = ref(false)
  const resetting = ref(false)
  const rows = ref<(AlertRuleView & { saving?: boolean })[]>([])

  const dialogTitle = computed(
    () => props.title || (props.domain === 'lvm' ? 'LVM 状态管理' : 'ZFS 状态管理')
  )

  /** 分组顺序固定：池状态 → 成员盘 → 作业与容量，和运维关注的优先级一致 */
  const GROUP_ORDER = ['池状态', '成员盘', '作业与容量']

  const groups = computed(() => {
    const map = new Map<string, (AlertRuleView & { saving?: boolean })[]>()
    for (const row of rows.value) {
      const key = row.group || '其他'
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(row)
    }
    const ordered: { name: string; rows: (AlertRuleView & { saving?: boolean })[] }[] = []
    for (const name of GROUP_ORDER) {
      const list = map.get(name)
      if (list?.length) {
        ordered.push({ name, rows: list })
        map.delete(name)
      }
    }
    for (const [name, list] of map) ordered.push({ name, rows: list })
    return ordered
  })

  /** 级别选项：locked 只有 CRITICAL；no_off 去掉"关闭" */
  function levelOptions(row: AlertRuleView) {
    return (['OFF', 'INFO', 'WARN', 'CRITICAL'] as AlertLevel[])
      .filter((lv) => {
        if (row.policy === 'locked') return lv === 'CRITICAL'
        if (row.policy === 'no_off') return lv !== 'OFF'
        return true
      })
      .map((lv) => ({
        value: lv,
        label: ALERT_LEVEL_META[lv].label,
        color: ALERT_LEVEL_META[lv].color
      }))
  }

  async function loadRules() {
    loading.value = true
    try {
      rows.value = (await fetchAlertRules(props.domain)) || []
    } catch {
      rows.value = []
    } finally {
      loading.value = false
    }
  }

  async function handleLevelChange(row: AlertRuleView & { saving?: boolean }, level: AlertLevel) {
    if (level === row.level) return
    const prev = row.level
    row.level = level
    row.saving = true
    try {
      await updateAlertRule(row.event_type, level)
      row.overridden = level !== row.default_level
      ElMessage.success(`「${row.label}」告警等级已改为${ALERT_LEVEL_META[level].label}`)
    } catch {
      // 失败回滚，避免界面显示的和后端实际生效的不一致
      row.level = prev
    } finally {
      row.saving = false
    }
  }

  async function handleReset() {
    try {
      await ElMessageBox.confirm(
        `确定把${props.domain === 'lvm' ? ' LVM ' : ' ZFS '}全部状态恢复为默认告警等级吗？`,
        '恢复默认',
        { type: 'warning', confirmButtonText: '恢复', cancelButtonText: '取消' }
      )
    } catch {
      return
    }
    resetting.value = true
    try {
      await resetAlertRules(props.domain)
      ElMessage.success('已恢复默认等级')
      await loadRules()
    } finally {
      resetting.value = false
    }
  }

  watch(
    () => props.visible,
    (v) => {
      if (v) loadRules()
    },
    { immediate: true }
  )
</script>

<style lang="scss" scoped>
  // 弹窗被 teleport 到 body，根节点上没有本组件的 scope id，所以这条只能写成 :global。
  // ⚠️ 必须一个 :global() 包住完整选择器，不能嵌套进 :deep()：
  // 嵌套时 @vue/compiler-sfc 会把后代选择器整段丢掉，max-height 会盖到 .el-dialog 根节点上，
  // 变成整个弹窗（连标题栏）一起滚动，而 body 反而不滚。
  :global(.status-policy-dialog .el-dialog__body) {
    max-height: 68vh;
    padding-top: 8px;
    overflow-y: auto;
  }

  .sp-tip {
    display: flex;
    gap: 6px;
    align-items: flex-start;
    padding: 8px 12px;
    margin-bottom: 12px;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-text-color-regular);
    background: var(--el-fill-color-light);
    border-radius: 6px;

    .el-icon {
      margin-top: 2px;
      color: var(--el-color-primary);
    }
  }

  .sp-body {
    min-height: 120px;
  }

  .sp-group {
    margin-bottom: 16px;

    &:last-child {
      margin-bottom: 0;
    }
  }

  .sp-group-head {
    display: flex;
    gap: 8px;
    align-items: baseline;
    margin-bottom: 6px;
  }

  .sp-group-title {
    font-size: 13px;
    font-weight: 500;
    color: var(--el-text-color-primary);
  }

  .sp-group-count {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .sp-table {
    :deep(.el-table__cell) {
      padding: 6px 0;
    }

    :deep(.el-table__header th) {
      background: var(--el-fill-color-lighter);
    }
  }

  .sp-state {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .sp-state-label {
    font-size: 13px;
    color: var(--el-text-color-primary);
  }

  .sp-state-key {
    font-family: var(--el-font-family-mono, monospace);
    font-size: 11px;
    color: var(--el-text-color-placeholder);
  }

  .sp-meaning {
    font-size: 12px;
    line-height: 1.5;
    color: var(--el-text-color-regular);
  }

  .sp-trigger {
    margin-top: 2px;
    font-size: 11px;
    line-height: 1.5;
    color: var(--el-text-color-secondary);
  }

  .sp-count {
    font-size: 13px;
    color: var(--el-text-color-primary);

    &.is-zero {
      color: var(--el-text-color-placeholder);
    }
  }

  .sp-select {
    width: 100px;
  }

  .sp-option {
    display: flex;
    gap: 6px;
    align-items: center;
  }

  .sp-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }

  .sp-policy-hint {
    margin-top: 2px;
    font-size: 10px;
    color: var(--el-text-color-placeholder);

    &.is-locked {
      color: var(--el-color-warning);
    }
  }

  .sp-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
</style>
