<template>
  <view class="gds-page goods-edit">
    <view class="gds-navbar">
      <text class="nav-back" @tap="goBack">‹</text>
      <text class="nav-title">{{ isEdit ? '编辑商品' : '新建商品' }}</text>
      <text class="nav-action" @tap="save">保存</text>
    </view>

    <view class="form">
      <!-- 商品图：第一张为封面 -->
      <view class="block-title">商品图<text class="hint">（第一张为封面，最多 8 张）</text></view>
      <view class="imgs">
        <view v-for="(img, i) in form.images" :key="i" class="img-item">
          <image :src="img" mode="aspectFill" class="img" />
          <text class="img-del" @tap="removeImage(i)">✕</text>
          <text v-if="i === 0" class="img-tag">封面</text>
        </view>
        <view v-if="form.images.length < MAX_IMAGES" class="img-add" @tap="chooseImages">+ 添加</view>
      </view>
      <view class="img-url-row">
        <input v-model="manualUrl" class="img-url-input" placeholder="或直接粘贴图片 https:// 地址" />
        <text class="img-url-btn" @tap="addManualUrl">添加</text>
      </view>

      <view class="form-row">
        <text class="form-label required">商品名称</text>
        <input v-model="form.name" class="form-input" placeholder="如：共港蔬菜礼盒 · 时令六品" maxlength="40" />
      </view>

      <view class="form-row">
        <text class="form-label required">分类</text>
        <view class="form-input-wrap">
          <picker mode="selector" :range="categories" range-key="name" :value="categoryIdx" @change="onCategoryChange">
            <text class="form-input">{{ form.categoryName || '请选择' }}</text>
          </picker>
          <text class="form-arr">▾</text>
        </view>
      </view>

      <view class="form-row">
        <text class="form-label required">售价（元）</text>
        <input v-model.number="form.price" type="digit" class="form-input" placeholder="如 128.00" />
      </view>

      <view class="form-row">
        <text class="form-label">划线价（元）</text>
        <input v-model.number="form.originPrice" type="digit" class="form-input" placeholder="选填，用于展示优惠" />
      </view>

      <view class="form-row">
        <text class="form-label">单位</text>
        <input v-model="form.unit" class="form-input" placeholder="如 箱 / 罐 / 袋" maxlength="10" />
      </view>

      <view class="form-row">
        <text class="form-label required">库存</text>
        <input v-model.number="form.stock" type="number" class="form-input" placeholder="如 200" />
      </view>

      <view class="form-row">
        <text class="form-label">库存预警阈值</text>
        <input v-model.number="form.stockWarn" type="number" class="form-input" placeholder="低于该值提醒补货，默认 10" />
      </view>

      <view class="form-row">
        <text class="form-label">产地</text>
        <input v-model="form.origin" class="form-input" placeholder="如 广东·增城" maxlength="30" />
      </view>

      <view class="form-row">
        <text class="form-label">规格</text>
        <input v-model="form.spec" class="form-input" placeholder="如 6 品 / 箱 · 约 3kg" maxlength="40" />
      </view>

      <view class="form-row">
        <text class="form-label">检测报告说明</text>
        <input v-model="form.testReport" class="form-input" placeholder="如 农药残留 68 项 / 重金属" />
      </view>

      <view class="form-row">
        <text class="form-label">商品简介</text>
        <textarea v-model="form.desc" class="form-textarea" placeholder="产地/工艺/服务承诺" maxlength="200" />
      </view>
    </view>

    <!-- 规格 SKU -->
    <view class="form">
      <view class="block-title">规格明细<text class="hint">（选填，留空则按上面的统一价与库存售卖）</text></view>
      <view v-for="(s, i) in form.skus" :key="s._key" class="sku">
        <input v-model="s.name" class="sku-name" placeholder="规格名 如 500g 装" maxlength="30" />
        <input v-model.number="s.price" type="digit" class="sku-num" placeholder="单价" />
        <input v-model.number="s.stock" type="number" class="sku-num" placeholder="库存" />
        <text class="sku-del" @tap="removeSku(i)">删除</text>
      </view>
      <view v-if="form.skus.length < MAX_SKUS" class="sku-add" @tap="addSku">+ 添加规格</view>
    </view>

    <view class="form">
      <view class="form-row switch">
        <text class="form-label">开启团购</text>
        <switch :checked="form.isGroup" color="#2e6b4f" @change="(e) => (form.isGroup = e.detail.value)" />
      </view>
      <template v-if="form.isGroup">
        <view class="form-row">
          <text class="form-label">团购价（元）</text>
          <input v-model.number="form.groupPrice" type="digit" class="form-input" placeholder="如 118.00" />
        </view>
        <view class="form-row">
          <text class="form-label">成团人数</text>
          <input v-model.number="form.groupMin" type="number" class="form-input" placeholder="如 3" />
        </view>
      </template>
      <view class="form-row switch">
        <text class="form-label">立即上架</text>
        <switch :checked="form.onShelf" color="#2e6b4f" @change="(e) => (form.onShelf = e.detail.value)" />
      </view>
    </view>

    <view class="footer-tip">
      <text>* 为必填项。商品信息与图片会公开展示，保存时需通过内容安全校验。</text>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, reactive } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { getMgmtGood, createMgmtGood, updateMgmtGood } from '@/pages/mgmt/api'
