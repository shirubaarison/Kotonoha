export interface RegisterShiftDrill {
  id: string;
  sourceRegister: "tameguchi" | "teineigo" | "keigo";
  targetRegister: "tameguchi" | "teineigo" | "keigo";
  situation: string;
  sourceText: string;
  sourceFurigana: string;
}

export interface SceneDrill {
  id: string;
  title: string;
  image: string;
  imageAlt: string;
  prompt: string;
  vocabSparks: string[];
}

export const REGISTER_SHIFT_DRILLS: RegisterShiftDrill[] = [
  {
    id: "shift-late-casual-to-keigo",
    sourceRegister: "tameguchi",
    targetRegister: "keigo",
    situation: "友達へのLINEを、上司へのビジネスチャットに書き換える",
    sourceText: "ごめん！電車が止まってて15分くらい遅れそう。先に始めてて！",
    sourceFurigana:
      "ごめん！{電車|でんしゃ}が{止|と}まってて15{分|ふん}くらい{遅|おく}れそう。{先|さき}に{始|はじ}めてて！",
  },
  {
    id: "shift-decline-casual-to-teineigo",
    sourceRegister: "tameguchi",
    targetRegister: "teineigo",
    situation: "仲の良い友達への断り方を、職場の先輩向けに書き換える",
    sourceText: "誘ってくれてありがと！でも今日はちょっと疲れてるからやめとく。また今度行こうね。",
    sourceFurigana:
      "{誘|さそ}ってくれてありがと！でも{今日|きょう}はちょっと{疲|つか}れてるからやめとく。また{今度|こんど}{行|い}こうね。",
  },
  {
    id: "shift-review-keigo-to-casual",
    sourceRegister: "keigo",
    targetRegister: "tameguchi",
    situation: "丁寧な依頼メールを、親しい友達に頼むときのタメ口に書き換える",
    sourceText: "お忙しいところ恐れ入りますが、先ほどお送りした資料をご確認いただけますでしょうか。",
    sourceFurigana:
      "お{忙|いそが}しいところ{恐|おそ}れ{入|い}りますが、{先|さき}ほどお{送|おく}りした{資料|しりょう}をご{確認|かくにん}いただけますでしょうか。",
  },
  {
    id: "shift-thanks-casual-to-keigo",
    sourceRegister: "tameguchi",
    targetRegister: "keigo",
    situation: "お礼のメッセージを、取引先や目上の人向けに書き換える",
    sourceText: "昨日はほんとにありがとう！すごく助かったよ。また何かあったらよろしく！",
    sourceFurigana:
      "{昨日|きのう}はほんとにありがとう！すごく{助|たす}かったよ。また{何|なに}かあったらよろしく！",
  },
  {
    id: "shift-reschedule-teineigo-to-keigo",
    sourceRegister: "teineigo",
    targetRegister: "keigo",
    situation: "同僚への日程変更のお願いを、クライアント向けの敬語に書き換える",
    sourceText: "すみません、明日の打ち合わせなんですが、急用が入ってしまって来週に変更できますか？",
    sourceFurigana:
      "すみません、{明日|あした}の{打|う}ち{合|あ}わせなんですが、{急用|きゅうよう}が{入|はい}ってしまって{来週|らいしゅう}に{変更|へんこう}できますか？",
  },
  {
    id: "shift-recommend-keigo-to-teineigo",
    sourceRegister: "keigo",
    targetRegister: "teineigo",
    situation: "硬い表現を、カフェや職場で自然に使える丁寧語に書き換える",
    sourceText: "先週末に京都へ参りました折、大変趣のある喫茶店に立ち寄りました。",
    sourceFurigana:
      "{先週末|せんしゅうまつ}に{京都|きょうと}へ{参|まい}りました{折|おり}、{大変|たいへん}{趣|おもむき}のある{喫茶店|きっさてん}に{立|た}ち{寄|よ}りました。",
  },
];

