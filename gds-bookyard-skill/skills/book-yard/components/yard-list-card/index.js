// 原子组件：院子列表卡片
// 从 AI 上下文订阅接口返回结果并渲染；用户点击后通过 sendFollowUpMessage 触发下一步

Component({
  data: {
    items: [],
    total: 0
  },

  lifetimes: {
    created() {
      this._ctx = wx.modelContext.getContext(this)
      this._off = this._ctx.on(wx.modelContext.NotificationType.Result, this._onResult.bind(this))
    },
    detached() {
      if (this._off) this._off()
    }
  },

  methods: {
    _onResult(data) {
      const result = (data && data.result) || {}
      const sc = result.structuredContent || {}
      const meta = result._meta || {}
      // 优先用 _meta.viewItems（含图片等仅用于渲染的字段）
      const items = meta.viewItems || sc.items || []
      this.setData({
        items: items.slice(0, 6),
        total: typeof sc.total === 'number' ? sc.total : items.length
      })
    },

    onTapItem(e) {
      const item = e.currentTarget.dataset.item
      if (!item || !item.yardId) return
      this._ctx.sendFollowUpMessage({
        content: [
          { type: 'text', text: '我想看看「' + item.name + '」的详情' },
          { type: 'api/call', data: { name: 'getYardDetail', arguments: { yardId: item.yardId } } }
        ]
      })
    }
  }
})
