<script setup>
import { ref, reactive, computed } from 'vue'
import { goodsApi } from '../api'
import { showToast } from '../store'

const props = defineProps({ goods: { type: Object, default: null } })
const emit = defineEmits(['saved', 'cancel'])
const isEdit = computed(() => !!(props.goods && props.goods.id))

// 表单：金额输入框用「元」，提交时转「分」
const form = reactive({
  name: '',
  category: 'gonggang',
  priceYuan: '',
  originPriceYuan: '',
  unit: '份',
  stock: 0,
  stockWarn: 10,
  origin: '',
  spec: '',
  desc: '',
  imagesText: '',   // 每行一个 https 图片地址
  tagsText: '',     // 逗号分隔
  isGroup: false,
  groupPriceYuan: '',
  groupMin: 0,
  onShelf: true,
})
const skus = ref([])
const loading = ref(false)
const uploading = ref(false)
const uploadInput = ref(null)

function openImagePicker() {
  if (!uploading.value) uploadInput.value?.click()
}

function extOf(file) {
  const name = String(file && file.name || '')
  const m = name.match(/\.([a-z0-9]+)$/i)
  return (m ? m[1] : 'jpg').toLowerCase()
}

async function uploadImages(event) {
  const files = Array.from(event.target.files || [])
  event.target.value = ''
  if (!files.length) return
  const allowed = ['jpg', 'jpeg', 'png', 'webp']
  uploading.value = true
  try {
    for (const file of files.slice(0, 8)) {
      const ext = extOf(file)
      if (!allowed.includes(ext)) throw new Error('商品图片仅支持 JPG、PNG、WEBP')
      if (file.size > 5 * 1024 * 1024) throw new Error('单张商品图片不能超过 5MB')
      const ticket = await goodsApi.uploadImageToken(file.size, ext)
      if (!ticket || !ticket.data || !ticket.data.url) throw new Error('上传凭证无效')
      const body = new FormData()
      Object.entries(ticket.data.formData || {}).forEach(([key, value]) => body.append(key, value))
      body.append('file', file)
      const response = await fetch(ticket.data.url, { method: 'POST', body })
      if (!response.ok) throw new Error(`图片上传失败（HTTP ${response.status}）`)
      const url = ticket.data.fileUrl || ''
      if (!url) throw new Error('上传成功但没有返回图片地址')
      const current = form.imagesText.split('\\n').map((s) => s.trim()).filter(Boolean)
      if (!current.includes(url)) current.push(url)
      form.imagesText = current.join('\\n')
    }
    showToast('商品图片上传成功')
  } catch (e) {
    const raw = e && e.message ? e.message : ''
    const message = /failed to fetch|networkerror|fetch/i.test(raw)
      ? '图片上传被浏览器拦截，请先配置 COS 跨域 CORS'
      : (raw || '图片上传失败')
    showToast(message, 'err')
  } finally {
    uploading.value = false
  }
}

if (props.goods) {
  const g = props.goods
  Object.assign(form, {
    name: g.name || '',
    category: g.category || 'gonggang',
    priceYuan: ((Number(g.price) || 0) / 100).toFixed(2),
    originPriceYuan: g.originPrice ? (Number(g.originPrice) / 100).toFixed(2) : '',
    unit: g.unit || '份',
    stock: g.stock || 0,
    stockWarn: g.stockWarn != null ? g.stockWarn : 10,
    origin: g.origin || '',
    spec: g.spec || '',
    desc: g.desc || '',
    imagesText: (g.images || []).join('\n'),
    tagsText: (g.tags || []).join(','),
    isGroup: !!g.isGroup,
    groupPriceYuan: g.groupPrice ? (Number(g.groupPrice) / 100).toFixed(2) : '',
    groupMin: g.groupMin || 0,
    onShelf: g.onShelf !== false,
  })
  skus.value = (g.skus || []).map((s) => ({ ...s }))
}

function addSku() { skus.value.push({ name: '', price: '0', stock: 0 }) }
function removeSku(i) { skus.value.splice(i, 1) }

function toFen(yuan) {
  const n = Number(yuan)
  if (!isFinite(n) || n < 0) return 0
  return Math.round(n * 100)
}

