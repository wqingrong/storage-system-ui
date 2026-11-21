declare namespace Http {
  /** 基础响应 */
  interface BaseResponse<T = unknown> {
    // 状态码
    code: number
    // 消息
    message: string
    show_tip: boolean
    // 数据
    data: T
  }
}
