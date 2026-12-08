import { useUserStore } from '@/store/modules/user'
import { SSEEvent } from '@/entity/sse'

// type SSEMessage = {
//   task_id: string
//   progress?: number
//   status?: string
//   message?: string
//   [key: string]: any
// }
type TaskCallback = (data: SSEEvent) => void

class SSEManager {
  private es: EventSource | null = null
  private listeners: Record<string, TaskCallback> = {}
  private baseUrl = ``
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private reconnectAttempts = 0
  private watchdogInstalled = false

  // 获取单例：每次调用都会用最新的 token 重建连接
  public init(): SSEManager {
    // 先关闭旧连接
    this.close()
    // 用当前 store 中的 token 创建新连接
    const userStore = useUserStore()
    const token = userStore.accessToken
    if (token) {
      this.createConnection(token)
    }
    return this
  }

  /**
   * 确保连接已存在，已连接（或正在连接）时不做任何事。
   *
   * init() 会 close()，而 close() 会清空全部 listeners。
   * 顶栏这类"重新挂载就会调用一次"的场景必须用这个方法：
   * 用 init() 会把文件删除、硬盘格式化等正在进行的任务订阅一起清掉。
   */
  public ensureInit(): SSEManager {
    if (this.es) {
      return this
    }
    return this.init()
  }

  // 创建连接
  private createConnection(accessToken: string): void {
    this.baseUrl = `/sse/sse?token=${accessToken}`
    const es = new EventSource(this.baseUrl)
    this.es = es

    // 连上就把重试计数清零。
    // 早期版本从不清零，重连 5 次用尽后永久放弃：后端重启一次、笔记本合盖几次，
    // 前端就再也收不到推送——后端每分钟都在推，页面上却一个弹窗都不出，
    // 看起来像"告警根本没有推给前端"。
    es.onopen = () => {
      this.reconnectAttempts = 0
    }

    es.onmessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data)
        console.log('sse接收消息>>', data)
        const task_id = data.task_id || data.event_id || data.event
        if (task_id && this.listeners[task_id]) {
          this.listeners[task_id](data)
        }
      } catch (err) {
        console.error('SSE 解析失败', err)
      }
    }

    es.onerror = () => {
      console.error('【SSE ERROR】异常触发')
      // 已被新连接顶替的旧连接，错误不能影响当前连接
      if (this.es !== es) return
      es.close()
      this.es = null
      this.scheduleReconnect()
    }
  }

  /** 重连：指数退避、不设总次数上限，后端重启或休眠恢复后必须能自愈 */
  private scheduleReconnect(): void {
    if (this.reconnectTimer) return
    const token = useUserStore().accessToken
    if (!token) {
      console.warn('SSE 重连取消：未登录（无 token）')
      return
    }
    this.reconnectAttempts++
    // 1s、2s、4s、8s、16s，之后固定 30s 一次，避免断网期间疯狂重试
    const delay = Math.min(30000, 1000 * 2 ** Math.min(this.reconnectAttempts - 1, 5))
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      const currentToken = useUserStore().accessToken
      if (currentToken) {
        this.createConnection(currentToken)
      }
    }, delay)
  }

  /**
   * 连接可用性兜底：页面重新可见、网络恢复时调用。
   *
   * 浏览器休眠、切后台、后端重启都可能让 EventSource 变成"看着还在、其实已死"，
   * 这种连接不会触发 onerror。这里直接重建，且**不能走 init()**——
   * init() 会 close() 并清空 listeners，告警弹窗等订阅会一并丢失。
   */
  public ensureAlive(): SSEManager {
    const token = useUserStore().accessToken
    if (!token) return this
    if (this.es && this.es.readyState !== EventSource.CLOSED) return this
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.reconnectAttempts = 0
    if (this.es) {
      this.es.close()
      this.es = null
    }
    this.createConnection(token)
    return this
  }

  /** 注册页面级兜底（只注册一次，重复调用无副作用） */
  public installWatchdog(): void {
    if (this.watchdogInstalled) return
    this.watchdogInstalled = true
    if (typeof window === 'undefined') return
    window.addEventListener('online', () => this.ensureAlive())
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.ensureAlive()
    })
  }

  // 订阅任务
  public subscribe(task_id: string, callback: TaskCallback): void {
    this.listeners[task_id] = callback
  }

  // 取消订阅
  public unsubscribe(task_id: string): void {
    delete this.listeners[task_id]
  }

  // 关闭连接
  public close(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.reconnectAttempts = 0
    this.es?.close()
    this.es = null
    this.listeners = {}
  }
}

// 全局单例
export const sse = new SSEManager()
