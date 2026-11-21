/** 任务阶段 */
export enum TaskPhase {
  /** 任务受理 */
  Init = 'init',
  /** 扫描文件系统 */
  Scanning = 'scanning',
  /** 扫描完成 */
  Scanned = 'scanned',
  /** 执行删除 */
  Deleting = 'deleting',
  /** 删除成功 */
  Completed = 'completed',
  /** 取消删除 */
  Canceled = 'canceled',
  /** 删除失败 */
  Failed = 'failed'
}

// 事件类型
export enum Event {
  'DeleteEvent' = 'deleteEvent'
}

// ======================== 删除任务 SSE 事件结构 ========================

/** 删除任务的统一 SSE 事件信封，前端根据 phase 字段分发渲染 */
export interface SSEEvent {
  event: Event
  event_id: string
  status: TaskPhase // 对应事件的发展阶段
  time: string
  data: any
}

/** 任务启动 */
export interface InitPayload {
  path_list: string[]
  message: string
}

/** 扫描进度（遍历中逐文件推送，已做节流） */
export interface ScanProgressPayload {
  current_path: string
  files_found: number
  dirs_found: number
  bytes_found: number
}

/** 扫描完成汇总 */
export interface ScannedPayload {
  path_list: string[]
  total_files: number
  total_dirs: number
  total_size: number
  total_size_human: string
}

/** 删除进度 */
export interface DeletingPayload {
  current_path: string
  deleted_count: number
  failed_count: number
  total_count: number
  progress_pct: number
}

/** 最终结果（completed / canceled / failed 共用） */
export interface TaskResultPayload {
  phase: TaskPhase
  message: string
  deleted_files: number
  deleted_dirs: number
  failed_count: number
  start_time: string
  end_time: string
}

/** 所有 payload 的联合类型 */
export type TaskPayload =
  | InitPayload
  | ScanProgressPayload
  | ScannedPayload
  | DeletingPayload
  | TaskResultPayload

/** 单阶段记录（用于前端追踪任务进度） */
export interface PhaseRecord {
  phase: TaskPhase
  payload: TaskPayload
  timestamp: string
}
