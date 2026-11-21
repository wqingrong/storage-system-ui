// 仪表盘的实体类变量数据结构
export type BuildType = 'release' | 'beta' | 'dev'

export interface VersionView {
  /** 语义化版本 主.次.补丁，升级比对核心 */
  version: string
  /** 产品名称 */
  product_name: string
  /** 硬件型号，升级时用来做固件兼容性校验 */
  product_model: string
  /** 序列号,唯一表示 */
  serial: string
  /** 版本别名，给人看 */
  version_alias: string
  /** 构建类型 */
  build_type: BuildType
  /** 编译时间 */
  build_time: string
}
