<script setup>
import { ref, onMounted } from 'vue'
import { goodsApi } from '../api'
import { showToast } from '../store'
import GoodsEdit from './GoodsEdit.vue'

const list = ref([])
const loading = ref(false)
const keyword = ref('')
const category = ref('all')
const shelf = ref('all')
const categories = [
  ['all', '全部类目'], ['gonggang', '供港优品'], ['grain', '粮油米面'],
  ['fruit', '时令果蔬'], ['tea', '茶饮花草'], ['nut', '坚果干货'], ['other', '其他'],
]

const editing = ref(null) // null=关闭，'new'=新建，其他=商品对象
const reviewDetail = ref(null)
const rejectReason = ref('')
const reviewing = ref(false)

async function load() {
  loading.value = true
  try {
    const params = { limit: 200, sort: 'new' }
    if (keyword.value.trim()) params.keyword = keyword.value.trim()
    if (category.value !== 'all') params.category = category.value
    if (shelf.value !== 'all') params.shelf = shelf.value
    const r = await goodsApi.list(params)
    list.value = r.list || []
  } catch (e) {
    showToast(e && e.message ? e.message : '加载失败', 'err')
  } finally {
    loading.value = false
  }
}

async function toggleShelf(g) {
  try {
    await goodsApi.shelf(g.id, g.onShelf === false)
    showToast(g.onShelf === false ? '已上架' : '已下架')
    load()
  } catch (e) {
    showToast(e && e.message ? e.message : '操作失败', 'err')
  }
}

async function remove(g) {
  if (!window.confirm(`确认删除「${g.name}」？删除后商品不可见，历史订单不受影响。`)) return
  try {
    await goodsApi.remove(g.id)
    showToast('已删除')
    load()
  } catch (e) {
    showToast(e && e.message ? e.message : '删除失败', 'err')
  }
}

async function openReview(g) {
  try {
    const r = await goodsApi.detail(g.id)
    reviewDetail.value = r.goods || g
    rejectReason.value = ''
  } catch (e) {
    showToast(e && e.message ? e.message : '加载商品详情失败', 'err')
  }
}

async function review(status) {
  if (!reviewDetail.value || reviewing.value) return
  if (status === 'risky' && !window.confirm(`确认驳回「${reviewDetail.value.name}」并下架？`)) return
  reviewing.value = true
  try {
    await goodsApi.review(reviewDetail.value.id, status, rejectReason.value.trim())
    showToast(status === 'pass' ? '商品审核已通过' : '商品已驳回并下架')
    reviewDetail.value = null
    load()
  } catch (e) {
    showToast(e && e.message ? e.message : '审核失败', 'err')
  } finally {
    reviewing.value = false
  }
}

function fmtPrice(fen) { return '¥' + ((Number(fen) || 0) / 100).toFixed(2) }

function auditLabel(s) {
  return ({ pass: '通过', pending: '待审', review: '复核', risky: '违规' })[s] || '通过'
}

function onSaved() { editing.value = null; load() }

onMounted(load)
</script>

