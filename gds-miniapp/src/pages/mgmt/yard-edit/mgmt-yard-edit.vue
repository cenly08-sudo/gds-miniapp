<template>
  <view class="gds-page">
    <view class="head">
      <text class="h-title">{{ isEdit ? '编辑院子' : '上架院子' }}</text>
      <text class="h-sub">院子属于个人资源（无需店铺资质），发布后可在「我的院子」管上下架</text>
    </view>

    <view class="block">
      <view class="b-title">基础资料</view>
      <view class="row"><text class="k">名称</text><input class="v inp" v-model="form.name" maxlength="20" placeholder="如：青山小院" /></view>
      <view class="row">
        <text class="k">类型</text>
        <picker class="v inp" :value="typeIdx" :range="types" range-key="name" @change="onTypeChange">
          {{ typeLabel }}
        </picker>
      </view>
      <view class="row"><text class="k">所在城市</text><input class="v inp" v-model="form.city" maxlength="20" placeholder="如：广东·增城" /></view>
      <view class="row"><text class="k">面积</text><input class="v inp" v-model="form.area" maxlength="10" placeholder="如：280㎡" /></view>
      <view class="row">
        <text class="k">房主身份</text>
        <picker class="v inp" :value="ownerIdx" :range="ownerTypes" @change="onOwnerChange">
          {{ form.ownerType || '请选择' }}
        </picker>
      </view>
    </view>

    <view class="block">
      <view class="b-title">价格（单位：元）</view>
      <view class="row"><text class="k">周起价</text><input class="v inp" type="digit" v-model.number="form.priceWeek" placeholder="0" /></view>
      <view class="row"><text class="k">月租</text><input class="v inp" type="digit" v-model.number="form.priceMonth" placeholder="0" /></view>
      <view class="row"><text class="k">年租</text><input class="v inp" type="digit" v-model.number="form.priceYear" placeholder="0" /></view>
    </view>

    <view class="block">
      <view class="b-title">封面与图集</view>
      <view class="cover-row">
        <view class="cover" v-if="form.cover" @tap="previewImg(form.cover)">
          <image :src="form.cover" mode="aspectFill" />
        </view>
        <view class="cover-add" @tap="chooseCover">📷 选封面</view>
      </view>
      <text class="hint">说明：图床后端就绪前选本地图片只在本机显示，发布后建议改用 URL</text>
    </view>

    <view class="block">
      <view class="b-title">房主文案</view>
      <textarea class="bio" v-model="form.copy" maxlength="300" placeholder="向访客介绍你的院子/园子/书院…" />
      <text class="count">{{ (form.copy || '').length }} / 300</text>
    </view>

    <view class="block">
      <view class="b-title">背景音乐</view>
      <view class="row">
        <text class="k">BGM URL</text>
        <input class="v inp" v-model="form.bgm" placeholder="音频 URL（选填）" />
      </view>
    </view>

    <view class="block">
      <view class="b-title">状态</view>
      <view class="row">
        <text class="k">立即上架</text>
        <switch :checked="form.onShelf" @change="(e) => form.onShelf = e.detail.value" color="#2e6b4f" />
      </view>
    </view>

    <view class="footbar">
      <view class="btn plain" @tap="goBack">取消</view>
      <view class="btn main" :class="{ disabled: !canSubmit || saving }" @tap="save">
        {{ saving ? '保存中…' : isEdit ? '保存修改' : '上架' }}
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import request from '@/utils/request'
import { pickImages, uploadSingle } from '@/api/upload'
import { checkText } from '@/utils/security'
import { auditYard } from '@/api/security'

const isEdit = ref(false)
const id = ref('')
const saving = ref(false)

const form = ref({
  name: '', type: 'villa', city: '', area: '', ownerType: '园主',
  priceWeek: 0, priceMonth: 0, priceYear: 0,
  cover: '', copy: '', bgm: '', onShelf: true,
})

const types = [
  { value: 'villa', name: '乡村院子' },
  { value: 'urban', name: '城市别墅' },
  { value: 'academy', name: '书院' },
  { value: 'sub', name: '分院' },
  { value: 'idle', name: '闲置房子' },
]
const typeIdx = ref(0)
const typeLabel = computed(() => (types.find((t) => t.value === form.value.type) || {}).name || '请选择')

const ownerTypes = ['博主', '房主', '园主', '书院', '院主']
const ownerIdx = ref(2)

const canSubmit = computed(() => form.value.name && form.value.type && form.value.city)

