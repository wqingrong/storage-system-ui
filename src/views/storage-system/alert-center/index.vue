<!--
  存储池告警中心。

  三块内容各有自己的数据源与刷新节奏，拆成子面板而不是塞在一个大表格里：
  - 告警列表：去重后的对外告警（sys_alert），有已读、确认、恢复；
  - 状态流水：全量状态迁移记录（sys_alert_event），只读，用于还原"什么时候变成了什么"；
  - 巡检参数：确认轮数、滞回、重提醒等抑制参数，存一次下一轮巡检生效。

  状态等级的配置不在这里：那是按池类型（软 RAID / ZFS）分别维护的，
  入口留在各自的管理页面（"状态管理"按钮），避免同一份规则两个入口各改一半。
-->
<template>
  <div class="alert-center">
    <div class="page-head">
      <nav class="dim-tabs" role="tablist" aria-label="告警视图">
        <button
          v-for="item in TABS"
          :key="item.key"
          type="button"
          role="tab"
          class="dim-tabs__item"
          :class="{ 'is-active': tab === item.key }"
          :aria-selected="tab === item.key"
          @click="switchTab(item.key)"
        >
          {{ item.label }}
          <span v-if="item.key === 'list' && alertStore.unread" class="dim-tabs__badge">
            {{ alertStore.unread > 99 ? '99+' : alertStore.unread }}
          </span>
        </button>
      </nav>
      <div class="page-head__text">
        <h2>存储池告警中心</h2>
        <p>{{ subtitle }}</p>
      </div>
    </div>

    <AlertListPanel v-if="tab === 'list'" :alert-id="detailId" @read-changed="handleReadChanged" />
    <EventPanel v-else-if="tab === 'events'" />
    <ScanSettingPanel v-else />
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import AlertListPanel from './modules/alert-list-panel.vue'
  import EventPanel from './modules/event-panel.vue'
  import ScanSettingPanel from './modules/scan-setting-panel.vue'
  import { useAlertStore } from '@/store/modules/alert'

  defineOptions({ name: 'AlertCenter' })

  type TabKey = 'list' | 'events' | 'setting'

  const TABS: { key: TabKey; label: string }[] = [
    { key: 'list', label: '告警列表' },
    { key: 'events', label: '状态流水' },
    { key: 'setting', label: '巡检参数' }
  ]

  const route = useRoute()
  const router = useRouter()
  const alertStore = useAlertStore()

  const VALID_TABS: TabKey[] = ['list', 'events', 'setting']

  /**
   * 默认 tab。
   *
   * 顶栏消息面板的齿轮要直接落到「巡检参数」，所以支持 ?tab=setting；
   * 非法值一律回落到列表，避免 URL 手改后出现空白页。
   */
  const initialTab = (() => {
    const value = String(route.query.tab ?? '')
    return VALID_TABS.includes(value as TabKey) ? (value as TabKey) : 'list'
  })()

  const tab = ref<TabKey>(initialTab)

  /**
   * 从顶栏消息面板跳进来时带的告警 id。
   *
   * 读一次就把它从地址栏抹掉：顶栏的「刷新」是重挂载整个 RouterView，
   * URL 上留着 ?id= 就会每次都按这条旧 id 再弹一次详情（记录已删时就是个空窗）。
   * 用 watch 盯 query 而不是初始化时读一次，顺便修好"已经在本页，再从面板点
   * 另一条告警没反应"的问题。
   */
  const detailId = ref(0)

  const consumeQueryId = () => {
    const id = Number(route.query.id) || 0
    if (id <= 0) {
      return
    }
    detailId.value = id
    const { id: _consumed, ...rest } = route.query
    router.replace({ path: route.path, query: rest })
  }

  watch(() => route.query.id, consumeQueryId, { immediate: true })

  const subtitle = computed(() => {
    switch (tab.value) {
      case 'events':
        return '池状态、成员盘、作业、容量的每一次迁移都留一条流水，不推送、不合并，用来还原时间线'
      case 'setting':
        return '抑制参数决定"多久才算真的坏了"，保存后下一轮巡检生效，无需重启服务'
      default:
        return '同一个池的同一个问题在恢复前只有一条告警，不会因为反复检出而重复推送'
    }
  })

  const switchTab = (key: TabKey) => {
    if (tab.value === key) {
      return
    }
    tab.value = key
    // URL 上的 id 只服务于"从面板点进来直接看详情"，tab 只服务于"从面板齿轮进来配参数"，
    // 切过 tab 两者都没意义了，清掉免得地址栏和当前视图对不上
    if (route.query.id || route.query.tab) {
      router.replace({ path: route.path })
    }
  }

  /** 标已读会改未读数，store 是唯一来源，这里只负责把角标刷新推回去 */
  const handleReadChanged = () => {
    alertStore.refreshUnread(true)
  }
</script>

<style lang="scss" scoped>
  .alert-center {
    padding-bottom: 20px;
  }

  .page-head {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-bottom: 16px;

    &__text {
      h2 {
        font-size: 20px;
        font-weight: 600;
        color: var(--art-text-gray-900);
      }

      p {
        margin-top: 6px;
        font-size: 13px;
        color: var(--art-gray-500);
      }
    }
  }

  // 下划线 tab，与「历史监控曲线」保持一致
  .dim-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    border-bottom: 1px solid var(--art-border-color);

    &__item {
      position: relative;
      display: flex;
      gap: 6px;
      align-items: center;
      padding: 4px 14px 12px;
      font-family: inherit;
      font-size: 14px;
      color: var(--art-gray-600);
      cursor: pointer;
      background-color: transparent;
      border: none;
      transition: color 0.25s;

      &:first-child {
        padding-left: 0;

        &::after {
          left: 0;
        }
      }

      &::after {
        position: absolute;
        right: 14px;
        bottom: -1px;
        left: 14px;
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

    &__badge {
      min-width: 16px;
      height: 16px;
      padding: 0 4px;
      font-size: 10px;
      font-weight: 500;
      line-height: 16px;
      color: #fff;
      text-align: center;
      background-color: var(--el-color-danger);
      border-radius: 8px;
    }
  }
</style>
