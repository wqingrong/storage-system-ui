// 端口监控的实体定义。
//
// 数据来自主服务 `GET /monitor/getSystemPorts`，底层是一次 `ss -tunapH`：
//   netid state recv-q send-q local peer process
// 后端已经把状态归一成两种（LISTEN / ESTABLISHED），并把 IPv6 地址的方括号去掉；
// 前端的「监听 / 已连接」两个筛选直接按 state 过滤，不需要再解析地址。

/** 协议族：any 是双栈通配（ss 显示成 *:port，v6only=0） */
export type PortFamily = 'ipv4' | 'ipv6' | 'any'

/** 归一化后的套接字状态 */
export type PortState = 'LISTEN' | 'ESTABLISHED'

/** 一条端口占用记录 */
export interface PortRecord {
  /** tcp / udp */
  proto: string
  family: PortFamily
  state: PortState
  /** 本地地址，通配时为 0.0.0.0 / :: / * */
  local_addr: string
  local_port: string
  /** 远端地址，监听态为空 */
  peer_addr: string
  /** 取不到属主时为空 */
  pid: string
  /** 进程名 */
  process: string
  /** 所属 systemd 服务，取不到时为空 */
  service: string
}

/** 端口列表响应 */
export interface PortView {
  records: PortRecord[]
  /** 后端解析出的总条数（可能大于 records.length） */
  total: number
  /** 监听态条数 */
  listening: number
  /** 已建立连接条数 */
  established: number
  /** 是否因上限被截断 */
  truncated: boolean
  current_time: string
}

/** 顶部筛选：全部 / 监听 / 已连接 */
export type PortStateFilter = 'all' | 'listen' | 'established'