onLoad(async (options) => {
  if (options.id) {
    isEdit.value = true
    id.value = options.id
    try {
      const y = await request({ url: `/mgmt/yards/${id.value}` })
      form.value = {
        name: y.name || '',
        type: y.type || 'villa',
        city: y.city || '',
        area: y.area || '',
        ownerType: y.ownerType || '园主',
        priceWeek: y.priceWeek || 0,
        priceMonth: y.priceMonth || 0,
        priceYear: y.priceYear || 0,
        cover: y.cover || '',
        copy: y.copy || '',
        bgm: y.bgm || '',
        onShelf: y.onShelf !== false,
      }
      typeIdx.value = Math.max(0, types.findIndex((t) => t.value === form.value.type))
      ownerIdx.value = Math.max(0, ownerTypes.indexOf(form.value.ownerType))
    } catch (e) {
      uni.showToast({ title: '加载失败', icon: 'none' })
    }
  }
})

function onTypeChange(e) {
  typeIdx.value = Number(e.detail.value)
  form.value.type = types[typeIdx.value].value
}
function onOwnerChange(e) {
  ownerIdx.value = Number(e.detail.value)
  form.value.ownerType = ownerTypes[ownerIdx.value]
}

async function chooseCover() {
  const paths = await pickImages({ count: 1 })
  if (!paths.length) return
  const url = await uploadSingle(paths[0])
  if (!url) return
  form.value.cover = url
}

function previewImg(url) {
  // #ifdef MP-WEIXIN
  uni.previewImage({ urls: [url] })
  // #endif
}

function goBack() {
  uni.navigateBack()
}

async function save() {
  if (!canSubmit.value || saving.value) return
  saving.value = true
  try {
    // 内容安全校验：院子名/描述公开展示
    const sec = await checkText(`${form.value.name || ''}\n${form.value.desc || ''}\n${form.value.intro || ''}`)
    if (!sec.pass) {
      uni.showToast({ title: sec.reason || '内容不合规', icon: 'none' })
      return
    }
    const saved = isEdit.value
      ? await request({ url: `/mgmt/yards/${id.value}`, method: 'PUT', data: form.value })
      : await request({ url: '/mgmt/yards', method: 'POST', data: form.value })
    // 媒体送审（封面/图集/背景音乐）：故意不 await，异步回调，不阻断保存
    const yid = (saved && saved.id) || id.value
    if (yid) auditYard({ id: yid, images: form.value.images, bgm: form.value.bgm })
    uni.showToast({ title: '已保存', icon: 'success' })
    setTimeout(() => uni.navigateBack(), 600)
  } catch (e) {
    uni.showToast({ title: '保存失败', icon: 'none' })
  } finally {
    saving.value = false
  }
}
</script>

<style lang="scss" scoped>
.gds-page { min-height: 100vh; background: $gds-bg; padding: 30rpx 28rpx 200rpx; }
.head {
  padding: 20rpx 4rpx 30rpx;
  .h-title { font-size: 36rpx; font-weight: 700; color: $gds-text; display: block; }
  .h-sub { font-size: 22rpx; color: $gds-text-light; margin-top: 6rpx; display: block; }
}
.block { background: #fff; border-radius: 20rpx; padding: 28rpx 24rpx; margin-bottom: 24rpx; }
.b-title { font-size: 28rpx; font-weight: 600; color: $gds-text; margin-bottom: 20rpx; }
.row {
  display: flex; align-items: center;
  padding: 20rpx 0;
  border-bottom: 1rpx solid $gds-border;
  &:last-child { border-bottom: none; }
  .k { width: 160rpx; font-size: 26rpx; color: $gds-text-light; }
  .v { flex: 1; font-size: 26rpx; color: $gds-text; }
  .inp { text-align: right; }
}
.cover-row { display: flex; gap: 20rpx; align-items: center; }
.cover {
  width: 200rpx; height: 200rpx; border-radius: 16rpx; overflow: hidden;
  image { width: 100%; height: 100%; }
}
.cover-add {
  padding: 20rpx 30rpx;
  background: $gds-bg;
  color: $gds-primary;
  border-radius: 999rpx;
  font-size: 24rpx;
}
.hint { display: block; font-size: 20rpx; color: $gds-text-light; margin-top: 12rpx; }
.bio {
  width: 100%; height: 220rpx;
  background: $gds-bg; border-radius: 12rpx;
  padding: 20rpx; box-sizing: border-box;
  font-size: 26rpx; color: $gds-text;
}
.count { display: block; text-align: right; font-size: 20rpx; color: $gds-text-light; margin-top: 6rpx; }
.footbar {
  position: fixed; left: 0; right: 0; bottom: 0;
  padding: 20rpx 28rpx calc(20rpx + env(safe-area-inset-bottom));
  background: #fff; border-top: 1rpx solid $gds-border;
  display: flex; align-items: center;
}
.btn {
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 28rpx; padding: 18rpx 0; border-radius: 999rpx;
  &.plain { flex: 1; background: $gds-bg; color: $gds-text-light; }
  &.main { flex: 2; background: $gds-primary; color: #fff; font-weight: 600; margin-left: 20rpx; &.disabled { background: #cfcfcf; } }
}
</style>