export const SCENE_DRILLS: SceneDrill[] = [
  {
    id: "scene-kyoto-rain",
    title: "雨の京都の喫茶店",
    image: "/scenarios/kyoto-cafe.jpg",
    imageAlt: "Quiet Kyoto kissaten coffee counter overlooking a rainy alley",
    prompt: "窓の外の雨や店の空気感、コーヒーの香りなどを想像して2〜4文で描写してみよう。",
    vocabSparks: ["しとしと", "湯気", "落ち着いた", "ひと息つく"],
  },
  {
    id: "scene-shinkansen-morning",
    title: "朝の新幹線ホーム",
    image: "/scenarios/shinkansen-gate.jpg",
    imageAlt: "White-and-indigo Shinkansen bullet train at a bright Japanese station platform",
    prompt: "出発前のワクワク感やホームの雰囲気を2〜4文で書いてみよう。",
    vocabSparks: ["ホーム", "発車", "ワクワクする", "旅立ち"],
  },
  {
    id: "scene-summer-tatami",
    title: "風鈴の鳴る夏の部屋",
    image: "/scenarios/apartment-ac-summer.jpg",
    imageAlt: "Sunlit Japanese summer tatami room with a red glass furin wind chime",
    prompt: "夏の午後の静けさや風鈴の音、部屋の涼しさを2〜4文で表現してみよう。",
    vocabSparks: ["風鈴", "涼しい", "昼下がり", "のんびり"],
  },
  {
    id: "scene-izakaya-alley",
    title: "夕暮れの居酒屋横丁",
    image: "/scenarios/izakaya-night.jpg",
    imageAlt: "Twilight Japanese izakaya storefront with glowing vermilion lantern",
    prompt: "仕事終わりにのれんをくぐる瞬間や、お店の雰囲気を2〜4文で書いてみよう。",
    vocabSparks: ["赤提灯", "のれん", "仕事終わり", "ほっとする"],
  },
  {
    id: "scene-hakone-tram",
    title: "海辺の電車と富士山",
    image: "/scenarios/hakone-kamakura-trip.jpg",
    imageAlt: "Green seaside tram passing ocean waves, vermilion torii gate, and Mt. Fuji",
    prompt: "車窓から見える景色や週末の小旅行の気分を2〜4文で描写してみよう。",
    vocabSparks: ["車窓", "潮風", "くっきり", "小旅行"],
  },
  {
    id: "scene-konbini-dusk",
    title: "夕方の住宅街とコンビニ",
    image: "/scenarios/konbini-street.jpg",
    imageAlt: "Quiet Japanese residential corner with glowing konbini and vending machine",
    prompt: "帰り道の懐かしい空気感や、ふとコンビニに寄りたくなる気持ちを2〜4文で書いてみよう。",
    vocabSparks: ["夕暮れ", "帰り道", "つい寄ってしまう", "明かり"],
  },
];

export interface ReactionDrill {
  id: string;
  tag: string;
  author: string;
  post: string;
  cue: string;
}

export const REACTION_DRILLS: ReactionDrill[] = [
  {
    id: "react-late-konbini",
    tag: "SNSへの返信",
    author: "ともや（友達）",
    post: "夜11時に仕事終わってコンビニ寄ったら、新作プリンとからあげクンがこっち見てた。ダイエット中なのに両方買ってしまった…みんななら我慢できる？",
    cue: "共感やツッコミ、自分ならどうするかを日本語で2〜3文返してみよう。",
  },
  {
    id: "react-weekend-phone",
    tag: "相談に答える",
    author: "ゆい（同僚）",
    post: "最近、せっかくの休みなのにスマホばっかり見て一日が終わっちゃうんだよね。お金をかけずにリフレッシュできる休日の過ごし方、何かおすすめある？",
    cue: "自分の経験やおすすめの過ごし方を日本語で2〜3文提案してみよう。",
  },
  {
    id: "react-rainy-commute",
    tag: "励ます・アイデア",
    author: "たくみ",
    post: "朝から土砂降りで靴の中までびしょ濡れ。電車もぎゅうぎゅうですでに帰りたい…。雨の日にちょっとでも気分を上げる工夫って何かしてる？",
    cue: "労いのひとことと、雨の日の小さな楽しみ方を2〜3文で書いてみよう。",
  },
  {
    id: "react-three-day-trip",
    tag: "おすすめの提案",
    author: "あかり",
    post: "来月やっと3連休が取れそう！温泉でのんびり過ごすか、初めて行く街でグルメ食べ歩きするかめちゃくちゃ迷ってるんだよね。",
    cue: "どちらかをおすすめする理由や、自分の好みを2〜3文で伝えてみよう。",
  },
  {
    id: "react-remote-work",
    tag: "共感・あるある",
    author: "けんじ",
    post: "在宅勤務って昼休みに洗濯もできて最高なんだけど、ふと気づいたら朝から晩まで誰とも声を出して話してない日があってちょっと笑った。",
    cue: "共感のリアクションや、自分の仕事・勉強あるあるを2〜3文で書いてみよう。",
  },
  {
    id: "react-story-cat",
    tag: "物語の続きを書く",
    author: "ショートストーリー",
    post: "終電を逃した駅のホームで、見知らぬ黒猫がベンチの隣に座ってきた。よく見ると、首輪に小さな折り紙のメモが結ばれている——。",
    cue: "この続きを自由に2〜3文書いてみよう（メモの中身や主人公の行動など）。",
  },
  {
    id: "react-morning-habit",
    tag: "コツを教える",
    author: "みほ",
    post: "早起きして朝活を始めたいのに、アラームを止めて二度寝する毎日…。三日坊主にならずに習慣を続けるコツがあったら教えてほしい！",
    cue: "習慣を続けるための小さな工夫や励ましを2〜3文で書いてみよう。",
  },
  {
    id: "react-cafe-counter",
    tag: "ひとこと感想",
    author: "りな",
    post: "お気に入りのカフェ、今日は満席で仕方なく窓際のカウンター席へ。でも意外と落ち着くし読書もはかどった。たまにはいつもと違う選択もいいかもね。",
    cue: "共感や、自分が「いつもと違う選択をしてよかったこと」を2〜3文で書いてみよう。",
  },
];
