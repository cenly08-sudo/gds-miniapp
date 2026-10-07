import { defineStore } from 'pinia'
import { getStorage, setStorage } from '@/utils/storage'

/**
 * 购物车（本地持久化）
 * 购物车项：{ foodId, skuId, name, image, skuName, price, qty, maxStock, selected }
 * - foodId + skuId 作为唯一键
 * - selected 默认 true（一期全选结算）
 */
export const useCartStore = defineStore('cart', {
  state: () => ({
    items: getStorage('cart', []) || [],
  }),

  getters: {
    totalCount: (s) => s.items.reduce((n, it) => n + it.qty, 0),
    selectedItems: (s) => s.items.filter((it) => it.selected),
    selectedCount: (s) => s.items.filter((it) => it.selected).reduce((n, it) => n + it.qty, 0),
    selectedAmount: (s) =>
      s.items.filter((it) => it.selected).reduce((n, it) => n + it.price * it.qty, 0),
    allSelected: (s) => s.items.length > 0 && s.items.every((it) => it.selected),
  },

  actions: {
    /** 加入购物车（已存在同规格则累加数量） */
    addItem(goods) {
      const idx = this.items.findIndex(
        (it) => it.foodId === goods.foodId && it.skuId === goods.skuId
      )
      if (idx >= 0) {
        const next = Math.min(
          this.items[idx].qty + (goods.qty || 1),
          this.items[idx].maxStock || 9999
        )
        this.items[idx].qty = next
      } else {
        this.items.unshift({
          foodId: goods.foodId,
          skuId: goods.skuId || '',
          name: goods.name || '',
          image: goods.image || '',
          skuName: goods.skuName || '',
          price: goods.price || 0,
          qty: goods.qty || 1,
          maxStock: goods.maxStock || 9999,
          selected: true,
        })
      }
      this.save()
    },

    removeItem(foodId, skuId) {
      this.items = this.items.filter(
        (it) => !(it.foodId === foodId && it.skuId === skuId)
      )
      this.save()
    },

    setQty(foodId, skuId, qty) {
      const it = this.items.find((x) => x.foodId === foodId && x.skuId === skuId)
      if (!it) return
      it.qty = Math.max(1, Math.min(qty || 1, it.maxStock || 9999))
      this.save()
    },

    toggle(foodId, skuId) {
      const it = this.items.find((x) => x.foodId === foodId && x.skuId === skuId)
      if (it) it.selected = !it.selected
      this.save()
    },

    toggleAll(val) {
      this.items.forEach((it) => (it.selected = val))
      this.save()
    },

    /** 删除已勾选项 */
    clearChecked() {
      this.items = this.items.filter((it) => !it.selected)
      this.save()
    },

    clear() {
      this.items = []
      this.save()
    },

    save() {
      setStorage('cart', this.items)
    },
  },
})
