// 人工客服兜底弹层的全局显隐（挂 App.vue，FAB 与客服页均可触发）
import { ref } from 'vue'

export const showHumanAgents = ref(false)

export function openHumanAgents() {
  showHumanAgents.value = true
}

export function closeHumanAgents() {
  showHumanAgents.value = false
}
