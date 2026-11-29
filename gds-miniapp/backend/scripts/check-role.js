require('dotenv').config({ path: require('path').join(__dirname, '../.env') })
/**
 * 查 SCF 可用角色 + 实际查角色格式
 */
const { cam } = require('tencentcloud-sdk-nodejs-cam')

const SECRET_ID = process.env.TENCENTCLOUD_SECRETID
const SECRET_KEY = process.env.TENCENTCLOUD_SECRETKEY
if (!SECRET_ID || !SECRET_KEY) throw new Error('缺少 TENCENTCLOUD_SECRETID/SECRETKEY，请在 backend/.env 配置')

async function main() {
  // 试 v20190116 版本
  const versions = Object.keys(cam)
  console.log('CAM versions:', versions)
  for (const v of versions) {
    const C = cam[v].Client
    const client = new C({
      credential: { secretId: SECRET_ID, secretKey: SECRET_KEY },
      region: 'ap-shanghai',
    })
    console.log(`\n=== Trying ${v} ===`)
    try {
      // ListRoles 接口
      const r = await client.ListRoles && client.ListRoles({ Page: '1', Rp: '20' })
      console.log('Roles:')
      const roles = r?.List?.filter(item => item.RoleName.includes('SCF') || item.RoleName.includes('Qcs')) || []
      for (const x of roles.slice(0, 10)) console.log('  ', x.RoleName)
    } catch (e) {
      console.log('err:', e.message || e)
    }
  }
}

main().catch(e => console.error('Fatal:', e.message))