import { FOOD_CATEGORIES } from '@/constants'
import { checkText } from '@/utils/security'
import { auditGoods } from '@/api/security'
import { pickImages, uploadImages } from '@/utils/upload'

const MAX_IMAGES = 8
const MAX_SKUS = 20

const id = ref('')
const isEdit = computed(() => !!id.value)
const categories = FOOD_CATEGORIES.filter((c) => c.key !== 'all')
const categoryIdx = ref(0)
const manualUrl = ref('')

const form = reactive({
  name: '',
  category: 'gonggang',
  categoryName: '共港食品',
  price: 0,
  originPrice: 0,
  unit: '',
  stock: 0,
  stockWarn: 10,
  origin: '',
  spec: '',
  images: [],
  testReport: '',
  desc: '',
  skus: [],
  isGroup: false,
  groupPrice: 0,
  groupMin: 0,
  onShelf: true,
})

/* ---------------- 图片 ---------------- */
async function chooseImages() {
  const room = MAX_IMAGES - form.images.length
  if (room <= 0) {
    uni.showToast({ title: `最多 ${MAX_IMAGES} 张`, icon: 'none' })
    return
  }
  let paths = []
  try {
    paths = await pickImages({ count: room })
  } catch (e) {
    uni.showToast({ title: '未选择图片', icon: 'none' })
    return
  }
  if (!paths || !paths.length) return

  uni.showLoading({ title: '上传中…' })
  try {
    const { urls, failed } = await uploadImages(paths)
    urls.forEach((u) => {
      if (u && form.images.length < MAX_IMAGES) form.images.push(u)
    })
    if (failed && failed.length) {
      uni.showToast({ title: `${failed.length} 张上传失败`, icon: 'none' })
    }
  } catch (e) {
    uni.showToast({ title: '图片上传失败', icon: 'none' })
  } finally {
    uni.hideLoading()
  }
}

function removeImage(i) {
  form.images.splice(i, 1)
}

/** 手填 URL：只放行 http/https，别把 javascript: 塞进 image src */
function addManualUrl() {
  const s = String(manualUrl.value || '').trim()
  if (!/^https?:\/\/\S+$/i.test(s)) {
    uni.showToast({ title: '请填写 http/https 图片地址', icon: 'none' })
    return
  }
  if (form.images.length >= MAX_IMAGES) {
    uni.showToast({ title: `最多 ${MAX_IMAGES} 张`, icon: 'none' })
    return
  }
  form.images.push(s)
  manualUrl.value = ''
}

/* ---------------- 规格 ---------------- */
let skuSeed = 0
function addSku() {
  form.skus.push({ _key: 'sku' + skuSeed++, name: '', price: 0, stock: 0 })
}

function removeSku(i) {
  form.skus.splice(i, 1)
}

/* ---------------- 数据 ---------------- */
function onCategoryChange(e) {
  const i = e.detail.value
  categoryIdx.value = i
  form.category = categories[i].key
  form.categoryName = categories[i].name
}

async function loadDetail(gid) {
  try {
    const f = await getMgmtGood(gid)
    if (!f) {
      uni.showToast({ title: '商品不存在', icon: 'none' })
      return
    }
    form.name = f.name || ''
    form.category = f.category || 'gonggang'
    form.categoryName = (FOOD_CATEGORIES.find((c) => c.key === f.category) || {}).name || ''
    form.price = (f.price || 0) / 100
    form.originPrice = (f.originPrice || 0) / 100
    form.unit = f.unit || ''
    form.stock = f.stock || 0
    form.stockWarn = f.stockWarn === undefined ? 10 : f.stockWarn
    form.origin = f.origin || ''
    form.spec = f.spec || ''
    form.images = Array.isArray(f.images) ? f.images.slice(0, MAX_IMAGES) : []
    form.testReport = (f.reports && f.reports[0] && f.reports[0].items) || ''
    form.desc = f.desc || ''
    form.skus = Array.isArray(f.skus)
      ? f.skus.slice(0, MAX_SKUS).map((s) => ({
          _key: 'sku' + skuSeed++,
          name: s.name || '',
          price: (s.price || 0) / 100,
          stock: s.stock || 0,
        }))
      : []
    form.isGroup = !!f.isGroup
    form.groupPrice = (f.groupPrice || 0) / 100
    form.groupMin = f.groupMin || 0
    form.onShelf = f.onShelf !== false
    categoryIdx.value = Math.max(0, categories.findIndex((c) => c.key === form.category))
  } catch (e) {
    uni.showToast({ title: (e && e.message) || '加载商品失败', icon: 'none' })
  }
}

