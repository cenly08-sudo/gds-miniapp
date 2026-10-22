# payNotify 兜底链路验证

```
=== payNotify 兜底链路验证 ===
商户号        : 1752044438
APIv3 密钥    : 32 位 ✓
微信支付公钥  : ✗ 未配置 → 将走兜底链路

[A] 真实密钥加密 → 解密: ✅ 成功
    解出 out_trade_no=FBK1792695251305  trade_state=SUCCESS
[B] 伪造密钥加密 → 解密: ✅ 正确拒绝
    拒绝原因: resource 解密失败：Unsupported state or unable to authenticate data
[C] 官方查单接口: ✅ 连通
    订单 GD202610228030 → trade_state=NOTPAY  amount={"currency":"CNY","payer_currency":"CNY","total":100}

=== 结论 ===
✅ 兜底链路可用：真报文能解密落账，伪造报文被 authTag 拦截
   安全边界：resource 由 APIv3 密钥(AES-256-GCM)加密，无密钥方无法通过 authTag 校验；
   落账前再叠加官方查单接口二次确认，二者一致才置为 paid。
```
