<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { ArrowRight, AtSign, AudioLines, Check, Dices, ImagePlus, LockKeyhole, MessageCircle, Pencil, Radio, Sparkles, UserRound } from 'lucide-vue-next'
import { avatarUrl, cropAvatar, randomName, validProfile, type Profile } from '../utils/profile'
import { stories } from '../data/feed'
import { unlocked, type Training } from '../core/training'
import { modes, type Difficulty } from '../core/difficulty'
import InterestBubbles from '../components/InterestBubbles.vue'

const props = defineProps<{ previous: Profile | null; difficulty: Difficulty; training: Training }>()
const emit = defineEmits<{ start: [Profile,Difficulty]; select: [Difficulty] }>()
const form = reactive<Profile>(props.previous ? { ...props.previous, interests: [...(props.previous.interests ?? [])] } : {
  name: randomName(), handle: 'passerby_' + String(Math.floor(Math.random() * 100)).padStart(2, '0'), avatar: 0, interests: [],
})
const editing = ref(!props.previous)
const pickingInterests = ref(false)
const file = ref<HTMLInputElement>()
const error = ref('')
const busy = ref(false)
const photo = computed(() => form.photo || avatarUrl(form.avatar))
const sample = stories[0]
async function upload(event: Event) {
  const input = event.target as HTMLInputElement
  const picture = input.files?.[0]
  if (!picture) return
  busy.value = true
  error.value = ''
  try { form.photo = await cropAvatar(picture) }
  catch { error.value = '图片未能读取，可以换一张图片或选择预设头像。' }
  finally { input.value = ''; busy.value = false }
}
function nextStep() {
  if (busy.value) return
  if (!validProfile(form)) { error.value = '昵称需 2–16 个字符，账号名需 2–24 位字母、数字或下划线。'; return }
  if (editing.value) { pickingInterests.value = true; return }
  launch()
}
function launch() {
  if (busy.value) return
  if (!validProfile(form)) { error.value = '昵称需 2–16 个字符，账号名需 2–24 位字母、数字或下划线。'; pickingInterests.value = false; return }
  try { localStorage.setItem('ragebait.difficulty',props.difficulty) } catch { /* Only this run. */ }
  emit('start', { ...form, name: form.name.trim(), interests: [...(form.interests ?? [])] },props.difficulty)
}
</script>
<template>
  <InterestBubbles
    v-if="pickingInterests"
    :model-value="form.interests ?? []"
    show-back
    @update:model-value="form.interests = $event"
    @back="pickingInterests = false"
    @confirm="launch"
  />
  <main v-else class="onboarding">
    <section class="signup">
      <div class="ink-rule"><span></span><AudioLines :size="18"/> 本机账号</div>
      <h1>{{ editing ? '创建你的账号' : '欢迎回到现场' }}</h1>
      <p class="lead">给自己起个网名，再去挑几个常逛的圈子。</p>
      <form @submit.prevent="nextStep">
        <div class="identity-preview"><img :src="photo" alt="当前头像"><div><b>{{ form.name || '你的昵称' }}</b><small>@{{ form.handle }}</small></div></div>
        <template v-if="editing">
          <div class="field-label"><label for="nick">昵称</label><button type="button" class="text-button" @click="form.name=randomName(form.name)"><Dices :size="16"/> 随机网名</button></div>
          <input id="nick" v-model="form.name" autocomplete="off" placeholder="2–16 个字符">
          <label class="field-label" for="handle">账号名</label>
          <div class="handle-input"><AtSign :size="17"/><input id="handle" v-model="form.handle" autocomplete="off" autocapitalize="none" spellcheck="false"></div>
          <div class="field-label"><span>头像</span><button class="text-button" type="button" :disabled="busy" @click="file?.click()"><ImagePlus :size="16"/> 上传图片</button></div>
          <input class="visually-hidden" ref="file" type="file" accept="image/*" tabindex="-1" @change="upload">
          <div class="avatar-list"><button v-for="n in 8" :key="n" type="button" :class="{chosen: !form.photo && form.avatar === n-1}" :aria-label="'预设头像 '+n" :aria-pressed="!form.photo && form.avatar===n-1" @click="delete form.photo; form.avatar=n-1"><img :src="avatarUrl(n-1)" alt=""><Check v-if="!form.photo && form.avatar===n-1" :size="13"/></button></div>
        </template>
        <div v-else class="saved-interests">
          <div class="field-label"><span>已订阅话题</span><button type="button" class="text-button" @click="pickingInterests=true"><Sparkles :size="14"/> 修改兴趣</button></div>
          <p class="muted" style="font-size:12px">{{ form.interests?.length ? form.interests.join(' · ') : '未指定，默认全网随机推送' }}</p>
        </div>
        <div class="field-label">本局难度</div>
        <div class="difficulty" role="group" aria-label="本局难度">
          <button v-for="(mode,key) in modes" :key="key" type="button" :data-mode="key" :aria-pressed="difficulty===key" @click="emit('select',key)"><LockKeyhole v-if="!unlocked(training,key)" :size="13" aria-label="未解锁"/>{{mode.name}}</button>
        </div>
        <p class="difficulty-note">帖内每 {{modes[difficulty].room/1000}} 秒消耗 1 心情。{{modes[difficulty].summary}}</p>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button class="primary launch" :disabled="busy" type="submit">{{ editing ? '下一步：选择感兴趣的内容' : '直接开冲' }}<ArrowRight :size="18"/></button>
        <button v-if="!editing" type="button" class="text-button change" @click="editing=true"><Pencil :size="15"/> 修改账号</button>
        <small class="privacy"><UserRound :size="13"/> 账号、兴趣与头像仅保存在本机</small>
      </form>
    </section>
    <aside class="preview">
      <div class="section-label"><span><Radio :size="16"/> 信息流预览</span><b>01 / 05</b></div>
      <article class="preview-post">
        <div class="byline"><img :src="avatarUrl(7)" alt=""><div><strong>{{ sample.name }}</strong><small>@{{ sample.handle }}</small></div></div>
        <h2>{{ sample.title }}</h2><p>{{ sample.intro }}</p>
        <img v-if="sample.image" class="preview-photo" :src="'./'+sample.image" :alt="sample.imageAlt">
        <div class="preview-comment"><MessageCircle :size="17"/><span>{{ sample.first }}</span></div>
      </article>
    </aside>
  </main>
</template>
