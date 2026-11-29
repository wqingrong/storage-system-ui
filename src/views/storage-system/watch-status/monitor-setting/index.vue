<!-- 监控设置：告警日志 / 规则 / 设置 -->
<!-- 告警日志与规则仍是本地演示数据（./mock.ts）；「设置」里的 CPU 采集项已接主服务真实接口 -->
<template>
  <div class="monitor-setting">
    <ElCard class="setting-card" shadow="never">
      <ElTabs v-model="activeTab" class="setting-tabs">
        <ElTabPane name="log">
          <template #label>
            <span class="setting-tab">
              告警日志
              <span v-if="logTotal > 0" class="setting-tab__badge">{{ logTotal }}</span>
            </span>
          </template>
          <LogPanel
            ref="logPanelRef"
            :history-enabled="historyEnabled"
            @count="handleLogCount"
            @go-setting="activeTab = 'setting'"
          />
        </ElTabPane>

        <ElTabPane name="rule">
          <template #label>
            <span class="setting-tab">
              规则
              <span class="setting-tab__badge is-plain">{{ ruleTotal }}</span>
            </span>
          </template>
          <RulePanel ref="rulePanelRef" @count="handleRuleCount" />
        </ElTabPane>

        <ElTabPane name="setting" label="设置">
          <SettingPanel
            ref="settingPanelRef"
            @loaded="handleHistoryEnabled"
            @saved="handleSettingSaved"
          />
        </ElTabPane>
      </ElTabs>
    </ElCard>
  </div>
</template>

<script setup lang="ts">
  import LogPanel from './modules/log-panel.vue'
  import RulePanel from './modules/rule-panel.vue'
  import SettingPanel from './modules/setting-panel.vue'
  import type { MonitorSettings } from '@/entity/monitor-performance'

  defineOptions({ name: 'MonitorSetting' })

  const activeTab = ref<'log' | 'rule' | 'setting'>('log')

  const logPanelRef = ref<InstanceType<typeof LogPanel> | null>(null)
  const rulePanelRef = ref<InstanceType<typeof RulePanel> | null>(null)
  const settingPanelRef = ref<InstanceType<typeof SettingPanel> | null>(null)

  /**
   * 采集开关由设置页持有，日志页要读它来决定显示横幅还是表格。
   * 三个域拆开后只关心"是否至少有一个域在采集"：任域开着就可能产生告警日志。
   */
  const historyEnabled = ref(true)

  /** Tab 徽标：由子组件把列表 total 抛上来，父级不重复算一遍 */
  const logTotal = ref(0)
  const ruleTotal = ref(0)

  const handleLogCount = (total: number) => {
    logTotal.value = total
  }

  const handleRuleCount = (total: number) => {
    ruleTotal.value = total
  }

  /** 设置保存成功后同步给日志页（横幅显隐）：任一域在采集就算"有采集" */
  const handleSettingSaved = (next: MonitorSettings) => {
    historyEnabled.value =
      next.cpu.history_enabled || next.memory.history_enabled || next.network.history_enabled
    // 开关变化会影响日志是否存在，切回日志页时重新拉一次
    logPanelRef.value?.refresh()
  }

  /** 设置页首次加载完状态后回传开关值，父级不再单独请求一次 */
  const handleHistoryEnabled = (enabled: boolean) => {
    historyEnabled.value = enabled
  }

  defineExpose({
    refresh: () => {
      logPanelRef.value?.refresh()
      rulePanelRef.value?.refresh()
      settingPanelRef.value?.refresh()
    }
  })
</script>

<!-- 非 scoped：子面板（log/rule/setting）的样式都集中在 style.scss，选择器已限定在 .monitor-setting 下 -->
<style lang="scss">
  @use './style';
</style>
