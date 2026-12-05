import { AppRouteRecord } from '@/types/router'

export const watchStatusRoutes: AppRouteRecord = {
  name: 'WatchStatus',
  path: '/watch-status',
  component: '/index/index',
  meta: {
    title: '监控状态',
    icon: '&#xe812;',
    roles: ['R_SUPER', 'R_ADMIN']
  },
  children: [
    {
      // 告警中心放在监控状态第一位：异常首先看这里，再往下才是性能类监控
      path: 'alert-center',
      name: 'AlertCenter',
      component: '/storage-system/alert-center',
      meta: {
        title: '告警中心',
        keepAlive: false
      }
    },
    {
      //  全部的监控状态
      path: 'watch-network',
      name: 'WatchNetwork',
      component: '/storage-system/watch-status/watch-network',
      meta: {
        title: '网络监控',
        keepAlive: false,
        fixedTab: true
      }
    },
    {
      path: 'watch-disk',
      name: 'WatchDisk',
      component: '/storage-system/watch-status/watch-disk',
      meta: {
        title: '硬盘监控',
        keepAlive: false
      }
    },
    // {
    //   path: 'watch-storagePool',
    //   name: 'WatchStoragePool',
    //   component: '/storage-system/watch-status/ecommerce',
    //   meta: {
    //     title: '存储池监控',
    //     keepAlive: false
    //   }
    // },
    {
      path: 'watch-process',
      name: 'watchProcess',
      component: '/storage-system/watch-status/watch-progress',
      meta: {
        title: '进程/端口监控',
        keepAlive: false
      }
    },
    {
      path: 'watch-CPU-memory',
      name: 'watchCPU',
      component: '/storage-system/watch-status/cpu-memory-monitor',
      meta: {
        title: 'CPU/内存监控',
        keepAlive: false
      }
    },
    {
      // 历史监控曲线独立成页：回看要拉几千个点，塞进状态页会拖慢首屏
      // 页内按维度切换（CPU / 内存 / 网络 / 存储池空间 / 磁盘 IO）
      path: 'monitor-history',
      name: 'MonitorHistory',
      component: '/storage-system/watch-status/monitor-history',
      meta: {
        title: '历史监控曲线',
        keepAlive: false
      }
    },
    {
      path: 'monitor-setting',
      name: 'MonitorSetting',
      component: '/storage-system/watch-status/monitor-setting',
      meta: {
        title: '监控设置',
        keepAlive: false
      }
    }
  ]
}
