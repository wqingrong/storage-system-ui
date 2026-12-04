<!-- 进程 / 端口监控 -->
<!-- 同一个路由下两个 tab：进程列表（ps aux）与端口占用（ss），各自独立轮询。 -->
<!-- 只挂载当前 tab 的请求：切走的 tab 会停掉定时器，不会在后台继续打接口。 -->
<template>
  <div class="watch-progress art-full-height">
    <ElCard class="art-table-card" shadow="never">
      <div class="page-bar">
        <nav class="page-tabs" role="tablist" aria-label="监控对象">
          <button
            v-for="item in TABS"
            :key="item.key"
            type="button"
            role="tab"
            class="page-tabs__item"
            :class="{ 'is-active': tab === item.key }"
            :aria-selected="tab === item.key"
            @click="switchTab(item.key)"
          >
            {{ item.label }}
            <span v-if="counts[item.key]" class="page-tabs__count">{{ counts[item.key] }}</span>
          </button>
        </nav>

        <div class="page-bar__right">
          <span class="page-bar__time">{{ updatedText }}</span>
          <ElButton size="small" :icon="Refresh" :loading="refreshing" @click="refreshCurrent">
            刷新
          </ElButton>
        </div>
      </div>

      <ProcessPanel
        v-show="tab === 'process'"
        ref="processRef"
        :active="tab === 'process'"
        @count="counts.process = $event"
        @updated="handleUpdated"
      />
      <PortPanel
        v-show="tab === 'port'"
        ref="portRef"
        :active="tab === 'port'"
        @count="counts.port = $event"
        @updated="handleUpdated"
      />
    </ElCard>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { Refresh } from '@element-plus/icons-vue'
  import ProcessPanel from './modules/process-panel.vue'
  import PortPanel from './modules/port-panel.vue'

  defineOptions({ name: 'WatchProgress' })

  type TabKey = 'process' | 'port'

  const TABS: { key: TabKey; label: string }[] = [
    { key: 'process', label: '进程' },
    { key: 'port', label: '端口' }
  ]

  const tab = ref<TabKey>('process')

  /** tab 徽标：条数由各面板自己上报，父级不重复请求 */
  const counts = ref<Record<TabKey, number>>({ process: 0, port: 0 })

  const updatedAt = ref('')
  const refreshing = ref(false)

  const updatedText = computed(() => (updatedAt.value ? `更新于 ${updatedAt.value}` : ''))

  const processRef = ref<InstanceType<typeof ProcessPanel> | null>(null)
  const portRef = ref<InstanceType<typeof PortPanel> | null>(null)

  const handleUpdated = (time: string) => {
    updatedAt.value = time
  }

  const switchTab = (key: TabKey) => {
    // 切换等于换数据源，"更新于"要清掉，等新 tab 拉完再写
    if (tab.value === key) return
    tab.value = key
    updatedAt.value = ''
  }

  const refreshCurrent = async () => {
    const panel = tab.value === 'process' ? processRef.value : portRef.value
    if (!panel) return
    refreshing.value = true
    try {
      await panel.refresh()
    } finally {
      refreshing.value = false
    }
  }
</script>

<style lang="scss" scoped>
  .watch-progress {
    padding-bottom: 20px;

    // 卡片内是「tab 条 + 表格」两段：让 body 变成 flex 列，表格才能撑满剩余高度并在内部滚动
    :deep(.el-card__body) {
      display: flex;
      flex-direction: column;
    }

    :deep(.process-panel),
    :deep(.port-panel) {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
    }
  }

  // ---------- 页内 tab 条（下划线样式，与历史监控曲线页一致） ----------
  .page-bar {
    display: flex;
    gap: 16px;
    align-items: flex-end;
    justify-content: space-between;
    margin-bottom: 16px;
    border-bottom: 1px solid var(--art-border-color);

    &__right {
      display: flex;
      gap: 12px;
      align-items: center;
      padding-bottom: 10px;
    }

    &__time {
      font-size: 12px;
      color: var(--art-gray-500);
    }
  }

  .page-tabs {
    display: flex;
    gap: 4px;

    &__item {
      position: relative;
      padding: 4px 16px 12px;
      font-family: inherit;
      font-size: 14px;
      color: var(--art-gray-600);
      cursor: pointer;
      background-color: transparent;
      border: none;
      transition: color 0.25s;

      // 首项去掉左内边距，tab 文字与下方内容左对齐
      &:first-child {
        padding-left: 0;

        &::after {
          left: 0;
        }
      }

      // 下划线用伪元素：hover 出现时不会挤动文字
      &::after {
        position: absolute;
        right: 16px;
        bottom: -1px;
        left: 16px;
        height: 2px;
        content: '';
        background-color: transparent;
        border-radius: 1px;
        transition: background-color 0.25s;
      }

      &:hover {
        color: rgb(var(--art-primary));
      }

      &.is-active {
        font-weight: 500;
        color: rgb(var(--art-primary));

        &::after {
          background-color: rgb(var(--art-primary));
        }
      }
    }

    &__count {
      padding: 0 6px;
      margin-left: 6px;
      font-size: 11px;
      font-weight: 400;
      line-height: 16px;
      color: var(--art-gray-600);
      background: var(--el-fill-color-light);
      border-radius: 9px;
    }
  }
</style>