/** 组装 payload：金额统一转「分」（对外只用 userId 由服务端注入） */
function buildPayload() {
  const skus = form.skus
    .filter((s) => String(s.name || '').trim())
    .map((s) => ({
      name: String(s.name).trim(),
      price: Math.round((Number(s.price) || 0) * 100),
      stock: Math.round(Number(s.stock) || 0),
    }))

  return {
    name: String(form.name).trim(),
    category: form.category,
    price: Math.round(Number(form.price) * 100),
    originPrice: Math.round((Number(form.originPrice) || 0) * 100),
    unit: String(form.unit || '').trim(),
    stock: Math.round(Number(form.stock) || 0),
    stockWarn: Math.round(Number(form.stockWarn) || 0),
    origin: String(form.origin || '').trim(),
    spec: String(form.spec || '').trim(),
    images: form.images.slice(0, MAX_IMAGES),
    desc: String(form.desc || '').trim(),
    testReport: String(form.testReport || '').trim(),
    skus,
    isGroup: !!form.isGroup,
    groupPrice: Math.round((Number(form.groupPrice) || 0) * 100),
    groupMin: Math.round(Number(form.groupMin) || 0),
    onShelf: !!form.onShelf,
  }
}

// 防重复提交：checkText + 网络都有延迟，双击会建出两个同名商品
const saving = ref(false)

async function save() {
  if (saving.value) return
  if (!form.name.trim()) {
    uni.showToast({ title: '请填写商品名称', icon: 'none' })
    return
  }
  if (!form.price || form.price <= 0) {
    uni.showToast({ title: '请填写正确的售价', icon: 'none' })
    return
  }
  if (form.stock === '' || form.stock === null || Number(form.stock) < 0) {
    uni.showToast({ title: '请填写库存（可为 0）', icon: 'none' })
    return
  }
  if (form.isGroup && (!form.groupPrice || form.groupPrice <= 0)) {
    uni.showToast({ title: '开启团购需填写团购价', icon: 'none' })
    return
  }

  // 内容安全校验：商品名/描述公开可见，店主录入同样属 UGC
  saving.value = true
  uni.showLoading({ title: '校验中…' })
  let sec = { pass: true }
  try {
    sec = await checkText(`${form.name}\n${form.desc || ''}`)
  } finally {
    uni.hideLoading()
    saving.value = false
  }
  if (!sec.pass) {
    uni.showToast({ title: sec.reason || '内容不合规', icon: 'none' })
    return
  }

  const payload = buildPayload()

  saving.value = true
  uni.showLoading({ title: '保存中…' })
  try {
    const saved = isEdit.value
      ? await updateMgmtGood(id.value, payload)
      : await createMgmtGood(payload)
    // 媒体送审（主图/详情图）：故意不 await —— 图片是异步审核（微信 30 分钟内回调），
    // 让用户卡在 loading 上等结果是最常见错法。内部已做全链路兜底，最差转人工。
    const gid = (saved && saved.goods && saved.goods.id) || id.value
    if (gid) auditGoods({ id: gid, images: payload.images })
    uni.hideLoading()
    uni.showToast({ title: isEdit.value ? '已保存' : '已新建', icon: 'success' })
    setTimeout(() => uni.navigateBack(), 600)
  } catch (e) {
    uni.hideLoading()
    uni.showToast({ title: (e && e.message) || '保存失败', icon: 'none' })
  } finally {
    saving.value = false
  }
}

onLoad((opt) => {
  if (opt && opt.id) {
    id.value = opt.id
    loadDetail(opt.id)
  }
})

function goBack() {
  uni.navigateBack()
}
</script>

<style lang="scss" scoped>
.goods-edit {
  min-height: 100vh;
  background-color: $gds-bg;
  padding-bottom: 60rpx;
}

