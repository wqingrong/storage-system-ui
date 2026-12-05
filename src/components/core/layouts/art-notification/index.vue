<!-- 顶栏告警面板：只做"最近未读告警"的快速预览，完整能力在告警中心页面 -->
<!-- 数据来源：/alert/list（分页取最新 8 条未读），未读数与实时推送走 alert store -->
<template>
  <div
    class="notice"
    v-show="visible"
    :style="{
      transform: show ? 'scaleY(1)' : 'scaleY(0.9)',
      opacity: show ? 1 : 0
    }"
    @click.stop=""
  >
    <div class="header">
      <span class="text">存储池告警</span>
      <span class="btn" :class="{ 'is-disabled': !store.unread }" @click="handleReadAll">
        全部已读
      </span>
    </div>

    <div class="summary">
      <span class="summary__count">
        <b>{{ store.unread }}</b>
        条未读
      </span>
      <span class="summary__hint">巡检每 5 分钟一轮，仅展示最近 8 条</span>
    </div>

    <div class="content">
      <div class="scroll" v-loading="loading" element-loading-background="transparent">
        <ul class="notice-list" v-if="list.length">
          <li v-for="item in list" :key="item.id" @click="openDetail(item)">
            <div class="icon" :style="{ background: levelStyle(item.level).bg }">
              <i
                class="iconfont-sys"
                :style="{ color: levelStyle(item.level).color }"
                v-html="levelStyle(item.level).icon"
              />
            </div>
            <div class="text">
              <h4>{{ item.title }}</h4>
              <p>
                <span class="lv" :style="{ color: levelStyle(item.level).color }">
                  {{ ALERT_LEVEL_META[item.level]?.label ?? item.level }}
                </span>
                <span class="sep">·</span>
                {{ poolTypeText(item.pool_type) }} / {{ item.pool_name }}
                <span class="sep">·</span>
                {{ fromNowText(item.last_seen_at || item.create_at) }}
              </p>
            </div>
            <span class="unread-dot" v-if="!item.is_read"></span>
          </li>
        </ul>

        <div class="empty-tips" v-else-if="!loading">
          <i class="iconfont-sys">&#xe8d7;</i>
          <p>暂无未读告警</p>
        </div>
      </div>

      <div class="btn-wrapper">
        <ElButton class="view-all" @click="goCenter()" v-ripple>查看全部告警</ElButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { ElMessage } from 'element-plus'
  import { fetchAlerts, markAllAlertsRead, markAlertsRead } from '@/api/alert-manager'
  import { ALERT_LEVEL_META, type AlertLevel, type AlertRecord } from '@/entity/alert'
  import { useAlertStore } from '@/store/modules/alert'
  import { fromNowText, poolTypeText } from '@/utils/tools'

  defineOptions({ name: 'ArtNotification' })

  const props = defineProps<{
    value: boolean
  }>()
  // 面板自己关掉（点条目跳转 / 点查看全部）时要同步回父组件，
  // 否则顶栏还记着"已展开"，下一次点铃铛就变成先关一次、再点才开
  const emit = defineEmits<{ 'update:value': [boolean] }>()

  const router = useRouter()
  const store = useAlertStore()

  const show = ref(false)
  const visible = ref(false)
  const loading = ref(false)
  const list = ref<AlertRecord[]>([])

  /** 级别 → 图标与配色。四档一一对应，不做"未知级别"兜底猜测 */
  const levelStyle = (level: AlertLevel) => {
    switch (level) {
      case 'CRITICAL':
        return {
          icon: '&#xe858;',
          color: 'rgb(var(--art-danger))',
          bg: 'rgb(var(--art-bg-danger))'
        }
      case 'WARN':
        return {
          icon: '&#xe857;',
          color: 'rgb(var(--art-warning))',
          bg: 'rgb(var(--art-bg-warning))'
        }
      case 'INFO':
        return {
          icon: '&#xe747;',
          color: 'rgb(var(--art-info))',
          bg: 'rgb(var(--art-bg-info))'
        }
      default:
        return {
          icon: '&#xe747;',
          color: 'rgb(var(--art-gray-500))',
          bg: 'rgb(var(--art-gray-200))'
        }
    }
  }

  /** 未读列表。已读的不进面板：面板是"待处理"视图，不是历史记录 */
  const loadList = async () => {
    loading.value = true
    try {
      const res = await fetchAlerts({ is_read: 0, page: 1, page_size: 8 })
      list.value = res?.records ?? []
    } catch {
      // http 层已提示，保持上一次的内容更好过清空
    } finally {
      loading.value = false
    }
  }

  const handleReadAll = async () => {
    if (!store.unread) {
      return
    }
    try {
      await markAllAlertsRead()
      list.value = []
      store.setUnread(0)
      ElMessage.success('已全部标记为已读')
    } catch {
      // http 层已提示
    }
  }

  /**
   * 点单条：先标已读再跳转。
   *
   * 先标已读是为了让角标立刻减一，用户点进去的这条不再"提醒"他第二次；
   * 未读列表里也把它拿掉，避免刷新后又出现。
   */
  const openDetail = async (item: AlertRecord) => {
    if (!item.is_read) {
      try {
        await markAlertsRead([item.id])
        list.value = list.value.filter((row) => row.id !== item.id)
        store.setUnread(store.unread - 1)
      } catch {
        // 标记失败不阻断跳转，详情页里还能再标一次
      }
    }
    goCenter({ id: item.id })
  }

  const goCenter = (query?: Record<string, string | number>) => {
    close()
    router.push({ path: '/watch-status/alert-center', query })
  }

  // ---------- 动画 ----------
  const open = () => {
    visible.value = true
    loadList()
    setTimeout(() => {
      show.value = true
    }, 5)
  }

  const close = () => {
    show.value = false
    emit('update:value', false)
    setTimeout(() => {
      visible.value = false
    }, 350)
  }

  watch(
    () => props.value,
    (val) => {
      if (val) {
        open()
      } else {
        close()
      }
    }
  )

  /** 展开时如果未读数有变化（SSE 推了新告警），把列表也刷一下 */
  watch(
    () => store.unread,
    (n, o) => {
      if (visible.value && n > o) {
        loadList()
      }
    }
  )
</script>

<style lang="scss" scoped>
  @use './style';
</style>