async function submit() {
  if (!form.name.trim()) { showToast('请填写商品名称', 'err'); return }
  if (toFen(form.priceYuan) <= 0) { showToast('售价必须大于 0', 'err'); return }

  const payload = {
    name: form.name.trim(),
    category: form.category,
    price: toFen(form.priceYuan),
    originPrice: toFen(form.originPriceYuan),
    unit: form.unit,
    stock: Number(form.stock) || 0,
    stockWarn: Number(form.stockWarn) || 10,
    origin: form.origin,
    spec: form.spec,
    desc: form.desc,
    images: form.imagesText.split('\n').map((s) => s.trim()).filter(Boolean),
    tags: form.tagsText.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
    isGroup: !!form.isGroup,
    groupPrice: toFen(form.groupPriceYuan),
    groupMin: Number(form.groupMin) || 0,
    onShelf: !!form.onShelf,
    skus: skus.value
      .filter((s) => s.name && s.name.trim())
      .map((s) => ({ name: s.name.trim(), price: toFen(s.price), stock: Number(s.stock) || 0 })),
  }
  if (form.imagesText.trim() && !payload.images.length) {
    showToast('图片地址需以 http(s):// 开头，每行一个', 'err'); return
  }

  loading.value = true
  try {
    if (isEdit.value) {
      payload.id = props.goods.id
      await goodsApi.update(payload)
      showToast('商品已更新')
    } else {
      await goodsApi.create(payload)
      showToast('商品已创建')
    }
    emit('saved')
  } catch (e) {
    showToast(e && e.message ? e.message : '保存失败', 'err')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="card">
    <h3>{{ isEdit ? '编辑商品' : '新建商品' }}</h3>
    <div class="field-row">
      <div class="field">
        <label>商品名称 *</label>
        <input v-model="form.name" placeholder="如：宁夏枸杞 500g" />
      </div>
      <div class="field">
        <label>类目</label>
        <select v-model="form.category">
          <option value="gonggang">供港优品</option>
          <option value="grain">粮油米面</option>
          <option value="fruit">时令果蔬</option>
          <option value="tea">茶饮花草</option>
          <option value="nut">坚果干货</option>
          <option value="other">其他</option>
        </select>
      </div>
    </div>
    <div class="field-row">
      <div class="field">
        <label>售价（元）*</label>
        <input v-model="form.priceYuan" type="number" min="0" step="0.01" />
      </div>
      <div class="field">
        <label>划线原价（元）</label>
        <input v-model="form.originPriceYuan" type="number" min="0" step="0.01" />
      </div>
    </div>
    <div class="field-row">
      <div class="field">
        <label>库存</label>
        <input v-model="form.stock" type="number" min="0" />
      </div>
      <div class="field">
        <label>库存预警线</label>
        <input v-model="form.stockWarn" type="number" min="0" />
      </div>
    </div>
    <div class="field-row">
      <div class="field">
        <label>单位</label>
        <input v-model="form.unit" placeholder="份 / 斤 / 盒" />
      </div>
      <div class="field">
        <label>产地</label>
        <input v-model="form.origin" placeholder="如：宁夏中宁" />
      </div>
    </div>
    <div class="field">
      <label>规格</label>
      <input v-model="form.spec" placeholder="如：500g/袋" />
    </div>
    <div class="field">
      <label>标签（逗号分隔，最多 8 个）</label>
      <input v-model="form.tagsText" placeholder="初级农产品,道地食材,包邮" />
    </div>
    <div class="field">
      <label>商品图片</label>
      <div style="display:flex;gap:10px;align-items:center;margin-bottom:8px">
        <input ref="uploadInput" type="file" accept="image/jpeg,image/png,image/webp" multiple style="display:none" @change="uploadImages" />
        <button class="btn btn-ghost btn-sm" :disabled="uploading" @click="openImagePicker">{{ uploading ? '上传中…' : '重新上传产品图片' }}</button>
        <small style="color:var(--text-sub)">支持 JPG / PNG / WEBP，单张不超过 5MB</small>
      </div>
      <div v-if="form.imagesText.trim()" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px">
        <img v-for="(img, i) in form.imagesText.split('\\n').filter(Boolean)" :key="img + i" :src="img" alt="商品图片" style="width:84px;height:84px;object-fit:cover;border-radius:6px;border:1px solid var(--border,#ddd)" />
      </div>
      <textarea v-model="form.imagesText" placeholder="上传后自动填入；也可手动填写 https:// 图片地址，每行一个"></textarea>
      <small style="color:var(--text-sub)">图片会先上传到 COS，保存商品时写入商品图片字段。也支持手动粘贴公网图片地址。</small>
    </div>
    <div class="field">
      <label>商品详情 / 检测报告说明</label>
      <textarea v-model="form.desc" placeholder="产地、检测报告编号、储存方式等"></textarea>
    </div>

    <div class="field">
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
        <input type="checkbox" v-model="form.isGroup" style="width:auto" /> 开启团购价
      </label>
    </div>
    <div class="field-row" v-if="form.isGroup">
      <div class="field">
        <label>团购价（元）</label>
        <input v-model="form.groupPriceYuan" type="number" min="0" step="0.01" />
      </div>
      <div class="field">
        <label>成团人数</label>
        <input v-model="form.groupMin" type="number" min="0" />
      </div>
    </div>

    <div class="field">
      <label>SKU 规格（可选）</label>
      <div v-for="(s, i) in skus" :key="i" class="sku-row">
        <input v-model="s.name" placeholder="规格名，如 500g" />
        <input v-model="s.price" type="number" min="0" step="0.01" placeholder="价格(元)" />
        <input v-model="s.stock" type="number" min="0" placeholder="库存" />
        <button class="btn btn-danger btn-sm" @click="removeSku(i)">删</button>
      </div>
      <button class="btn btn-ghost btn-sm" @click="addSku">+ 添加规格</button>
    </div>

    <div class="field">
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
        <input type="checkbox" v-model="form.onShelf" style="width:auto" /> 立即上架（不勾选则保存为下架状态）
      </label>
    </div>

    <div class="modal-foot">
      <button class="btn btn-ghost" @click="emit('cancel')">取消</button>
      <button class="btn btn-gold" :disabled="loading" @click="submit">{{ loading ? '保存中…' : '保存商品' }}</button>
    </div>
  </div>
</template>
