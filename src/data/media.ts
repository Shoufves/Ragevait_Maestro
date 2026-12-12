import type {Scene} from './schema'
import captures from './captures.json' with {type:'json'}

// Bind each attachment to one specific scene, not every post with that interest.
export const photos:Record<string,[string,string]>={
  short_melon_cat_3:['melon','橘白猫趴在冬瓜上睡午觉'],
  short_cutlet_queue_4:['cutlet','摊主正在剪一块比纸袋还大的鸡排'],
  short_milk_skin_haws_1:['haws','街边裹着奶皮子的山楂和草莓糖葫芦'],
  short_cilantro_tea_4:['tea','柠檬茶杯里塞了满满一把新鲜香菜'],
  short_solid_mango_4:['mango','戴手套拿着塞满西米和柚子的芒果'],
  short_zongzi_dip_1:['rice','剥开的肉粽旁边放着一碟白砂糖'],
  short_short_winter_1:['car','开着暖风的车里，挡风玻璃还结着冰'],
  short_ram_in_drawer_4:['ram','抽屉里翻出来的两根旧内存条'],
  short_concert_lens_1:['concert','后排观众把长焦镜头接在手机上拍舞台'],
  short_maimai_queue_1:['gloves','两台音游机前的排卡板、八张卡和白手套'],
  short_park_break_1:['park','办公楼下公园长椅上的工牌、咖啡和午饭'],
  food_spicy:['spicy','密密麻麻的辣椒把整盘菜盖住了'],
  short_sleep_stream_3:['live','粉色麦克风开着灯，直播椅上空无一人'],
  short_race_post_4:['run','跑团大队已经跑远，只剩下一双荧光跑鞋还在追'],
  tech_fx:['pc','发黄的旧键盘和拆掉几颗键帽的客制化键盘并排放在桌上'],
  short_iced_chinese_1:['cup','老式搪瓷缸和塑料外卖杯里盛着一样的冰茶'],
  short_bean_jar_4:['melonseed','一粒金瓜子混在一大堆葵花籽中'],
  short_steam_silksong_4:['bench','洞窟深处悬崖边的一张长椅'],
  short_steam_stardew_2:['farm','像素农场里成排的酿酒桶围住了屋子'],
  daily_health_punk:['pot','夜里亮着的手机旁边泡着一杯枸杞'],
  daily_open_kitchen:['pepper','开放式厨房里炒辣椒，烟一直飘到了沙发上'],
  daily_gym_reward:['pepper2','运动手表旁的一盘烤串'],
  short_bean_jar_1:['bean','指尖大的玻璃瓶里只有一颗小金豆'],
  food_milk_tea_ice:['drink','拿尺子量去冰奶茶离杯口还有多少厘米'],
  short_air_weight_1:['ticket','手机带着充电宝一起放上电子秤'],
  food_photo:['table','一桌人举起手机对准刚上桌的菜'],
  short_flashlight_deposit_4:['stool','强光手电照着塑料凳上的一处小划痕'],
  daily_kaoyan_fake:['test','图书馆里手机架在一摞书上播放视频，笔记本还是空的'],
  short_dear_me_2:['alarm','清晨 05:59，床头闹钟和被窝里的手机还亮着'],
  short_restaurant_call_4:['order','大雨落进露台上的烤鱼盘'],
  short_danmaku_cut_4:['edit','剪辑软件时间轴上密密麻麻的片段'],
  short_takeout_judge_2:['takeout','外卖的米饭旁放着一小盒腌萝卜'],
  short_winter_tang_2:['cold','糖水里一整块木薯只露出半截'],
  short_dear_me_1:['papercup','剥到一半的柚子和堆成小山的柚子皮'],
  stream_esports_pause:['theater','比赛场馆里两排空座椅，解说席上放着耳机'],
  game_gacha:['shop','一台胶囊机里最后一颗金色扭蛋卡在玻璃后'],
  food_light_tea:['milktea','一杯轻乳茶和两瓶可乐并排放在桌上'],
  short_steam_library_5:['library','一堆还没拆的游戏盒和积灰的手柄'],
}

export function illustratedScenes(scenes:Scene[]):Scene[] {
  const media=new Map(Object.entries(photos))
  for(const [id,kind,title,a,b,percent] of captures) {
    const desc=kind==='poll'?title+'：'+a+' '+percent+'%，'+b+' '+(100-Number(percent))+'%':
      title+'，'+a+'，'+(kind==='order'?'¥':'')+b
    media.set(String(id),[String(id),desc])
  }
  return scenes.map(scene=>{
    const image=media.get(scene.id)
    return image?{...scene,image:'media/extra/'+image[0]+'.webp',imageAlt:image[1]}:scene
  })
}
