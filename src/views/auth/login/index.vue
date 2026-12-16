<template>
  <div
    class="login"
    :class="{ 'is-portal': portalStore.hasBackground }"
    :style="portalStore.backgroundStyle"
  >
    <LoginLeftView></LoginLeftView>

    <div class="right-wrap">
      <AuthTopBar></AuthTopBar>
      <div class="header">
        <ArtLogo class="icon" />
        <h1>{{ system_name }}</h1>
      </div>
      <div class="login-wrap">
        <div class="form">
          <div class="card-head">
            <h3 class="title">{{ $t('login.title') }}</h3>
            <p class="sub-title">{{ $t('login.subTitle') }}</p>
          </div>
          <ElForm
            ref="formRef"
            class="login-form"
            :model="formData"
            :rules="rules"
            :key="formKey"
            @keyup.enter="handleSubmit"
          >
            <ElFormItem prop="username">
              <ElInput
                :placeholder="$t('login.placeholder.username')"
                v-model.trim="formData.username"
                autocomplete="username"
              />
            </ElFormItem>
            <ElFormItem prop="password">
              <ElInput
                :placeholder="$t('login.placeholder.password')"
                v-model.trim="formData.password"
                type="password"
                autocomplete="current-password"
                show-password
              />
            </ElFormItem>
            <div class="drag-verify">
              <div class="drag-verify-content" :class="{ error: !isPassing && isClickPass }">
                <ArtDragVerify
                  ref="dragVerify"
                  v-model:value="isPassing"
                  :text="$t('login.sliderText')"
                  :height="44"
                  radius="8px"
                  textColor="var(--login-field-placeholder)"
                  :successText="$t('login.sliderSuccessText')"
                  :progressBarBg="getCssVar('--el-color-primary')"
                  background="var(--login-field-bg)"
                  handlerBg="var(--login-field-bg)"
                />
              </div>
              <p class="error-text" :class="{ 'show-error-text': !isPassing && isClickPass }">{{
                $t('login.placeholder.slider')
              }}</p>
            </div>

            <div class="forget-password">
              <ElCheckbox v-model="formData.rememberPassword" @change="handleRememberChange">{{
                $t('login.rememberPwd')
              }}</ElCheckbox>
              <RouterLink :to="{ name: 'ForgetPassword' }">{{ $t('login.forgetPwd') }}</RouterLink>
            </div>

            <div class="login-btn-wrap">
              <ElButton
                class="login-btn"
                type="primary"
                @click="handleSubmit"
                :loading="loading"
                v-ripple
              >
                {{ $t('login.btnText') }}
              </ElButton>
            </div>

            <div class="footer">
              <p>
                {{ $t('login.noAccount') }}
                <RouterLink :to="{ name: 'Register' }">{{ $t('login.register') }}</RouterLink>
              </p>
            </div>
          </ElForm>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import AppConfig from '@/config'
  import { useUserStore } from '@/store/modules/user'
  import { usePortalStore } from '@/store/modules/portal'
  import { getCssVar } from '@/utils/ui'
  import { useI18n } from 'vue-i18n'
  import { HttpError } from '@/utils/http/error'
  import { fetchLogin, fetchGetUserInfo } from '@/api/auth'
  import { ElNotification, type FormInstance, type FormRules } from 'element-plus'
  import { aesEncrypt, aseDecrypt } from '@utils/encryption'
  import { websocketStore } from '@/store/modules/websocket'
  import { sse } from '@/utils/sse'
  defineOptions({ name: 'Login' })
  const ws = websocketStore()

  const { t, locale } = useI18n()
  const formKey = ref(0)

  // 监听语言切换，重置表单
  watch(locale, () => {
    formKey.value++
  })

  // 记住密码本地存储 key（密码使用与登录请求相同的 AES 加密后保存）
  const LOGIN_REMEMBER_KEY = 'login_remember_credentials'

  interface RememberedAccount {
    username: string
    password: string
  }

  const dragVerify = ref()

  const userStore = useUserStore()
  const portalStore = usePortalStore()
  const router = useRouter()
  const isPassing = ref(false)
  const isClickPass = ref(false)

  const system_name = AppConfig.systemInfo.name
  const formRef = ref<FormInstance>()

  const formData = reactive({
    username: '',
    password: '',
    rememberPassword: true
  })

  const rules = computed<FormRules>(() => ({
    username: [{ required: true, message: t('login.placeholder.username'), trigger: 'blur' }],
    password: [{ required: true, message: t('login.placeholder.password'), trigger: 'blur' }]
  }))

  const loading = ref(false)

  onMounted(() => {
    loadRememberedAccount()
  })

  // 读取上次记住的账号密码
  const loadRememberedAccount = () => {
    try {
      const raw = localStorage.getItem(LOGIN_REMEMBER_KEY)
      if (!raw) return
      const saved = JSON.parse(raw) as Partial<RememberedAccount>
      if (!saved.username) {
        localStorage.removeItem(LOGIN_REMEMBER_KEY)
        return
      }
      const savedPassword = saved.password ? aseDecrypt(saved.password) : ''
      formData.username = saved.username
      formData.password = savedPassword || ''
      formData.rememberPassword = true
    } catch {
      localStorage.removeItem(LOGIN_REMEMBER_KEY)
    }
  }

  // 登录成功后按勾选状态保存或清除账号密码
  const saveRememberedAccount = () => {
    try {
      if (!formData.rememberPassword) {
        localStorage.removeItem(LOGIN_REMEMBER_KEY)
        return
      }
      const payload: RememberedAccount = {
        username: formData.username,
        password: aesEncrypt(formData.password)
      }
      localStorage.setItem(LOGIN_REMEMBER_KEY, JSON.stringify(payload))
    } catch {
      // 本地存储不可用时不影响登录流程
    }
  }

  // 取消勾选「记住密码」时立即清除已保存的账号密码
  const handleRememberChange = (checked: string | number | boolean) => {
    if (!checked) {
      localStorage.removeItem(LOGIN_REMEMBER_KEY)
    }
  }

  // 登录
  const handleSubmit = async () => {
    if (!formRef.value) return

    try {
      // 表单验证
      const valid = await formRef.value.validate()
      if (!valid) return

      // 拖拽验证
      if (!isPassing.value) {
        isClickPass.value = true
        return
      }

      loading.value = true

      // 登录请求
      const { username, password } = formData
      // 给密码加密
      let enPassword = aesEncrypt(password)
      const { token } = await fetchLogin({
        user_name: username,
        password: enPassword
      })

      // 登录成功：按勾选状态记住 / 清除账号密码
      saveRememberedAccount()

      // 存储token和用户信息
      userStore.setToken(token, '')
      const user_info = await fetchGetUserInfo()
      userStore.setUserInfo(user_info)
      userStore.setLoginStatus(true)
      // 登录成功处理
      // 登录成功连接ws / sse
      ws.initGlobalWS(token)
      sse.init()
      showLoginSuccessNotice()
      await router.push('/')
    } catch (error) {
      // 处理 HttpError
      if (error instanceof HttpError) {
        // console.log(error.code)
      } else {
        // 处理非 HttpError
        // ElMessage.error('登录失败，请稍后重试')
        console.error('[Login] Unexpected error:', error)
      }
    } finally {
      loading.value = false
      resetDragVerify()
    }
  }

  // 重置拖拽验证
  const resetDragVerify = () => {
    dragVerify.value.reset()
  }

  // 登录成功提示
  const showLoginSuccessNotice = () => {
    setTimeout(() => {
      ElNotification({
        title: t('login.success.title'),
        type: 'success',
        duration: 2500,
        zIndex: 10000,
        message: `${t('login.success.message')}, ${system_name}!`
      })
    }, 150)
  }
</script>

<style lang="scss" scoped>
  @use './index';
</style>
