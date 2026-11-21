type NfsPerm = 'ro' | 'rw'
type NfsSyncMode = 'sync' | 'async'
type NfsSquashMode = 'root_squash' | 'no_root_squash' | 'all_squash'

export class SysUser {
  user_name: string
  user_alias: string
  group_name: string
  group_alias: string
  uid: number
  gid: number

  constructor() {
    this.user_name = ''
    this.user_alias = ''
    this.group_name = ''
    this.group_alias = ''
    this.uid = 0
    this.gid = 0
  }
}

export class NFSShareFolderConfig {
  folder_path: string
  client_address: string
  perm: NfsPerm
  sync_mode: NfsSyncMode
  squash: NfsSquashMode
  no_subtree_check: boolean
  insecure: boolean
  squash_user: SysUser

  constructor() {
    this.folder_path = ''
    this.client_address = ''
    this.perm = 'ro'
    this.sync_mode = 'sync'
    this.squash = 'no_root_squash'
    this.no_subtree_check = false
    this.insecure = false
    this.squash_user = new SysUser()
  }
}
