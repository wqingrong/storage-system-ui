import { defineStore } from 'pinia'
import { ElNotification } from 'element-plus'
import { fetchAlertUnreadCount } from '@/api/alert-manager'
import type { AlertLevel } from '@/entity/alert'
import { ALERT_LEVEL_META } from '@/entity/alert'
import { sse } from '@/utils/sse'

/**
 * 存储池告警的全局状态。
 *
 * 只放"全应用都需要的那一份数据"——未读数。列表、详情等页面级数据
 * 由各页面自己拉，不进 store，避免页面切走后还挂着一份可能过期的数据。
 *
 * 未读数有两条更新路径，缺一不可：
 *  1. 主动拉一次（进入页面 / 重连后补），保证角标不会停在旧值上；
 *  2. SSE 实时推送，巡检检出告警时立刻 +1，不用等轮询。
 */
export const useAlertStore = defineStore('alert', {
  state: () => ({
    /** 未读告警条数，顶栏角标用 */
    unread: 0,
    /** 最近一次拉取的时间戳，用来避免同一秒内重复请求 */
    lastFetchAt: 0
  }),

  actions: {
    /** 直接设置未读数（SSE 推送过来时用，省一次请求） */
    setUnread(count: number) {
      this.unread = Math.max(0, Number(count) || 0)
      this.lastFetchAt = Date.now()
    },

    /** 主动拉未读数，失败时保持原值（角标错误不影响主流程） */
    async refreshUnread(force = false) {
      if (!force && Date.now() - this.lastFetchAt < 1000) {
        return
      }
      try {
        const res = await fetchAlertUnreadCount()
        this.setUnread(res?.count ?? 0)
      } catch {
        // http 层已提示，这里静默，避免顶栏刷屏
      }
    },

    /**
     * 绑定 SSE 实时推送。
     *
     * 用 ensureAlive 而不是 init：顶栏重建时会再调一次，
     * 用 init 会关掉旧连接并清空所有订阅（文件删除等任务的进度就断了）。
     * 连接还活着就什么都不做；已经死掉（休眠/后端重启）则原地重建。
     */
    bindSse() {
      sse.ensureAlive().installWatchdog()

      // 新告警：巡检检出后即时推送，携带最新未读数
      sse.subscribe('storage-alert', (data: any) => {
        const payload = data?.data ?? {}
        if (payload.unread !== undefined) {
          this.setUnread(payload.unread)
        } else {
          // 推送里没带未读数（例如恢复消息）时兜底拉一次
          this.refreshUnread(true)
        }
        notifyNewAlert(payload)
      })

      // 未读数同步：SSE 建立连接时后端推一次，前端角标立即对齐
      sse.subscribe('storage-unread', (data: any) => {
        const count = data?.data?.count
        if (count !== undefined) {
          this.setUnread(count)
        }
      })

      this.refreshUnread(true)
    },

    /** 退出登录 / 断连时清空，避免下一个账号看到上一个账号的角标 */
    reset() {
      this.unread = 0
      this.lastFetchAt = 0
    }
  }
})

/**
 * 推送的桌面提醒。
 *
 * 两类消息走不同分支：
 *  - 恢复通知（kind=recovery）：代表风险解除，是最该被看见的一条，
 *    虽然级别是 INFO 也必须弹，且用成功样式；
 *  - 异常告警：按级别弹窗，样式与停留时间递减。提示类现在也弹——
 *    后端已把它的重提醒压到"一天一次"，一天一条不构成干扰，
 *    而它承载的是"重建完成""同步结束"这类用户确实想知道的结果；
 *    关闭（OFF）的事件不会推送，到不了这里。
 */
function notifyNewAlert(payload: Record<string, any>) {
  if (payload.kind === 'recovery') {
    ElNotification({
      title: String(payload.title ?? '存储池已恢复健康'),
      message: String(payload.summary ?? ''),
      type: 'success',
      // 恢复消息给足阅读时间：摘要里带着"哪几条告警被关闭、坏了多久"
      duration: 10000,
      position: 'bottom-right',
      customClass: 'alert-push-notification is-recovery'
    })
    return
  }

  const level = String(payload.level ?? '') as AlertLevel
  if (level !== 'INFO' && level !== 'WARN' && level !== 'CRITICAL') {
    return
  }
  const meta = ALERT_LEVEL_META[level]
  // 后端每次重提醒都会推一条，并带上 notify_count / reminder。
  // 标题里标出"第 N 次提醒"，用户才能区分"新问题"和"老问题又响了一次"，
  // 也才能确认持续中的告警确实每次都在往前端推。
  const times = Number(payload.notify_count || 0)
  // 手动巡检触发的全量重推：区别于自动重提醒，标题直接标出来，
  // 用户点一次「立即巡检」就能连着看到当前所有异常。
  const suffix =
    payload.manual === true
      ? ' · 手动巡检'
      : payload.reminder === true && times > 1
        ? ` · 第 ${times} 次提醒`
        : ''
  ElNotification({
    // 标题带级别前缀，弹窗被其他通知淹没时也能一眼看出严重程度
    title: `[${meta.label}] ${String(payload.title ?? '存储池告警')}${suffix}`,
    message: String(payload.summary ?? ''),
    type: level === 'CRITICAL' ? 'error' : level === 'WARN' ? 'warning' : 'info',
    // 级别越低停留越短：提示类不值得挡住页面，严重告警给足 15 秒但不无限挂着
    duration: level === 'CRITICAL' ? 15000 : level === 'WARN' ? 8000 : 5000,
    position: 'bottom-right',
    customClass: 'alert-push-notification'
  })
}
