import zipfile, os, shutil, json

# pack-cf.py 位于 backend/scripts，往上三层即 gds-miniapp 根
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
base = os.path.join(ROOT, 'backend', 'cloudfunctions')
out_dir = os.path.join(ROOT, 'backend', 'dist', 'cloudfunctions')
os.makedirs(out_dir, exist_ok=True)

# 每个云函数所需的文件清单；needs_shared=True 会把 _shared 目录合并进 zip（便于 require('./wxpay')）
specs = {
    'seedTestData': {'files': ['index.js', 'package.json', 'data.json'], 'shared': False},
    'dataQuery': {'files': ['index.js', 'package.json'], 'shared': False},
    'csSync': {'files': ['index.js', 'package.json'], 'shared': False},
    'createBooking': {'files': ['index.js', 'package.json'], 'shared': False},
    'myData': {'files': ['index.js', 'package.json'], 'shared': False},
    'yardAdmin': {'files': ['index.js', 'package.json'], 'shared': False},
    'orderCreate': {'files': ['index.js', 'package.json'], 'shared': False},
    'orderPay': {'files': ['index.js', 'package.json'], 'shared': True},
    'payNotify': {'files': ['index.js', 'package.json'], 'shared': True},
    'orderAdmin': {'files': ['index.js', 'package.json'], 'shared': False},
    # 个人资料云端持久化（修「保存成功但重进变回原样」）
    'userProfile': {'files': ['index.js', 'package.json'], 'shared': False},
    'groupBuy': {'files': ['index.js', 'package.json'], 'shared': False},
    # COS 直传凭证：需要 _shared/cos-sign.js（签名逻辑单一真源）
    'getUploadToken': {'files': ['index.js', 'package.json'], 'shared': True},
    # 内容审核提交：config.json 声明 openapi 权限（security.mediaCheckAsync），必须一并打包
    'mediaCheck': {'files': ['index.js', 'package.json', 'config.json'], 'shared': False},
    # 商品分享海报真实小程序码
    'generateMiniProgramCode': {'files': ['index.js', 'package.json', 'config.json'], 'shared': False},
    # 临时验证函数：云函数通道混元调用（验证后可删）
    'cloudbase_auth': {'files': ['index.js', 'package.json'], 'shared': False},
    'aiTest': {'files': ['index.js', 'package.json'], 'shared': False},
    'seedTestProduct': {'files': ['index.js', 'package.json'], 'shared': False},
    'ensureCollections': {'files': ['index.js', 'package.json'], 'shared': False},
    # 内容域 UGC 写操作：config.json 声明 security.msgSecCheck 权限，必须一并打包
    'contentWrite': {'files': ['index.js', 'package.json', 'config.json'], 'shared': False},
    'goodsAdmin': {'files': ['index.js', 'package.json', 'config.json'], 'shared': False},
    # Web 运营管理后台：网关 + 审核后台 + 店铺审核（补登记，此前从未打包导致云端搜不到）
    # dataQuery / orderAdmin 已在上方登记，勿重复
    'webAdmin': {'files': ['index.js', 'package.json', 'config.json'], 'shared': False},
    'auditAdmin': {'files': ['index.js', 'package.json', 'config.json'], 'shared': False},
    'shopApprove': {'files': ['index.js', 'package.json'], 'shared': False},
    # 审核回调（路线 A：云函数 URL 化，配在消息推送；接收结果并回写业务对象）
    'auditCallback': {'files': ['index.js', 'package.json', 'config.json'], 'shared': False},
    # 工分体系（一期·累积版）：签到/事件发放、账户、流水
    'points': {'files': ['index.js', 'package.json'], 'shared': False},
}

shared_dir = os.path.join(base, '_shared')

for fn, spec in specs.items():
    src = os.path.join(base, fn)
    out = os.path.join(out_dir, fn + '.zip')
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in spec['files']:
            fp = os.path.join(src, f)
            if os.path.exists(fp):
                z.write(fp, f)
            else:
                print('MISSING', fp)
        if spec['shared'] and os.path.isdir(shared_dir):
            for sf in os.listdir(shared_dir):
                sfp = os.path.join(shared_dir, sf)
                if os.path.isfile(sfp):
                    z.write(sfp, os.path.join('_shared', sf))
    print('zipped', out, os.path.getsize(out), 'bytes')
