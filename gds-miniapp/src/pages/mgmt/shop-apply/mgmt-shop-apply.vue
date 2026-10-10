<template>
  <view class="gds-page">
    <view class="head">
      <text class="h-title">店铺资质申请</text>
      <text class="h-sub">开通店铺后才能在「商品管理」里上架食材</text>
    </view>

    <!-- 状态卡 -->
    <view class="block status" :class="'s-' + status">
      <text class="s-ico">{{ statusIco }}</text>
      <view class="s-txt">
        <text class="s-title">{{ statusTitle }}</text>
        <text class="s-desc">{{ statusDesc }}</text>
      </view>
    </view>

    <view v-if="status === 'open' && shopInfo" class="block">
      <view class="b-title">当前店铺</view>
      <view class="row"><text class="k">店铺名</text><text class="v">{{ shopInfo.name }}</text></view>
      <view class="row"><text class="k">类目</text><text class="v">{{ shopInfo.category }}</text></view>
      <view class="row"><text class="k">联系电话</text><text class="v">{{ shopInfo.contact }}</text></view>
      <view class="row"><text class="k">简介</text><text class="v">{{ shopInfo.intro || '—' }}</text></view>
      <view class="row"><text class="k">开通时间</text><text class="v">{{ shopInfo.approvedAt ? $fmt.formatDate(shopInfo.approvedAt) : '—' }}</text></view>
    </view>

    <!-- 申请表单（仅在未开通时显示） -->
    <view v-if="status !== 'open' && status !== 'pending'" class="block">
      <view class="b-title">申请资料</view>
      <view class="row"><text class="k">店铺名</text><input class="v inp" v-model="form.name" maxlength="20" placeholder="如：大卫哥食材铺" /></view>
      <view class="row">
        <text class="k">经营类目</text>
        <picker class="v inp" :value="catIdx" :range="categories" @change="onCatChange">
          {{ form.category || '请选择' }}
        </picker>
      </view>
      <view class="row"><text class="k">联系电话</text><input class="v inp" type="number" v-model="form.contact" maxlength="11" placeholder="11 位手机号" /></view>
      <view class="row">
        <text class="k">营业资质</text>
        <view class="lic">
          <view class="lic-img" v-if="form.licenseUrl" @tap="previewLic">
            <image :src="form.licenseUrl" mode="aspectFill" />
          </view>
          <view class="lic-btn" @tap="chooseLic">📷 上传图片</view>
        </view>
      </view>
      <view class="row top">
        <text class="k">店铺简介</text>
        <textarea class="bio inp" v-model="form.intro" maxlength="200" placeholder="向平台介绍你的店" />
      </view>
    </view>

    <view v-if="status === 'pending'" class="block info">
      <text>你的申请正在审核中，平台会在 1-3 个工作日内反馈，请耐心等待。</text>
    </view>

    <view v-if="status !== 'open' && status !== 'pending'" class="footbar">
      <view class="btn main" :class="{ disabled: !canSubmit || submitting }" @tap="submit">
        {{ submitting ? '提交中…' : '提交申请' }}
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useUserStore } from '@/store/user'

const userStore = useUserStore()
const form = ref({ name: '', category: '', contact: '', intro: '', licenseUrl: '' })
const catIdx = ref(0)
const submitting = ref(false)
const categories = ['健康食材', '生活用品', '文创', '其他']

const status = computed(() => (userStore.userInfo && userStore.userInfo.shopStatus) || 'none')
const shopInfo = computed(() => userStore.userInfo && userStore.userInfo.shopInfo)
const statusIco = computed(() => ({
  open: '✅', pending: '⏳', rejected: '❌', closed: '🔒', none: '📝',
}[status.value] || '📝'))
const statusTitle = computed(() => ({
  open: '已开通', pending: '审核中', rejected: '审核未通过', closed: '已关店', none: '未申请',
}[status.value] || '未申请'))
const statusDesc = computed(() => ({
  open: '可以上架商品', pending: '平台审核中', rejected: '请检查资料后重新申请', closed: '店铺已关停', none: '提交资料后开通',
}[status.value] || ''))

const canSubmit = computed(() => form.value.name && form.value.category && form.value.contact && form.value.licenseUrl)

onShow(() => {
  if (!userStore.userInfo) userStore.silentLogin()
})

