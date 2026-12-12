<script setup lang="ts">
import type {Post} from '../core/posts'
defineProps<{rows:{id:string;title:string;threshold:number;post?:Post;archived:boolean;wave?:number}[];inside:boolean}>()
const emit=defineEmits<{enter:[post:Post]}>()
</script>
<template>
  <ol class="boss-board"><li v-for="(b,i) in rows" :key="b.id">
    <span>{{i+1}}</span><div><b>{{b.title}}</b>
    <small>{{b.archived?'已通关':b.post?(b.wave?`第 ${b.wave} 弹 · 目标净分 ${b.post.bossGoal}`:'已解锁'):b.threshold+' 已结案分解锁'}}</small></div>
    <button v-if="b.post && !b.archived" class="outline" :disabled="inside" @click="emit('enter',b.post)">进入</button>
  </li></ol>
</template>
