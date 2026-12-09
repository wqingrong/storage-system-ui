import type { AlertLevel } from '@/entity/alert'

/**
 * 消息面板的数据契约。
 *
 * 面板本身不认识"告警"——它只认识「来源（source）」与「条目（item）」。
 * 新增一类消息（任务中心、系统通知、证书到期…）只需要在 sources.ts 里注册一条，
 * 模板与样式一行都不用改。
 */

/** 来源基色：只在「组内没有更高危消息」时生效，避免同一条时间线里红黄蓝乱跳 */
export type MessageTone = 'danger' | 'warning' | 'primary' | 'info' | 'success'

/** 面板里的一条消息（已格式化到"可直接渲染"的程度） */
export interface MessageItem {
  /** 来源内唯一，模板里和 source 拼成 v-for 的 key */
  id: number | string
  /** 所属来源 key，必须能在 MESSAGE_SOURCES 里找到 */
  source: string
  level: AlertLevel
  title: string
  summary: string
  /** 元信息片段，渲染时用「·」连接（如 ['软 RAID', '存储池1']） */
  meta: string[]
  /** 排序与「多久之前」用，格式 YYYY-MM-DD HH:mm:ss */
  time: string
  /** 未读：唯一决定红点与组头小圆点的字段 */
  unread: boolean
  /**
   * 持续型消息的起点（告警传 first_seen_at）。
   * 有值时面板显示「持续 3 小时」而不是「12 分钟前」，
   * 因为持续中的问题，用户关心的是"挂了多久"，不是"上次刷新多久前"。
   */
  since?: string
  /** 点击后跳转带的查询参数（告警传 { id }，直接打开详情） */
  query?: Record<string, string | number>
}

/** 一个消息来源 */
export interface MessageSource {
  /** 稳定标识，也是 MessageItem.source 的取值 */
  key: string
  /** 组头显示名 */
  name: string
  /** 16px 线性图标，inline SVG 字符串（stroke=currentColor，颜色由面板控制） */
  icon: string
  /** 该来源的基色 */
  tone: MessageTone
  /** 「查看全部」跳转路径 */
  route: string
  /** 「查看全部」按钮文案，带来源语义（查看全部告警 / 查看全部任务） */
  fullText: string
  /** 拉取最近消息；抛错由面板吞掉并按"该来源暂无消息"处理 */
  loader: () => Promise<MessageItem[]>
  /** 单条标记已读，缺省表示该来源没有已读概念（如纯通知） */
  markRead?: (item: MessageItem) => Promise<unknown>
  /** 全部标记已读 */
  markAllRead?: () => Promise<unknown>
}