function onCatChange(e) {
  catIdx.value = Number(e.detail.value)
  form.value.category = categories[catIdx.value]
}

function chooseLic() {
  // #ifdef MP-WEIXIN
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    success: (res) => { form.value.licenseUrl = res.tempFilePaths[0] },
  })
  // #endif
  // #ifdef H5
  uni.showToast({ title: 'H5 暂未支持，请用 URL', icon: 'none' })
  // #endif
}

function previewLic() {
  // #ifdef MP-WEIXIN
  uni.previewImage({ urls: [form.value.licenseUrl] })
  // #endif
}

async function submit() {
  if (!canSubmit.value || submitting.value) return
  submitting.value = true
  try {
    // mock：直接调 api 提交；真实环境走云函数
    const { submitShopApply } = await import('@/api/mgmt')
    await submitShopApply(form.value)
    // 同步 store
    userStore.userInfo.shopStatus = 'pending'
    userStore.userInfo.shopInfo = { ...(userStore.userInfo.shopInfo || {}), ...form.value }
    uni.showToast({ title: '已提交，等待审核', icon: 'success' })
  } catch (e) {
    uni.showToast({ title: '提交失败', icon: 'none' })
  } finally {
    submitting.value = false
  }
}
</script>

<style lang="scss" scoped>
.gds-page { min-height: 100vh; background: $gds-bg; padding: 30rpx 28rpx 200rpx; }
.head {
  padding: 20rpx 4rpx 30rpx;
  .h-title { font-size: 38rpx; font-weight: 700; color: $gds-text; display: block; }
  .h-sub { font-size: 22rpx; color: $gds-text-light; margin-top: 8rpx; display: block; }
}
.block {
  background: #fff;
  border-radius: 20rpx;
  padding: 28rpx 24rpx;
  margin-bottom: 24rpx;
}
.status {
  display: flex;
  align-items: center;
  gap: 20rpx;
  .s-ico { font-size: 60rpx; }
  .s-txt { display: flex; flex-direction: column; gap: 4rpx; }
  .s-title { font-size: 30rpx; font-weight: 600; }
  .s-desc { font-size: 22rpx; color: $gds-text-light; }
  &.s-open { background: rgba(46,107,79,0.08); .s-title { color: $gds-primary; } }
  &.s-pending { background: rgba(200,161,90,0.12); .s-title { color: #8a6a30; } }
  &.s-rejected { background: rgba(192,57,43,0.08); .s-title { color: #c0392b; } }
}
.b-title { font-size: 28rpx; font-weight: 600; color: $gds-text; margin-bottom: 20rpx; }
.row {
  display: flex;
  align-items: center;
  padding: 20rpx 0;
  border-bottom: 1rpx solid $gds-border;
  &:last-child { border-bottom: none; }
  &.top { align-items: flex-start; }
  .k { width: 160rpx; font-size: 26rpx; color: $gds-text-light; padding-top: 8rpx; }
  .v { flex: 1; font-size: 26rpx; color: $gds-text; }
  .inp { text-align: right; color: $gds-text; }
  .lic {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 20rpx;
    justify-content: flex-end;
    .lic-img {
      width: 120rpx;
      height: 120rpx;
      border-radius: 12rpx;
      overflow: hidden;
      image { width: 100%; height: 100%; }
    }
    .lic-btn {
      padding: 16rpx 26rpx;
      background: $gds-bg;
      color: $gds-primary;
      font-size: 24rpx;
      border-radius: 999rpx;
    }
  }
  .bio {
    height: 160rpx;
    background: $gds-bg;
    border-radius: 12rpx;
    padding: 16rpx;
    box-sizing: border-box;
  }
}
.info {
  text-align: center;
  font-size: 24rpx;
  color: $gds-text-light;
  line-height: 1.7;
}
.footbar {
  position: fixed;
  left: 0; right: 0; bottom: 0;
  padding: 20rpx 28rpx calc(20rpx + env(safe-area-inset-bottom));
  background: #fff;
  border-top: 1rpx solid $gds-border;
  .btn {
    width: 100%;
    height: 88rpx;
    border-radius: 44rpx;
    background: $gds-primary;
    color: #fff;
    font-size: 30rpx;
    font-weight: 600;
    display: flex;
    align-items: center;
    justify-content: center;
    &.disabled { background: #cfcfcf; }
  }
}
</style>
