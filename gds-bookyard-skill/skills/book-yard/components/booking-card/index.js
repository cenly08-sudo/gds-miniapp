// 原子组件：预订卡片
// 同一张卡片承载三种结果：房态查询 / 下单成功 / 我的预订列表

Component({
  data: {
    mode: '',          // '' | 'availability' | 'created'
    av: {},            // 房态结果
    bk: {},            // 下单结果
    list: []           // 我的预订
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

      if (meta.viewAvailability) {
        this.setData({ mode: 'availability', av: meta.viewAvailability, bk: {}, list: [] })
        return
      }
      if (meta.viewBooking) {
        this.setData({ mode: 'created', bk: meta.viewBooking, av: {}, list: [] })
        return
      }
      if (meta.viewBookings) {
        this.setData({ mode: '', list: meta.viewBookings, av: {}, bk: {} })
        return
      }
    }
  }
})
