<template>
  <div class="ecommerce">
    <!-- 顶部状态条：先回答「现在有没有问题、还剩多少空间」，再往下看明细 -->
    <ElRow :gutter="20">
      <ElCol :sm="24" :md="24" :lg="24">
        <HealthStatus />
      </ElCol>
    </ElRow>

    <!--
      概览卡（阵列/硬盘/存储池/存储卷计数）与版本信息卡暂时不展示：
      运行时长已并入「系统状态」，规模数据在下方存储池面板顶部已有汇总。
      组件代码保留在 modules/ 下，恢复时取消上面注释的 import 与本段注释即可。

      <ElRow :gutter="20">
        <ElCol :sm="24" :md="24" :lg="12">
          <GeneralView />
        </ElCol>
        <ElCol :sm="24" :md="24" :lg="12">
          <VersionInfo />
        </ElCol>
      </ElRow>
    -->

    <ElRow :gutter="20">
      <ElCol :sm="24" :md="24" :lg="24">
        <PoolView />
      </ElCol>
    </ElRow>
  </div>
</template>

<script setup lang="ts">
  import HealthStatus from './modules/health-status.vue'
  import PoolView from './modules/pool-view/index.vue'
  // 暂时下线的卡片，代码保留
  // import GeneralView from './modules/general-view .vue'
  // import VersionInfo from './modules/version-info.vue'

  defineOptions({ name: 'BasicEcommerce' })
</script>

<style lang="scss" scoped>
  @use './style';
</style>
