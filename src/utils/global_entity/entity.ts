// SSE 事件信封（文件删除任务、存储池告警等实时推送共用）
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
