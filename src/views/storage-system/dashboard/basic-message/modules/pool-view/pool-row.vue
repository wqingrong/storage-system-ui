<template>
  <article class="pool-row" :class="[`lv-${pool.status.level}`, { 'is-open': open }]">
    <!-- 主行：左侧标识、容量、关键属性、右侧计数与操作，全部压在一行内 -->
    <div
      class="pr-main"
      role="button"
      tabindex="0"
      :aria-expanded="open"
      @click="open = !open"
      @keydown.enter.prevent="open = !open"
      @keydown.space.prevent="open = !open"
    >
      <div class="pr-id">
        <span class="pr-dot"></span>
        <div class="pr-id-body">
          <div class="pr-name-line">
            <span class="pr-name" :title="pool.name">{{ pool.name }}</span>
            <span class="pr-status" :class="pool.status.level">{{ pool.status.text }}</span>
            <!-- 并列维度（如容量水位）：主状态只表达最严重的问题，容量单独挂一枚标记 -->
            <span v-if="pool.status.tag" class="pr-tag" :class="pool.status.tag.level">
              {{ pool.status.tag.text }}
            </span>
          </div>
          <p class="pr-sub" :title="pool.subtitle">{{ pool.subtitle }}</p>
        </div>
      </div>

      <div class="pr-cap">
        <div class="pr-cap-line">
          <span class="pr-ratio" :style="{ color: barColor }"
            >{{ pool.capacity.ratio }}<i>%</i></span
          >
          <span class="pr-cap-text">
            已用 <b>{{ pool.capacity.used }}</b> / {{ pool.capacity.total }}
          </span>
        </div>
        <!-- 双段条：实色=已使用，浅色=已分配但还没写数据，底色=未分配 -->
        <div class="pr-bar" :class="{ 'is-seg': allocSegment > 0 }">
          <span :style="{ width: `${pool.capacity.ratio}%`, background: barColor }"></span>
          <span
            v-if="allocSegment > 0"
            class="pr-bar-alloc"
            :style="{ width: `${allocSegment}%`, background: barColor }"
          ></span>
        </div>
        <!-- LVM 专有：把"切出去多少"和"用掉多少"分开摆，避免分配率高就被当成写满 -->
        <p v-if="pool.capacity.allocated" class="pr-alloc">
          <span
            >已分配 <b>{{ pool.capacity.allocated }}</b></span
          >
          <span
            >未分配 <b>{{ pool.capacity.free }}</b></span
          >
          <span v-if="unmountedNote" class="pr-alloc-note">{{ unmountedNote }}</span>
          <span v-else-if="pool.capacity.allocTight" class="pr-alloc-note">可分配空间不足</span>
        </p>
        <!-- 重建 / 扫描进行中时才出现，不额外占一行高度 -->
        <div v-if="pool.progress" class="pr-run">
          <span class="pr-run-label">{{ pool.progress.label }}</span>
          <div class="pr-bar thin">
            <span :style="{ width: `${pool.progress.percent}%` }"></span>
          </div>
          <span class="pr-run-pct">{{ pool.progress.percent }}%</span>
        </div>
      </div>

      <div class="pr-meta">
        <span v-for="item in pool.meta" :key="item.label" class="pr-meta-item">
          <i>{{ item.label }}</i>
          <b :class="item.tone ? `tone-${item.tone}` : ''" :title="item.value">{{ item.value }}</b>
        </span>
      </div>

      <div class="pr-side">
        <ElButton link type="primary" class="pr-link" @click.stop="emit('detail', pool)">
          详情
        </ElButton>
        <span class="pr-vols" :class="{ 'is-empty': !pool.volumes.length }">
          {{
            pool.volumes.length
              ? `${pool.volumes.length} 个${pool.volumeLabel}`
              : `无${pool.volumeLabel}`
          }}
        </span>
        <ElIcon class="pr-chevron"><ArrowDown /></ElIcon>
      </div>
    </div>

    <!-- 告警常驻可见：折叠状态下也要能一眼看出问题 -->
    <ul v-if="visibleAlerts.length" class="pr-alerts">
      <li
        v-for="(alert, index) in visibleAlerts"
        :key="index"
        :class="alert.level"
        :title="alert.text"
      >
        <ElIcon><WarningFilled /></ElIcon>
        <span>{{ alert.text }}</span>
      </li>
      <li v-if="hiddenAlertCount" class="more" :title="restAlertsText">
        +{{ hiddenAlertCount }}
      </li>
    </ul>

    <!-- 数据卷：折叠时高度归零，展开后在该行下方显示 -->
    <div class="pr-vols-wrap">
      <div class="pr-vols-inner">
        <div class="vol-table">
          <div class="vol-tr vol-th">
            <span>{{ pool.volumeLabel }}</span>
            <span>容量（已用 / 共）</span>
            <span>使用率</span>
            <span>信息</span>
          </div>
          <div v-for="volume in pool.volumes" :key="volume.name" class="vol-tr">
            <span class="vol-name" :title="volume.name">
              <span class="vol-name-text">{{ volume.name }}</span>
            </span>
            <span class="vol-cap">{{ volume.capacity }}</span>
            <span class="vol-usage">
              <span class="pr-bar mini">
                <span
                  :style="{ width: `${volume.ratio}%`, background: ratioColor(volume.ratio) }"
                ></span>
              </span>
              <em>{{ volume.ratio }}%</em>
            </span>
            <span class="vol-detail" :title="volume.detail">
              <span class="vol-detail-text">{{ volume.detail }}</span>
              <i v-if="volume.mountAlert" class="vol-flag">{{ volume.mountAlert }}</i>
            </span>
          </div>
          <p v-if="!pool.volumes.length" class="vol-empty">暂无{{ pool.volumeLabel }}</p>
        </div>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { ArrowDown, WarningFilled } from '@element-plus/icons-vue'
  import { ratioColor } from './adapter'
  import type { PoolVM } from './types'

  const props = defineProps<{ pool: PoolVM }>()
  const emit = defineEmits<{ detail: [pool: PoolVM] }>()

  /** 展开状态交给父组件管理，便于分组头统一展开 / 收起 */
  const open = defineModel<boolean>('open', { default: false })

  /** 主行只留两条告警，其余折叠成 +N，避免行高被问题列表撑开 */
  const MAX_ALERTS = 2

  const visibleAlerts = computed(() => props.pool.alerts.slice(0, MAX_ALERTS))
  const hiddenAlertCount = computed(() => Math.max(0, props.pool.alerts.length - MAX_ALERTS))
  const restAlertsText = computed(() =>
    props.pool.alerts
      .slice(MAX_ALERTS)
      .map((alert) => alert.text)
      .join('；')
  )
  const barColor = computed(() => ratioColor(props.pool.capacity.ratio))

  /** 已分配但未写数据的那一段：已分配占比减去已使用占比 */
  const allocSegment = computed(() => {
    const alloc = props.pool.capacity.allocRatio ?? 0
    return Math.max(0, alloc - props.pool.capacity.ratio)
  })

  /**
   * 已用只统计已挂载的存储空间（未挂载拿不到 df），
   * 有这种情况就明确写出来，避免用户以为数字算漏了。
   */
  const unmountedNote = computed(() => {
    const count = props.pool.capacity.unmounted ?? 0
    return count ? `已用不含 ${count} 个未挂载空间` : ''
  })
