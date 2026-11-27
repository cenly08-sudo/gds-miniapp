// 人工客服兜底弹层的全局显隐（挂 App.vue，FAB 与客服页均可触发）
import { ref } from 'vue'

export const showHumanAgents = ref(false)
// 是否有页面挂载了 <gds-cs-agents> 兜底弹层（用于 transferToHuman 判断是否还需原生 modal 保底）
// 用 ref 而非裸变量：ES module 的 import 是按值快照，裸 boolean 导入方拿不到更新后的值
export const agentSheetMounted = ref(false)
export function setAgentSheetMounted(v) {
  agentSheetMounted.value = !!v
}

export function openHumanAgents() {
  showHumanAgents.value = true
}

export function closeHumanAgents() {
  showHumanAgents.value = false
}
