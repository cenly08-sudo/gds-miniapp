<template>
  <view class="gds-page goods-edit">
    <view class="gds-navbar">
      <text class="nav-back" @tap="goBack">‹</text>
      <text class="nav-title">{{ isEdit ? '编辑商品' : '新建商品' }}</text>
      <text class="nav-action" @tap="save">保存</text>
    </view>

    <view class="form">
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
        <text class="form-label">产地</text>
        <input v-model="form.origin" class="form-input" placeholder="如 广东·增城" maxlength="30" />
      </view>

      <view class="form-row">
        <text class="form-label">规格</text>
        <input v-model="form.spec" class="form-input" placeholder="如 6 品 / 箱 · 约 3kg" maxlength="40" />
      </view>

      <view class="form-row">
        <text class="form-label">封面图 URL</text>
        <input v-model="form.cover" class="form-input" placeholder="https://..." />
      </view>

      <view v-if="form.cover" class="cover-preview">
        <image :src="form.cover" mode="aspectFill" class="cover-img" />
      </view>

      <view class="form-row">
        <text class="form-label">检测报告说明</text>
        <input v-model="form.testReport" class="form-input" placeholder="如 农药残留 68 项 / 重金属" />
      </view>

      <view class="form-row">
        <text class="form-label">商品简介</text>
        <textarea v-model="form.desc" class="form-textarea" placeholder="产地/工艺/服务承诺" maxlength="200" />
      </view>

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
      <text>* 为必填项。保存后立即生效，客户端食材列表/详情将实时刷新。</text>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { getMgmtGood, createMgmtGood, updateMgmtGood } from '@/api/mgmt'
import { FOOD_CATEGORIES } from '@/constants'
import { checkText } from '@/utils/security'

const id = ref('')
const isEdit = computed(() => !!id.value)
const categories = FOOD_CATEGORIES.filter((c) => c.key !== 'all')
const categoryIdx = ref(0)

const form = ref({
  name: '',
  category: 'gonggang',
  categoryName: '共港食品',
  price: 0,
  originPrice: 0,
  unit: '',
  stock: 0,
  origin: '',
  spec: '',
  cover: '',
  testReport: '',
  desc: '',
  isGroup: false,
  groupPrice: 0,
  groupMin: 0,
  onShelf: true,
})

function onCategoryChange(e) {
  const i = e.detail.value
  categoryIdx.value = i
  form.value.category = categories[i].key
  form.value.categoryName = categories[i].name
}

async function loadDetail(gid) {
  try {
    const f = await getMgmtGood(gid)
    form.value = {
      name: f.name || '',
      category: f.category || 'gonggang',
      categoryName: (FOOD_CATEGORIES.find((c) => c.key === f.category) || {}).name || '',
      price: (f.price || 0) / 100,
      originPrice: (f.originPrice || 0) / 100,
      unit: f.unit || '',
      stock: f.stock || 0,
      origin: f.origin || '',
      spec: f.spec || '',
      cover: (f.images && f.images[0]) || '',
      testReport: (f.reports && f.reports[0] && f.reports[0].items) || '',
      desc: f.desc || '',
      isGroup: !!f.isGroup,
      groupPrice: (f.groupPrice || 0) / 100,
      groupMin: f.groupMin || 0,
      onShelf: f.onShelf !== false,
    }
    categoryIdx.value = Math.max(0, categories.findIndex((c) => c.key === form.value.category))
  } catch (e) {
    uni.showToast({ title: '加载商品失败', icon: 'none' })
  }
}

async function save() {
  if (!form.value.name.trim()) {
    uni.showToast({ title: '请填写商品名称', icon: 'none' })
    return
  }
  if (!form.value.price || form.value.price <= 0) {
    uni.showToast({ title: '请填写正确的售价', icon: 'none' })
    return
  }
  if (!form.value.stock || form.value.stock < 0) {
    uni.showToast({ title: '请填写库存', icon: 'none' })
    return
  }

  // 内容安全校验：商品名/描述会公开展示（店主录入同样属 UGC）
  const sec = await checkText(`${form.value.name}\n${form.value.desc || ''}`)
  if (!sec.pass) {
    uni.showToast({ title: sec.reason || '内容不合规', icon: 'none' })
    return
  }

  const payload = {
    name: form.value.name.trim(),
    category: form.value.category,
    price: Math.round(form.value.price * 100),
    originPrice: Math.round((form.value.originPrice || 0) * 100),
    unit: form.value.unit,
    stock: form.value.stock,
    origin: form.value.origin,
    spec: form.value.spec,
    cover: form.value.cover,
    testReport: form.value.testReport,
    desc: form.value.desc,
    isGroup: form.value.isGroup,
    groupPrice: Math.round((form.value.groupPrice || 0) * 100),
    groupMin: form.value.groupMin,
    onShelf: form.value.onShelf,
  }

  uni.showLoading({ title: '保存中…' })
  try {
    if (isEdit.value) {
      await updateMgmtGood(id.value, payload)
    } else {
      await createMgmtGood(payload)
    }
    uni.hideLoading()
    uni.showToast({ title: isEdit.value ? '已保存' : '已新建', icon: 'success' })
    setTimeout(() => uni.navigateBack(), 600)
  } catch (e) {
    uni.hideLoading()
    uni.showToast({ title: e.message || '保存失败', icon: 'none' })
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

.form-row {
  display: flex;
  align-items: center;
  padding: 26rpx 28rpx;
  border-bottom: 1rpx solid #f4f2ec;

  &:last-child {
    border-bottom: none;
  }

  &.switch {
    justify-content: space-between;
  }

  .form-label {
    width: 200rpx;
    font-size: 27rpx;
    color: $gds-text;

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

.cover-preview {
  padding: 0 28rpx 20rpx;
  background-color: $gds-card;

  .cover-img {
    width: 200rpx;
    height: 200rpx;
    border-radius: 14rpx;
    background-color: #efece5;
  }
}

.footer-tip {
  padding: 20rpx 28rpx 40rpx;
  text-align: center;
  font-size: 22rpx;
  color: $gds-text-light;
}
</style>
