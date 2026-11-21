// 系统通知的对象
export class SysNotify {
  // 通知主键ID
  id: number
  // 接收用户UID
  receiver_uid: number
  // 所属模块 user/file/storage/system
  module: string
  // 消息类型
  notify_type: number
  // 消息优先级
  priority: number
  // 消息标题
  title: string
  // 消息内容
  content: string
  // 是否已读 0未读 1已读
  is_read: number
  // 消息产生时间
  notify_time: string
  // 读取时间，可为空
  read_time?: string
  // 扩展JSON参数
  extra_data?: string
  // 发送人UID，系统消息为null/0
  creator_uid?: number
  // 软删除 0正常 1删除
  del_flag: number
  // 记录创建时间
  create_at: string
  // 记录更新时间
  update_at: string

  constructor(data?: Partial<SysNotify>) {
    this.id = data?.id ?? 0
    this.receiver_uid = data?.receiver_uid ?? 0
    this.module = data?.module ?? ''
    this.notify_type = data?.notify_type ?? 0
    this.priority = data?.priority ?? 0
    this.title = data?.title ?? ''
    this.content = data?.content ?? ''
    this.is_read = data?.is_read ?? 0
    this.notify_time = data?.notify_time ?? ''
    this.read_time = data?.read_time
    this.extra_data = data?.extra_data
    this.creator_uid = data?.creator_uid
    this.del_flag = data?.del_flag ?? 0
    this.create_at = data?.create_at ?? ''
    this.update_at = data?.update_at ?? ''
  }
}

export class SSEEvent {
  event: string
  time: string
  status: string
  data: any
  constructor(data?: Partial<SSEEvent>) {
    this.event = data?.event ?? ''
    this.time = data?.time ?? ''
    this.status = data?.status ?? ''
    this.data = data?.data ?? {}
  }

  public clear() {
    this.event = ''
    this.time = ''
    this.status = ''
    this.data = null
  }
}

export type NoticeType = 'warning' | 'error' | 'success' | 'notice' | 'unknown'

export interface FileUserInfo {
  user_name: string
  uid: number
  user_alias: string
  user_email: string
  group_name: string
  gid: number
  group_alias: string
}

// 文件属性信息
export interface FileAttribute {
  name: string
  path: string
  permission: string
  modify_time: string
  is_dir: boolean
  total_bytes: number
  total_dirs: number
  total_files: number
  user_info?: FileUserInfo
}
