<script setup lang="ts">
import { ref } from 'vue'
defineProps<{ title:string; seed:number; lines:string[]; count:number }>()
const open=ref(false)
const limit=ref(40)
function toggle(event:Event) {
  open.value=(event.currentTarget as HTMLDetailsElement).open
  if(!open.value) limit.value=40
}
</script>
<template>
  <details class="audit" @toggle="toggle"><summary>{{title}}</summary>
    <template v-if="open"><small>随机种子 {{seed}} · {{count}} 条</small>
      <p v-for="(line,i) in lines.slice(0,limit)" :key="count-i">{{line}}</p>
      <button v-if="count>limit" class="outline" @click="limit+=40">查看更多日志</button>
    </template>
  </details>
</template>
