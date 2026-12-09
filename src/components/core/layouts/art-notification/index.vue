<!--
  顶栏消息面板。

  只做「最近消息的快速预览」，完整能力在各来源自己的页面。
  面板不认识"告警"，只认识来源（见 sources.ts 的注册表）：
  以后接任务中心、系统通知，只需在注册表里加一条，模板与样式不动。
-->
<template>
  <div
    class="notice"
    v-show="visible"
    :style="{
      transform: show ? 'scaleY(1)' : 'scaleY(0.9)',
      opacity: show ? 1 : 0
    }"
    @click.stop
  >
    <header class="notice__head">
      <span class="notice__title">消息</span>
      <button class="notice__gear" type="button" title="消息设置" @click="openSetting">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <circle cx="12" cy="12" r="3" />
          <path
            d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"
          />
        </svg>
      </button>
    </header>

    <div class="notice__body">
      <!-- 首屏加载：骨架屏。不用全屏遮罩，保留"分组卡片"的结构感 -->
      <template v-if="loading && !groups.length">
        <div class="sk" v-for="n in 3" :key="n">
          <i></i>
          <b></b>
          <u></u>
          <u></u>
        </div>
      </template>

      <div v-else-if="!groups.length" class="blank">
        <span class="blank__icon" v-html="ICON_CHECK"></span>
        <span class="blank__title">暂无消息</span>
        <span class="blank__sub">存储池巡检发现异常、任务完成时会在这里提示</span>
      </div>

      <template v-else>
        <section
          v-for="group in groups"
          :key="group.key"
          class="group"
          :class="{ 'is-collapsed': isCollapsed(group) }"
        >
          <!-- 组头：图标色跟随组内最高级别，所以"整组都是提示级"时它是蓝的而不是红的 -->
          <div class="group__head" @click="toggleGroup(group)">
            <span class="group__icon" :style="toneStyle(group.tone)" v-html="group.icon"></span>
            <span class="group__name">{{ group.name }}</span>
            <span class="group__count">({{ group.items.length }})</span>
            <span class="group__dot" v-if="group.hasUnread"></span>
            <span class="group__time">{{ fromNowText(group.newest) }}</span>
            <span class="group__chevron" v-html="ICON_CHEVRON"></span>
          </div>

          <div class="group__body" v-show="!isCollapsed(group)">
            <article
              v-for="item in visibleItems(group)"
              :key="`${item.source}-${item.id}`"
              class="item"
              :class="`item--${item.level.toLowerCase()}`"
              @click="openItem(item)"
            >
              <span class="item__bar"></span>
              <div class="item__main">
                <div class="item__title">
                  <span class="lv" :class="`lv--${item.level.toLowerCase()}`">
                    {{ levelText(item.level) }}
                  </span>
                  <span class="item__text">{{ item.title }}</span>
                  <span class="item__unread" v-if="item.unread"></span>
                </div>
                <p class="item__summary" v-if="item.summary">{{ item.summary }}</p>
                <div class="item__meta">
                  <template v-if="item.meta.length">
                    <span>{{ item.meta.join(' · ') }}</span>
                    <i>·</i>
                  </template>
                  <span :class="{ item__stale: isStale(item) }">{{ timeText(item) }}</span>
                  <span class="item__more">详情</span>
                </div>
              </div>
            </article>

            <button
              v-if="restCount(group)"
              class="group__more"
              type="button"
              @click.stop="expand(group)"
            >
              还有 {{ restCount(group) }} 条，展开查看
            </button>
          </div>
        </section>
      </template>
    </div>

    <footer class="notice__foot">
      <button
        class="btn btn--ghost"
        type="button"
        :class="{ 'is-disabled': !store.unread }"
        @click="handleReadAll"
      >
        全部已读
      </button>
      <button class="btn btn--primary" type="button" @click="openAll">
        {{ primaryText }}
      </button>
    </footer>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { ElMessage } from 'element-plus'
  import { ALERT_LEVEL_META, type AlertLevel } from '@/entity/alert'
  import { useAlertStore } from '@/store/modules/alert'
  import { durationText, fromNowText, isStaleAlert } from '@/utils/tools'
  import { MESSAGE_SOURCES, sourceOf } from './sources'
  import type { MessageItem, MessageTone } from './types'

  defineOptions({ name: 'ArtNotification' })

  const props = defineProps<{
    value: boolean
  }>()
  // 面板自己关掉（点条目跳转 / 点查看全部）时要同步回父组件，
  // 否则顶栏还记着"已展开"，下一次点铃铛就变成先关一次、再点才开
  const emit = defineEmits<{ 'update:value': [boolean] }>()

  const router = useRouter()
  const store = useAlertStore()

  const ICON_CHECK = `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 13 4 4L19 7"/></svg>`
  const ICON_CHEVRON = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`

  /** 组内默认只露 2 条，其余折叠到「还有 N 条」里 */
  const ITEM_LIMIT = 2

  const show = ref(false)
  const visible = ref(false)
  const loading = ref(false)
  const items = ref<MessageItem[]>([])

  /** 折叠状态：true = 收起。只在拿到数据时按"有无未读"写入初值 */
  const collapsed = ref<Record<string, boolean>>({})
  /** 用户亲手收起过的组：来了新未读也不再自动展开，尊重手动意图 */
  const manuallyCollapsed = ref<Record<string, boolean>>({})
  /** 点过「还有 N 条」的组 */
  const expanded = ref<Record<string, boolean>>({})

  interface MessageGroup {
    key: string
    name: string
    icon: string
    tone: MessageTone
    items: MessageItem[]
    /** 组内最新一条的时间，组间排序与组头「多久之前」都用它 */
    newest: string
    hasUnread: boolean
    route: string
    fullText: string
  }

  const LEVEL_RANK: Record<AlertLevel, number> = { OFF: 0, INFO: 1, WARN: 2, CRITICAL: 3 }

  const TONE_STYLE: Record<MessageTone, { color: string; bg: string }> = {
    danger: { color: 'rgb(var(--art-danger))', bg: 'rgb(var(--art-bg-danger))' },
    warning: { color: 'rgb(var(--art-warning))', bg: 'rgb(var(--art-bg-warning))' },
    primary: { color: 'rgb(var(--art-primary))', bg: 'rgb(var(--art-bg-primary))' },
    info: { color: 'rgb(var(--art-info))', bg: 'rgb(var(--art-bg-info))' },
    success: { color: 'rgb(var(--art-success))', bg: 'rgb(var(--art-bg-success))' }
  }

  const toneStyle = (tone: MessageTone) => TONE_STYLE[tone] ?? TONE_STYLE.info

  const levelText = (level: AlertLevel) => ALERT_LEVEL_META[level]?.label ?? level

  /**
   * 分组。
   *
   * 组内排序：严重度优先，同级按时间倒序——用户先看到"最该处理的"，
   * 而不是"最新发生的"。
   * 组间排序：按各组最新一条的时间，活跃来源排最前。
   */
  const groups = computed<MessageGroup[]>(() => {
    const list: MessageGroup[] = []
    for (const src of MESSAGE_SOURCES) {
      const own = items.value.filter((item) => item.source === src.key)
      if (!own.length) {
        continue
      }
      const sorted = [...own].sort(
        (a, b) =>
          (LEVEL_RANK[b.level] ?? 0) - (LEVEL_RANK[a.level] ?? 0) || (a.time < b.time ? 1 : -1)
      )
      // 组图标色跟随组内最高级别：整组都是提示级时不该顶着红色图标
      const tone: MessageTone = sorted.some((i) => i.level === 'CRITICAL')
        ? 'danger'
        : sorted.some((i) => i.level === 'WARN')
          ? 'warning'
          : src.tone
      list.push({
        key: src.key,
        name: src.name,
        icon: src.icon,
        tone,
        items: sorted,
        newest: sorted.reduce((acc, i) => (i.time > acc ? i.time : acc), sorted[0].time),
        hasUnread: sorted.some((i) => i.unread),
        route: src.route,
        fullText: src.fullText
      })
    }
    return list.sort((a, b) => (a.newest < b.newest ? 1 : -1))
  })

  /**
   * 折叠态只需在"数据变了"时纠一次，不能在渲染时按 hasUnread 现算：
   * 现算会让「全部已读」之后整片收起（未读没了 → 默认收起），
   * 用户刚点完就看到列表消失，像是操作失败。
   *
   * 规则：
   *  - 首次出现的组：有未读展开，全已读收起；
   *  - 已存在的组出现了新未读：自动展开（除非用户自己收起过）；
   *  - 其余情况不动——"全部已读"不会改变当前展开态。
   */
  const syncCollapsed = (list: MessageItem[]) => {
    const next = { ...collapsed.value }
    for (const src of MESSAGE_SOURCES) {
      const own = list.filter((item) => item.source === src.key)
      if (!own.length) {
        continue
      }
      const hasUnread = own.some((item) => item.unread)
      if (!(src.key in next)) {
        next[src.key] = !hasUnread
      } else if (hasUnread && !manuallyCollapsed.value[src.key]) {
        next[src.key] = false
      }
    }
    collapsed.value = next
  }

  /** 用户没操作过时按未读兜底（正常流程里 syncCollapsed 已写入，这里只防初帧空档） */
  const isCollapsed = (group: MessageGroup) => collapsed.value[group.key] ?? !group.hasUnread

  const toggleGroup = (group: MessageGroup) => {
    const next = !isCollapsed(group)
    collapsed.value = { ...collapsed.value, [group.key]: next }
    manuallyCollapsed.value = { ...manuallyCollapsed.value, [group.key]: next }
    // 收起时把「已展开全部」也重置，下次展开回到"只露 2 条"的省空间状态
    if (next) {
      expanded.value = { ...expanded.value, [group.key]: false }
    }
  }

  const visibleItems = (group: MessageGroup) =>
    expanded.value[group.key] ? group.items : group.items.slice(0, ITEM_LIMIT)

  const restCount = (group: MessageGroup) => group.items.length - visibleItems(group).length

  const expand = (group: MessageGroup) => {
    expanded.value = { ...expanded.value, [group.key]: true }
  }

  /**
   * 时间文案。
   *
   * 持续型消息（有 since）显示"持续 3 小时"而不是"12 分钟前"——
   * 对没恢复的问题，用户关心的是挂了多久，不是上次刷新在多久前。
   */
  const timeText = (item: MessageItem) =>
    item.since ? `持续 ${durationText(item.since)}` : fromNowText(item.time)

  /** 超过 24 小时仍未恢复：时间片段标红，避免"挂了三天"混在一堆灰色小字里 */
  const isStale = (item: MessageItem) => (item.since ? isStaleAlert(item.since) : false)

  const primaryText = computed(() => groups.value[0]?.fullText ?? '查看全部')

  /** 各来源并行拉取，单个来源失败不影响其它来源 */
  const loadAll = async () => {
    loading.value = true
    try {
      const settled = await Promise.allSettled(MESSAGE_SOURCES.map((src) => src.loader()))
      const next: MessageItem[] = []
      settled.forEach((r) => {
        if (r.status === 'fulfilled') {
          next.push(...r.value)
        }
      })
      items.value = next
      syncCollapsed(next)
    } finally {
      loading.value = false
    }
  }

  const handleReadAll = async () => {
    if (!store.unread) {
      return
    }
    const targets = MESSAGE_SOURCES.filter((src) => src.markAllRead)
    try {
      await Promise.all(targets.map((src) => src.markAllRead!()))
      items.value = items.value.map((row) => ({ ...row, unread: false }))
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
   * 标记失败不阻断跳转，详情页里还能再标一次。
   */
  const openItem = async (item: MessageItem) => {
    const src = sourceOf(item.source)
    if (item.unread && src?.markRead) {
      try {
        await src.markRead(item)
        items.value = items.value.map((row) =>
          row.source === item.source && row.id === item.id ? { ...row, unread: false } : row
        )
        store.setUnread(store.unread - 1)
      } catch {
        // 忽略：跳转优先
      }
    }
    close()
    router.push({ path: src?.route ?? '/watch-status/alert-center', query: item.query })
  }

  const openAll = () => {
    const target = groups.value[0]?.route ?? '/watch-status/alert-center'
    close()
    router.push(target)
  }

  /** 齿轮：落到告警中心的「巡检参数」——消息从哪来、什么时候来，都在那里配 */
  const openSetting = () => {
    close()
    router.push({ path: '/watch-status/alert-center', query: { tab: 'setting' } })
  }

  // ---------- 动画 ----------
  const open = () => {
    visible.value = true
    loadAll()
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

  /** 展开时未读数有变化（SSE 推了新消息），把内容也刷一下 */
  watch(
    () => store.unread,
    (n, o) => {
      if (visible.value && n > o) {
        loadAll()
      }
    }
  )
</script>

<style lang="scss" scoped>
  @use './style';
</style>