</script>

<style scoped>
  .pool-row {
    --lv-color: #909399;
    /* 横线进度条统一厚度（容量 / 扫描进度 / 卷内迷你条共用） */
    --bar-h: 8px;
    position: relative;
    background: var(--el-bg-color);
  }

  .lv-ok {
    --lv-color: #4caf50;
  }
  .lv-warn {
    --lv-color: #e6a23c;
  }
  .lv-error {
    --lv-color: #f56c6c;
  }
  .lv-idle {
    --lv-color: #909399;
  }

  /* ===== 主行 ===== */
  .pr-main {
    display: grid;
    grid-template-columns: minmax(168px, 0.9fr) minmax(200px, 268px) minmax(0, 1.5fr) auto;
    gap: 18px;
    align-items: center;
    padding: 9px 14px;
    cursor: pointer;
    outline: none;
    transition: background 0.15s;
  }

  .pr-main:hover,
  .pr-main:focus-visible,
  .is-open .pr-main {
    background: var(--el-fill-color-lighter);
  }

  .pr-main:focus-visible {
    box-shadow: inset 0 0 0 1px var(--el-color-primary-light-5);
  }

  /* 左侧：状态点 + 名称 + 副标题 */
  .pr-id {
    display: flex;
    gap: 9px;
    align-items: flex-start;
    min-width: 0;
  }

  .pr-dot {
    flex-shrink: 0;
    width: 8px;
    height: 8px;
    margin-top: 6px;
    background: var(--lv-color);
    border-radius: 50%;
  }

  .lv-warn .pr-dot,
  .lv-error .pr-dot {
    animation: pool-breathe 2s ease-in-out infinite;
  }

  @keyframes pool-breathe {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.45;
    }
  }

  .pr-id-body {
    min-width: 0;
  }

  .pr-name-line {
    display: flex;
    gap: 8px;
    align-items: center;
    min-width: 0;
  }

  .pr-name {
    overflow: hidden;
    font-size: 14px;
    font-weight: 600;
    line-height: 20px;
    color: var(--el-text-color-primary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pr-status {
    flex-shrink: 0;
    padding: 0 7px;
    font-size: 11px;
    font-weight: 500;
    line-height: 17px;
    border-radius: 999px;
  }

  .pr-status.ok {
    color: #3d9b43;
    background: rgb(76 175 80 / 12%);
  }
  .pr-status.warn {
    color: #b9761a;
    background: rgb(230 162 60 / 14%);
  }
  .pr-status.error {
    color: #d94444;
    background: rgb(245 108 108 / 14%);
  }
  .pr-status.idle {
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-light);
  }

  /* 并列标记：描边样式，与实心主状态区分层级，避免两个胶囊抢注意力 */
  .pr-tag {
    flex-shrink: 0;
    padding: 0 6px;
    font-size: 11px;
    font-weight: 500;
    line-height: 15px;
    border: 1px solid;
    border-radius: 999px;
  }

  .pr-tag.warn {
    color: #b9761a;
    border-color: rgb(230 162 60 / 55%);
    background: rgb(230 162 60 / 8%);
  }

  .pr-tag.error {
    color: #d94444;
    border-color: rgb(245 108 108 / 55%);
    background: rgb(245 108 108 / 8%);
  }

  .pr-sub {
    margin: 1px 0 0;
    overflow: hidden;
    font-size: 11px;
    line-height: 16px;
    color: var(--el-text-color-secondary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* 中部：容量 */
  .pr-cap {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  .pr-cap-line {
    display: flex;
    gap: 8px;
    align-items: baseline;
    min-width: 0;
  }

  .pr-ratio {
    flex-shrink: 0;
    font-size: 24px;
    font-weight: 700;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .pr-ratio i {
    margin-left: 1px;
    font-size: 13px;
    font-style: normal;
    font-weight: 500;
  }

  .pr-cap-text {
    overflow: hidden;
    font-size: 12.5px;
    color: var(--el-text-color-secondary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pr-cap-text b {
    font-weight: 600;
    color: var(--el-text-color-regular);
  }

  /*
    已分配 / 未分配这一行只在 LVM 出现：总计那一行已经说了"用掉多少"，
    这里补的是"切出去多少、还剩多少能切"，全是灰字，不参与任何告警配色。
  */
  .pr-alloc {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    overflow: hidden;
    font-size: 11.5px;
    line-height: 1.4;
    color: var(--el-text-color-secondary);
    white-space: nowrap;
  }

  .pr-alloc b {
    font-weight: 600;
    color: var(--el-text-color-regular);
  }

  .pr-alloc-note {
    color: var(--el-text-color-placeholder);
  }

  /*
    仪表盘所有横线进度条统一 8px。
    走变量而不是三处各写一遍：容量条、重建/扫描进度条、卷内迷你条，
    改厚度只动 --bar-h 一处，圆角跟着取一半，保证始终是胶囊端。
  */
  .pr-bar {
    height: var(--bar-h);
    overflow: hidden;
    background: var(--el-fill-color-light);
    border-radius: calc(var(--bar-h) / 2);
  }

  .pr-bar > span {
    display: block;
    height: 100%;
    background: #4caf50;
    border-radius: calc(var(--bar-h) / 2);
    transition: width 0.4s ease;
  }

  /*
    双段条（仅 LVM）：实色段 + 已分配未用段并排。
    容器本身已 overflow:hidden + 胶囊圆角，两段用方角拼起来，末端由容器裁成圆角，
    比给每段单独上圆角更干净（否则两段中间会出现两个半圆缺口）。
  */
  .pr-bar.is-seg {
    display: flex;
  }

  .pr-bar.is-seg > span {
    flex: none;
    border-radius: 0;
  }

  .pr-bar-alloc {
    opacity: 0.22;
  }

  .pr-bar.thin {
    height: var(--bar-h);
  }

  .pr-bar.mini {
    flex: 1;
    height: var(--bar-h);
  }

  /* 重建 / 扫描进度，跟在容量条下方 */
  .pr-run {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .pr-run-label {
    flex-shrink: 0;
    font-size: 11px;
    color: var(--el-color-primary);
  }

  .pr-run .pr-bar {
    flex: 1;
  }

  .pr-run .pr-bar > span {
    background: #409eff;
  }

  .pr-run-pct {
    flex-shrink: 0;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-secondary);
  }

  /* 属性：一行内以「标签 值」竖线分隔，不换行时最省高度 */
  .pr-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    align-items: center;
    min-width: 0;
  }

  .pr-meta-item {
    display: inline-flex;
    gap: 5px;
    align-items: baseline;
    min-width: 0;
    white-space: nowrap;
  }

  .pr-meta-item + .pr-meta-item {
    position: relative;
  }

  .pr-meta-item + .pr-meta-item::before {
    position: absolute;
    top: 50%;
    left: -7px;
    width: 1px;
    height: 10px;
    content: '';
    background: var(--el-border-color);
    transform: translateY(-50%);
  }

  .pr-meta-item i {
    font-size: 11px;
    font-style: normal;
    color: var(--el-text-color-secondary);
  }

  .pr-meta-item b {
    overflow: hidden;
    max-width: 190px;
    font-size: 12px;
    font-weight: 500;
    color: var(--el-text-color-regular);
    text-overflow: ellipsis;
  }

  .tone-warn {
    color: #b9761a !important;
  }
  .tone-error {
    color: #d94444 !important;
  }

  /* 右侧：详情 + 卷计数 + 折叠箭头 */
  .pr-side {
    display: flex;
    gap: 10px;
    align-items: center;
    justify-content: flex-end;
  }

  .pr-link {
    flex-shrink: 0;
    padding: 0;
    font-size: 12px;
  }

  .pr-vols {
    flex-shrink: 0;
    font-size: 11px;
    color: var(--el-text-color-regular);
    font-variant-numeric: tabular-nums;
  }

  .pr-vols.is-empty {
    color: var(--el-text-color-placeholder);
  }

  .pr-chevron {
    flex-shrink: 0;
    font-size: 13px;
    color: var(--el-text-color-secondary);
    transition: transform 0.2s;
  }

  .is-open .pr-chevron {
    transform: rotate(180deg);
  }

  /* ===== 告警 ===== */
  .pr-alerts {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 0 14px 8px 31px;
    margin: 0;
    list-style: none;
  }

  .pr-alerts li {
    display: inline-flex;
    gap: 4px;
    align-items: center;
    max-width: 100%;
    padding: 1px 7px;
    overflow: hidden;
    font-size: 11px;
    line-height: 17px;
    white-space: nowrap;
    border-radius: 4px;
  }

  .pr-alerts li .el-icon {
    flex-shrink: 0;
    font-size: 12px;
  }

  .pr-alerts li span {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pr-alerts li.warn {
    color: #b9761a;
    background: rgb(230 162 60 / 12%);
  }

  .pr-alerts li.error {
    color: #d94444;
    background: rgb(245 108 108 / 12%);
  }

  .pr-alerts li.idle {
    color: var(--el-text-color-regular);
    background: var(--el-fill-color-light);
  }

  .pr-alerts li.more {
    color: var(--el-text-color-secondary);
    cursor: help;
    background: var(--el-fill-color-light);
  }

  /* ===== 数据卷（折叠区） ===== */
  .pr-vols-wrap {
    display: grid;
    grid-template-rows: 0fr;
    transition: grid-template-rows 0.22s ease;
  }

  .is-open .pr-vols-wrap {
    grid-template-rows: 1fr;
  }

  .pr-vols-inner {
    min-height: 0;
    overflow: hidden;
  }

  .vol-table {
    max-height: 264px;
    padding: 4px 14px 8px 31px;
    overflow-y: auto;
    background: var(--el-fill-color-lighter);
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .vol-tr {
    display: grid;
    grid-template-columns: minmax(140px, 1.4fr) 136px 148px minmax(0, 1.3fr);
    gap: 12px;
    align-items: center;
    padding: 7px 0;
    font-size: 12.5px;
    color: var(--el-text-color-regular);
  }

  .vol-tr + .vol-tr {
    border-top: 1px dashed var(--el-border-color-lighter);
  }

  .vol-th {
    position: sticky;
    top: -4px;
    z-index: 1;
    padding: 6px 0 6px;
    font-size: 11.5px;
    font-weight: 500;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-lighter);
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .vol-name {
    display: flex;
    gap: 7px;
    align-items: center;
    overflow: hidden;
    min-width: 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);

    /* 加一枚小方块做行首标记：左侧名目多时，眼睛能顺着这一列往下扫 */
    &::before {
      flex-shrink: 0;
      width: 3px;
      height: 12px;
      content: '';
      background: var(--lv-color);
      border-radius: 1px;
      opacity: 0.7;
    }
  }

  /* 名字可能很长，截断要落在一层 span 上，否则 ::before 会被一起吃掉 */
  .vol-name-text {
    overflow: hidden;
    min-width: 0;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .vol-cap {
    overflow: hidden;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
    /* 容量是「已用 / 共」，后端长度不固定，长串时截断而不是顶到下一列 */
    font-variant-numeric: tabular-nums;
  }

  .vol-usage {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .vol-usage em {
    flex-shrink: 0;
    width: 38px;
    font-size: 11px;
    font-style: normal;
    text-align: right;
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-secondary);
  }

  .vol-detail {
    display: flex;
    gap: 6px;
    align-items: center;
    min-width: 0;
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }

  .vol-detail-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .vol-flag {
    flex-shrink: 0;
    padding: 0 4px;
    font-size: 10px;
    font-style: normal;
    line-height: 15px;
    color: #b9761a;
    white-space: nowrap;
    background: rgb(230 162 60 / 14%);
    border-radius: 3px;
  }

  .vol-empty {
    padding: 10px 0 8px;
    margin: 0;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  /* ===== 窄屏 ===== */
  @media (width <= 1024px) {
    .pr-main {
      grid-template-areas:
        'id side'
        'cap cap'
        'meta meta';
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 8px 12px;
      padding: 10px 12px;
    }

    .pr-id {
      grid-area: id;
    }
    .pr-cap {
      grid-area: cap;
    }
    .pr-meta {
      grid-area: meta;
    }
    .pr-side {
      grid-area: side;
    }

    .vol-table {
      padding-left: 12px;
    }

    .vol-tr {
      grid-template-columns: minmax(120px, 1.4fr) 120px 130px;
    }

    .vol-tr > :last-child {
      display: none;
    }
  }

  @media (width <= 640px) {
    .vol-tr {
      grid-template-columns: minmax(100px, 1.4fr) 1fr;
    }

    .vol-cap {
      display: none;
    }
  }
</style>
