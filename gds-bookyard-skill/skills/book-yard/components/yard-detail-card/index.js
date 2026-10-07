// 原子组件：院子详情卡片

Component({
  data: {
    yard: {}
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
      const meta = result._meta || {}
      const detail = meta.viewDetail
      if (detail) {
        this.setData({ yard: detail })
      }
    },

    // 用户表达预订意愿 —— 只发意图，具体日期由 AI 反问确认，避免自行假定时间
    onBook() {
      const y = this.data.yard || {}
      this._ctx.sendFollowUpMessage({
        content: [
          { type: 'text', text: '我想预订「' + (y.name || '这个院子') + '」，帮我看看什么时候能住' }
        ]
      })
    },

    onAsk() {
      this._ctx.sendFollowUpMessage({
        content: [
          { type: 'text', text: '这个院子还有别的想问的' }
        ]
      })
    }
  }
})
