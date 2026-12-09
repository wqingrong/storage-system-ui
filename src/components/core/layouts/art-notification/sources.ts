import { fetchAlerts, markAllAlertsRead, markAlertsRead } from '@/api/alert-manager'
import { poolTypeText } from '@/utils/tools'
import type { MessageItem, MessageSource } from './types'

/**
 * 消息来源注册表。
 *
 * 面板只遍历这张表：每个来源各拉各的数据、各带自己的跳转与已读动作。
 * 新增来源时**只在这里加一条**，index.vue 与 style.scss 不需要改。
 *
 * 已接入：
 *   pool-alert  存储池告警（sys_alert）
 * 预留（数据源就绪后取消注释即可）：
 *   task        任务中心
 *   system      系统通知
 */

/** 16px 线性图标，颜色由父级 currentColor 控制 */
const ICON_ALERT = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>`

/**
 * 存储池告警。
 *
 * 取最近 20 条后**剔除已恢复（RESOLVED）**：恢复动作由恢复弹窗即时告知，
 * 留在面板里只会以"严重"色条展示一条已经好的问题，反而误导。
 * 已读的保留（弱化展示），这样"全部已读"之后列表不会整片消失。
 */
async function loadPoolAlerts(): Promise<MessageItem[]> {
  const res = await fetchAlerts({ page: 1, page_size: 20 })
  return (res?.records ?? [])
    .filter((rec) => rec.status !== 'RESOLVED')
    .map((rec) => {
      const meta: string[] = [poolTypeText(rec.pool_type)]
      // 卷级告警的标题里已经带了池名，但组内混排时仍需一个稳定的定位信息
      if (rec.pool_name) {
        meta.push(rec.pool_name)
      }
      return {
        id: rec.id,
        source: 'pool-alert',
        level: rec.level,
        title: rec.title,
        summary: rec.summary,
        meta,
        time: rec.last_seen_at || rec.create_at,
        since: rec.first_seen_at,
        unread: !rec.is_read,
        query: { id: rec.id }
      }
    })
}

export const MESSAGE_SOURCES: MessageSource[] = [
  {
    key: 'pool-alert',
    name: '存储池告警',
    icon: ICON_ALERT,
    tone: 'danger',
    route: '/watch-status/alert-center',
    fullText: '查看全部告警',
    loader: loadPoolAlerts,
    markRead: (item) => markAlertsRead([Number(item.id)]),
    markAllRead: () => markAllAlertsRead()
  }
]

/** 按 key 找来源，找不到返回 undefined（面板降级成"无跳转"） */
export function sourceOf(key: string): MessageSource | undefined {
  return MESSAGE_SOURCES.find((src) => src.key === key)
}