<template>
  <div>
    <div class="card" v-if="!editing">
      <div class="toolbar">
        <input v-model="keyword" placeholder="搜索商品名称" @keyup.enter="load" style="width:200px" />
        <select v-model="category"><option v-for="c in categories" :key="c[0]" :value="c[0]">{{ c[1] }}</option></select>
        <select v-model="shelf">
          <option value="all">全部状态</option>
          <option value="on">在售</option>
          <option value="off">已下架</option>
        </select>
        <button class="btn btn-sm" @click="load">查询</button>
        <div class="spacer"></div>
        <button class="btn btn-gold btn-sm" @click="editing = 'new'">+ 新建商品</button>
      </div>

      <div v-if="loading" class="loading">加载中…</div>
      <table v-else>
        <thead>
          <tr>
            <th style="width:60px">图</th>
            <th>商品名称</th>
            <th>类目</th>
            <th>售价</th>
            <th>库存</th>
            <th>状态</th>
            <th>审核</th>
            <th style="width:180px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="g in list" :key="g.id">
            <td><img v-if="g.images && g.images[0]" class="thumb" :src="g.images[0]" alt="" /></td>
            <td><b>{{ g.name }}</b><br /><small style="color:var(--text-sub)">{{ g.origin || g.spec || '' }}</small></td>
            <td>{{ g.category }}</td>
            <td>{{ fmtPrice(g.price) }}</td>
            <td>{{ g.stock }}</td>
            <td><span class="badge" :class="g.onShelf === false ? 'off' : 'on'">{{ g.onShelf === false ? '已下架' : '在售' }}</span></td>
            <td><span class="badge" :class="g.auditStatus || 'pass'">{{ auditLabel(g.auditStatus) }}</span></td>
            <td>
              <div class="actions">
                <button class="btn btn-ghost btn-sm" @click="editing = g">编辑</button>
                <button v-if="g.auditStatus !== 'pass'" class="btn btn-gold btn-sm" @click="openReview(g)">审核</button>
                <button class="btn btn-sm" @click="toggleShelf(g)">{{ g.onShelf === false ? '上架' : '下架' }}</button>
                <button class="btn btn-danger btn-sm" @click="remove(g)">删除</button>
              </div>
            </td>
          </tr>
          <tr v-if="!list.length"><td colspan="8" class="empty">暂无商品，点击右上角「新建商品」发布</td></tr>
        </tbody>
      </table>
    </div>

    <GoodsEdit v-else :goods="editing === 'new' ? null : editing" @saved="onSaved" @cancel="editing = null" />

    <div v-if="reviewDetail" class="modal-mask" @click.self="reviewDetail = null">
      <div class="modal goods-review-modal">
        <h3>商品审核</h3>
        <p style="color:var(--text-sub);font-size:13px;margin-bottom:14px">商品 ID：{{ reviewDetail.id }}</p>
        <div class="goods-review-head">
          <img v-if="reviewDetail.images && reviewDetail.images[0]" :src="reviewDetail.images[0]" alt="商品图片" />
          <div>
            <h4>{{ reviewDetail.name }}</h4>
            <p>{{ fmtPrice(reviewDetail.price) }} · 库存 {{ reviewDetail.stock }} · {{ reviewDetail.onShelf === false ? '已下架' : '在售' }}</p>
            <p>当前审核：<span class="badge" :class="reviewDetail.auditStatus || 'review'">{{ auditLabel(reviewDetail.auditStatus) }}</span></p>
          </div>
        </div>
        <div class="goods-review-images" v-if="reviewDetail.images && reviewDetail.images.length">
          <a v-for="(img, i) in reviewDetail.images" :key="img + i" :href="img" target="_blank" rel="noreferrer"><img :src="img" :alt="`商品图片 ${i + 1}`" /></a>
        </div>
        <div class="goods-review-info">
          <p><b>类目：</b>{{ reviewDetail.category || '-' }}</p>
          <p><b>产地：</b>{{ reviewDetail.origin || '-' }}　<b>规格：</b>{{ reviewDetail.spec || '-' }}</p>
          <p><b>商品描述：</b>{{ reviewDetail.desc || '（无描述）' }}</p>
        </div>
        <div class="field">
          <label>驳回原因（可选）</label>
          <input v-model="rejectReason" placeholder="如：图片不清晰、商品信息不完整、涉嫌虚假宣传" />
        </div>
        <div class="modal-foot">
          <button class="btn btn-ghost" @click="reviewDetail = null">关闭</button>
          <button class="btn btn-danger" :disabled="reviewing" @click="review('risky')">驳回并下架</button>
          <button class="btn btn-gold" :disabled="reviewing" @click="review('pass')">{{ reviewing ? '处理中…' : '通过审核' }}</button>
        </div>
      </div>
    </div>
  </div>
</template>
