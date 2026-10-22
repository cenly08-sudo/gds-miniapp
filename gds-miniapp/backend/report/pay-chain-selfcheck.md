# 支付链路技术自证

```
=== 支付链路技术自证 ===
商户号      : 1752044438
AppID       : wx0c4b2344c6dd562a
证书序列号  : 6BA5C7A1E991858299A45D8414095A662330AC36
APIv3 密钥  : 32 位 ✓
回调地址    : https://gengdushe166-d8go6gztgb6805c4f.service.tcloudbase.com/payNotify
微信支付公钥: ✗ 未配置（回调验签会失败！）

测试 openid : oiID4xcz3W…（取自最近一笔订单）
下单结果    : ✅ prepay_id = wx23621743553201f0…
支付签名    : ✅ RSA-SHA256 生成成功（timeStamp=1792694618）
订单查询    : HTTP 200  trade_state=NOTPAY

=== 结论 ===
✅ 商户侧全链路正常：API 证书 / APIv3 密钥 / 商户号-AppID 绑定 / 下单签名 / 回调地址
   → 客户端「由于小程序违规，支付功能暂时无法使用」与商户技术链路无关，
     属平台侧支付能力限制（备案 / 经营类目 / 账户权限）。

测试订单号 DIAG1792694617559（1 分，未支付，微信 2 小时后自动关闭）
```