.gds-navbar {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  height: 90rpx;
  padding: 0 24rpx;
  background-color: #fff;
  border-bottom: 1rpx solid #f0eee8;

  .nav-back {
    width: 60rpx;
    font-size: 50rpx;
    color: $gds-text;
    line-height: 1;
  }

  .nav-title {
    flex: 1;
    text-align: center;
    font-size: 30rpx;
    font-weight: 700;
    color: $gds-text;
  }

  .nav-action {
    min-width: 80rpx;
    text-align: right;
    font-size: 28rpx;
    color: $gds-primary;
    font-weight: 600;
  }
}

.form {
  background-color: $gds-card;
  margin: 20rpx 0;
}

.block-title {
  padding: 26rpx 28rpx 16rpx;
  font-size: 27rpx;
  color: $gds-text;
  font-weight: 600;

  .hint {
    font-size: 22rpx;
    color: $gds-text-light;
    font-weight: 400;
  }
}

.imgs {
  display: flex;
  flex-wrap: wrap;
  padding: 0 28rpx 16rpx;

  .img-item {
    position: relative;
    width: 150rpx;
    height: 150rpx;
    margin: 0 16rpx 16rpx 0;

    .img {
      width: 150rpx;
      height: 150rpx;
      border-radius: 12rpx;
      background-color: #efece5;
    }

    .img-del {
      position: absolute;
      top: -8rpx;
      right: -8rpx;
      width: 40rpx;
      height: 40rpx;
      line-height: 38rpx;
      text-align: center;
      border-radius: 50%;
      background-color: rgba(0, 0, 0, 0.55);
      color: #fff;
      font-size: 24rpx;
    }

    .img-tag {
      position: absolute;
      left: 0;
      bottom: 0;
      padding: 2rpx 10rpx;
      border-radius: 0 0 0 12rpx;
      background-color: rgba(46, 107, 79, 0.85);
      color: #fff;
      font-size: 20rpx;
    }
  }

  .img-add {
    width: 150rpx;
    height: 150rpx;
    margin-bottom: 16rpx;
    border: 2rpx dashed $gds-border;
    border-radius: 12rpx;
    display: flex;
    align-items: center;
    justify-content: center;
    color: $gds-text-light;
    font-size: 26rpx;
  }
}

.img-url-row {
  display: flex;
  align-items: center;
  padding: 0 28rpx 24rpx;

  .img-url-input {
    flex: 1;
    padding: 14rpx 20rpx;
    border-radius: 10rpx;
    background-color: $gds-bg;
    font-size: 24rpx;
    color: $gds-text;
  }

  .img-url-btn {
    margin-left: 16rpx;
    padding: 14rpx 26rpx;
    border-radius: 10rpx;
    background-color: $gds-primary-light;
    color: $gds-primary;
    font-size: 24rpx;
  }
}

.sku {
  display: flex;
  align-items: center;
  padding: 18rpx 28rpx;
  border-bottom: 1rpx solid #f4f2ec;

  .sku-name {
    flex: 1.4;
    font-size: 25rpx;
    color: $gds-text;
  }

  .sku-num {
    flex: 1;
    margin-left: 12rpx;
    padding: 10rpx 16rpx;
    border-radius: 8rpx;
    background-color: $gds-bg;
    font-size: 24rpx;
    color: $gds-text;
  }

  .sku-del {
    margin-left: 16rpx;
    font-size: 23rpx;
    color: $gds-danger;
    flex-shrink: 0;
  }
}

.sku-add {
  padding: 24rpx 28rpx;
  text-align: center;
  font-size: 25rpx;
  color: $gds-primary;
}

.form-row {
  display: flex;
  align-items: center;
  padding: 26rpx 28rpx;
  border-bottom: 1rpx solid #f4f2ec;

  &.switch {
    justify-content: space-between;

    &:last-child {
      border-bottom: none;
    }
  }

  .form-label {
    width: 220rpx;
    font-size: 27rpx;
    color: $gds-text;
    flex-shrink: 0;

    &.required::before {
      content: '*';
      color: $gds-danger;
      margin-right: 4rpx;
    }
  }

  .form-input-wrap {
    flex: 1;
    position: relative;
    display: flex;
    align-items: center;
  }

  .form-input {
    flex: 1;
    font-size: 27rpx;
    color: $gds-text;
  }

  .form-textarea {
    flex: 1;
    height: 120rpx;
    font-size: 26rpx;
    color: $gds-text;
  }

  .form-arr {
    margin-left: 8rpx;
    color: $gds-text-light;
    font-size: 24rpx;
  }
}

.footer-tip {
  padding: 20rpx 28rpx 40rpx;
  text-align: center;
  font-size: 22rpx;
  color: $gds-text-light;
}
</style>
