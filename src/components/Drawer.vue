<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { X } from 'lucide-vue-next'
defineProps<{ title: string; warning?: boolean; wide?:boolean }>()
const emit = defineEmits<{ close: [] }>()
const panel = ref<HTMLElement>()
let previous:HTMLElement|null=null, oldOverflow=''
onMounted(() => {
  previous=document.activeElement as HTMLElement|null
  oldOverflow=document.body.style.overflow
  document.body.style.overflow='hidden'
  panel.value?.focus({preventScroll:true})
})
onBeforeUnmount(() => {
  document.body.style.overflow=oldOverflow
  if(previous?.isConnected) previous.focus({preventScroll:true})
})
function trap(e: KeyboardEvent) {
  if (e.key !== 'Tab') return
  const buttons = Array.from(panel.value?.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input:not(:disabled), summary') ?? [])
    .filter(el => el.getClientRects().length)
  const first = buttons[0], last = buttons.at(-1)
  if ((e.shiftKey && [first, panel.value].includes(document.activeElement as HTMLElement)) || (!e.shiftKey && document.activeElement === last)) {
    e.preventDefault(); (e.shiftKey ? last : first)?.focus()
  }
}
</script>
<template>
  <div class="overlay" @click.self="emit('close')"><section ref="panel" class="drawer" :class="{ warning, wide }" role="dialog" aria-modal="true" :aria-label="title" tabindex="-1" @keydown="trap">
    <header><h2>{{ title }}</h2><button v-if="!warning" class="icon" title="关闭" aria-label="关闭" @click="emit('close')"><X :size="19"/></button></header>
    <slot/>
  </section></div>
</template>
