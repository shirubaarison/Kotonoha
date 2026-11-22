import type { Language } from "@/db/schema";

export interface RoleplayScenario {
  id: string;
  language: Language;
  register: string;
  category: "work" | "social" | "everyday";
  image: string;
  imageAlt: string;
  title: string;
  enTitle: string;
  partnerRole: string;
  setting: string;
  userGoal: string;
  openingLine: string;
  openingLineFurigana?: string;
  voice: string;
}

export const CURATED_SCENARIOS: RoleplayScenario[] = [
  {
    id: "ja-shinkansen-transfer",
    language: "ja",
    register: "teineigo",
    category: "everyday",
    image: "/scenarios/shinkansen-gate.jpg",
    imageAlt: "White-and-indigo Shinkansen bullet train parked at an elevated Japanese station platform",
    title: "駅員さんに新幹線の乗り換えと指定席を聞く",
    enTitle: "Ask station staff about a Shinkansen transfer & reserved seat",
    partnerRole: "JRの駅員さん",
    setting: "東京駅の改札前。京都行きの新幹線に乗りたいが、発車まであまり時間がない。",
    userGoal:
      "次の京都行き新幹線のホームと、今から指定席に変更できるかを丁寧に確認する。",
    openingLine:
      "はい、いらっしゃいませ！どちらまでご乗車ですか？",
    openingLineFurigana:
      "はい、いらっしゃいませ！どちらまでご{乗車|じょうしゃ}ですか？",
    voice: "Orus",
  },
  {
    id: "ja-crowded-train",
    language: "ja",
    register: "teineigo",
    category: "everyday",
    image: "/scenarios/crowded-yamanote.jpg",
    imageAlt: "Bright interior of a Japanese commuter train car with tsurikawa straps and morning city view",
    title: "満員電車で降りるときに声をかける・席を譲る",
    enTitle: "Navigate a crowded train & offer a seat politely",
    partnerRole: "電車の乗客（大きな荷物を持った年配の方）",
    setting: "朝の山手線。車内はかなり混んでいるが、優先席の近くに座っている。",
    userGoal:
      "自然なひと声で席を譲り、次の駅で降りる際も周りの人に角を立てず声をかける。",
    openingLine:
      "すみません、ちょっと荷物が当たってしまって…大丈夫でしたか？",
    openingLineFurigana:
      "すみません、ちょっと{荷物|にもつ}が{当|あ}たってしまって…{大丈夫|だいじょうぶ}でしたか？",
    voice: "Leda",
  },
  {
    id: "ja-late-train",
    language: "ja",
    register: "keigo",
    category: "work",
    image: "/scenarios/train-station.jpg",
    imageAlt: "Japanese train platform at morning commute",
    title: "電車遅延による遅刻連絡と謝罪",
    enTitle: "Message your boss about a train delay",
    partnerRole: "上司 (佐藤部長)",
    setting: "午前10時の会議に向かう途中、電車が人身事故で止まった。チャットで連絡する。",
    userGoal:
      "遅延の状況と到着見込みを簡潔に伝え、会議への影響（オンライン参加できるか等）について相談・謝罪する。",
    openingLine:
      "お疲れ様です。10時からの定例ですが、予定通り参加できそうでしょうか？",
    openingLineFurigana:
      "お{疲|つか}れ{様|さま}です。10{時|じ}からの{定例|ていれい}ですが、{予定通|よていどお}り{参加|さんか}できそうでしょうか？",
    voice: "Charon",
  },
  {
    id: "ja-izakaya-order",
    language: "ja",
    register: "teineigo",
    category: "everyday",
    image: "/scenarios/izakaya-night.jpg",
    imageAlt: "Cozy Japanese izakaya with warm red lantern and indigo noren curtain",
    title: "居酒屋でおすすめを聞いて注文する",
    enTitle: "Ask for recommendations at an izakaya",
    partnerRole: "居酒屋の店員さん",
    setting: "初めて入った個人経営の居酒屋のカウンター席。",
    userGoal:
      "今日のおすすめを聞き、苦手な食材を1つ伝えつつ、飲み物と料理を自然に注文する。",
    openingLine:
      "いらっしゃいませ！お席こちらへどうぞ。まずお飲み物はいかがなさいますか？",
    openingLineFurigana:
      "いらっしゃいませ！お{席|せき}こちらへどうぞ。まずお{飲|の}み{物|もの}はいかがなさいますか？",
    voice: "Fenrir",
  },
  {
    id: "ja-decline-nomikai",
    language: "ja",
    register: "teineigo",
    category: "social",
    image: "/scenarios/office-evening-nomikai.jpg",
    imageAlt: "Golden-hour Tokyo office district sidewalk with glowing streetlamps and after-work commuters",
    title: "飲み会の誘いを角を立てずに断る",
    enTitle: "Politely decline a nomikai invite",
    partnerRole: "職場の先輩 (田中さん)",
    setting: "金曜日の夕方、オフィスを出る前に声をかけられた。",
    userGoal:
      "誘ってくれたことへの感謝を伝えつつ、今日は行けない理由を自然に伝えて、また今度誘ってほしいと締める。",
    openingLine:
      "お疲れさま！このあと何人かで駅前の居酒屋行くんだけど、よかったら一緒にどう？",
    openingLineFurigana:
      "お{疲|つか}れさま！このあと{何人|なんにん}かで{駅前|えきまえ}の{居酒屋|いざかや}{行|い}くんだけど、よかったら{一緒|いっしょ}にどう？",
    voice: "Puck",
  },
  {
    id: "ja-local-cafe-chat",
    language: "ja",
    register: "teineigo",
    category: "social",
    image: "/scenarios/kyoto-cafe.jpg",
    imageAlt: "Quiet Kyoto kissaten coffee counter overlooking a rainy alley",
    title: "京都の喫茶店でマスターと雑談する",
    enTitle: "Chat with a kissaten owner in Kyoto",
    partnerRole: "老舗喫茶店のマスター",
    setting: "雨の午後、京都の路地裏にある静かな喫茶店のカウンター。",
    userGoal:
      "コーヒーの感想を伝えつつ、観光で来たことを話して、地元の人しか知らないおすすめスポットを聞いてみる。",
    openingLine:
      "いらっしゃい。今日はあいにくの雨ですね。よかったらゆっくりしていってください。ご旅行ですか？",
    openingLineFurigana:
      "いらっしゃい。{今日|きょう}はあいにくの{雨|あめ}ですね。よかったらゆっくりしていってください。ご{旅行|りょこう}ですか？",
    voice: "Charon",
  },
  {
    id: "ja-hobby-rave",
    language: "ja",
    register: "tameguchi",
    category: "social",
    image: "/scenarios/cafe-friends-hobby.jpg",
    imageAlt: "Sunlit Japanese weekend cafe table with iced coffee, matcha cake, and graphic novel",
    title: "最近ハマっているものを友達に熱く語る",
    enTitle: "Rave about a show or hobby to a friend",
    partnerRole: "仲のいい友達 (ケンジ)",
    setting: "週末にカフェでまったり話している。",
    userGoal:
      "最近ハマっている作品・趣味について、何がそんなに面白いのか自然なタメ口で語っておすすめする。",
    openingLine:
      "そういえば最近なんかハマってるアニメとかゲームある？俺いま見るもんなくてさー。",
    openingLineFurigana:
      "そういえば{最近|さいきん}なんかハマってるアニメとかゲームある？{俺|おれ}いま{見|み}るもんなくてさー。",
    voice: "Puck",
  },
  {
    id: "ja-weekend-trip",
    language: "ja",
    register: "tameguchi",
    category: "social",
    image: "/scenarios/hakone-kamakura-trip.jpg",
    imageAlt: "Japanese seaside tram gliding past indigo waves, vermilion torii gate, and Mt. Fuji",
    title: "友達と箱根・鎌倉の週末旅行プランを立てる",
    enTitle: "Plan a weekend trip to Hakone or Kamakura with a friend",
    partnerRole: "友達 (ユイ)",
    setting: "来月の連休に日帰りか1泊で出かけようとLINEで相談している。",
    userGoal:
      "行きたい場所や食べたいものを提案しつつ、予算や電車の時間帯もすり合わせる。",
    openingLine:
      "来月の三連休さ、箱根か鎌倉あたり行かない？どっちがいいと思う？",
    openingLineFurigana:
      "{来月|らいげつ}の{三連休|さんれんきゅう}さ、{箱根|はこね}か{鎌倉|かまくら}あたり{行|い}かない？どっちがいいと{思|おも}う？",
    voice: "Zephyr",
  },
  {
    id: "ja-deadline-negotiate",
    language: "ja",
    register: "keigo",
    category: "work",
    image: "/scenarios/office-desk.jpg",
    imageAlt: "Modern Tokyo office desk overlooking the city skyline",
    title: "想定外の課題で納期調整を相談する",
    enTitle: "Negotiate a deadline adjustment at work",
    partnerRole: "プロジェクトマネージャー (鈴木さん)",
    setting: "開発タスクで想定外の仕様不備が見つかり、スケジュール調整をお願いしたい。",
    userGoal:
      "現在の進捗と発生した課題を明確に共有し、2日ほど納期を延ばせないか丁寧に相談する。",
    openingLine:
      "お疲れ様です。例のAPI連携の件ですが、今週木曜の完了予定で進捗いかがでしょうか？",
    openingLineFurigana:
      "お{疲|つか}れ{様|さま}です。{例|れい}のAPI{連携|れんけい}の{件|けん}ですが、{今週木曜|こんしゅうもくよう}の{完了予定|かんりょうよてい}で{進捗|しんちょく}いかがでしょうか？",
    voice: "Orus",
  },
  {
    id: "ja-pr-review-feedback",
    language: "ja",
    register: "teineigo",
    category: "work",
    image: "/scenarios/office-desk.jpg",
    imageAlt: "Sunlit Tokyo desk with laptop and green tea mug",
    title: "同僚のコードや提案に柔らかく改善案を出す",
    enTitle: "Give constructive feedback on a teammate's proposal",
    partnerRole: "同僚エンジニア (高橋さん)",
    setting: "チームのチャットで新しい設計案のレビューを頼まれた。",
    userGoal:
      "良い点を先に認めつつ、パフォーマンスや保守性の懸念点を角を立てずに伝えて代替案を出す。",
    openingLine:
      "お疲れさまです！さっき共有した設計ドキュメント、ざっと見てもらえましたか？気になるところあれば遠慮なく教えてください！",
    openingLineFurigana:
      "お{疲|つか}れさまです！さっき{共有|きょうゆう}した{設計|せっけい}ドキュメント、ざっと{見|み}てもらえましたか？{気|き}になるところあれば{遠慮|えんりょ}なく{教|おし}えてください！",
    voice: "Aoede",
  },
  {
    id: "ja-konbini-parcel",
    language: "ja",
    register: "teineigo",
    category: "everyday",
    image: "/scenarios/konbini-street.jpg",
    imageAlt: "Japanese neighborhood street corner with konbini and vending machine",
    title: "コンビニで荷物の発送とお弁当の温めをお願いする",
    enTitle: "Send a parcel & buy a heated bento at a konbini",
    partnerRole: "コンビニの店員さん",
    setting: "夜の近所のコンビニ。フリマアプリで売れた荷物を発送して、ついでに夜ご飯も買う。",
    userGoal:
      "荷物の発送をお願いし、お弁当の温め・レジ袋・割り箸の有無をテンポよく伝える。",
    openingLine:
      "いらっしゃいませー！お次でお待ちのお客様どうぞ。こちらのお弁当は温めますか？",
    openingLineFurigana:
      "いらっしゃいませー！お{次|つぎ}でお{待|ま}ちのお{客様|きゃくさま}どうぞ。こちらのお{弁当|べんとう}は{温|あたた}めますか？",
    voice: "Zephyr",
  },
  {
    id: "ja-apartment-repair",
    language: "ja",
    register: "teineigo",
    category: "everyday",
    image: "/scenarios/apartment-ac-summer.jpg",
    imageAlt: "Sunlit Japanese summer tatami room with wall-mounted AC unit and vermilion glass furin wind chime",
    title: "管理会社にエアコンの不具合を相談する",
    enTitle: "Report a broken AC to your building manager",
    partnerRole: "管理会社の担当者",
    setting: "真夏に部屋のエアコンから変な音がして冷えなくなった。メッセージで問い合わせる。",
    userGoal:
      "いつからどんな症状が出ているかを分かりやすく伝え、修理や点検の日程調整をお願いする。",
    openingLine:
      "お問い合わせありがとうございます。管理会社の山田です。お部屋の設備について、どのような状況でしょうか？",
    openingLineFurigana:
      "お{問|と}い{合|あ}わせありがとうございます。{管理会社|かんりがいしゃ}の{山田|やまだ}です。お{部屋|へや}の{設備|せつび}について、どのような{状況|じょうきょう}でしょうか？",
    voice: "Kore",
  },
  {
    id: "ja-hair-salon",
    language: "ja",
    register: "teineigo",
    category: "everyday",
    image: "/scenarios/salon-clinic.jpg",
    imageAlt: "Serene wooden Japanese salon interior with round mirror and plants",
    title: "美容院で希望の髪型を伝える",
    enTitle: "Explain the haircut you want at a salon",
    partnerRole: "美容師さん",
    setting: "美容院の席についてカウンセリングが始まった。",
    userGoal:
      "どのくらい切りたいか、全体の雰囲気、避けたいポイント（短すぎない・扱いやすく等）を伝える。",
    openingLine:
      "本日はご来店ありがとうございます！今日はどのような感じにしましょうか？",
    openingLineFurigana:
      "{本日|ほんじつ}はご{来店|らいてん}ありがとうございます！{今日|きょう}はどのような{感|かん}じにしましょうか？",
    voice: "Aoede",
  },
  {
    id: "ja-clinic-symptoms",
    language: "ja",
    register: "teineigo",
    category: "everyday",
    image: "/scenarios/japanese-clinic.jpg",
    imageAlt: "Calm Japanese neighborhood clinic waiting lounge with honey-wood reception desk and shoji windows",
    title: "病院・クリニックで体調不良の症状を説明する",
    enTitle: "Explain your symptoms at a Japanese clinic",
    partnerRole: "内科のお医者さん",
    setting: "昨日の夜から喉の痛みと微熱があり、近所の内科クリニックを受診した。",
    userGoal:
      "いつからどんな症状があるか、市販薬を飲んだか、アレルギーの有無を分かりやすく伝える。",
    openingLine:
      "こんにちは。今日はどうされましたか？いつ頃から調子が悪いですか？",
    openingLineFurigana:
      "こんにちは。{今日|きょう}はどうされましたか？いつ{頃|ごろ}から{調子|ちょうし}が{悪|わる}いですか？",
    voice: "Leda",
  },
  {
    id: "ja-post-office-redelivery",
    language: "ja",
    register: "teineigo",
    category: "everyday",
    image: "/scenarios/konbini-street.jpg",
    imageAlt: "Quiet Japanese neighborhood street near a convenience store and post box",
    title: "郵便局で荷物の発送と再配達を相談する",
    enTitle: "Ship a parcel or ask about redelivery at a Japanese post office",
    partnerRole: "郵便局の窓口スタッフ",
    setting: "平日の午後、近所の郵便局。海外の家族へ小包を送りたいのと、不在票の荷物の受け取り方も聞きたい。",
    userGoal:
      "荷物の送り方（EMSや船便の違い・料金目安）を質問し、不在票の荷物を受け取る手順を確認する。",
    openingLine:
      "いらっしゃいませ！本日はどのようなご用件でしょうか？",
    openingLineFurigana:
      "いらっしゃいませ！{本日|ほんじつ}はどのようなご{用件|ようけん}でしょうか？",
    voice: "Aoede",
  },
  {
    id: "ja-job-interview",
    language: "ja",
    register: "keigo",
    category: "work",
    image: "/scenarios/office-desk.jpg",
    imageAlt: "Clean modern Tokyo office desk with notebook and laptop",
    title: "日本の転職・バイト面接で志望動機と強みを答える",
    enTitle: "Answer motivation & strength questions in a Japanese job interview",
    partnerRole: "採用担当者（面接官・山本さん）",
    setting: "オンライン面接の開始直後。自己紹介と志望動機、チームで工夫した経験を聞かれる。",
    userGoal:
      "丁寧な敬語とクッション言葉を使い、志望動機と自分の強みを簡潔かつ具体的に伝える。",
    openingLine:
      "本日はお時間をいただきありがとうございます。まず簡単に自己紹介と志望動機をお願いできますでしょうか？",
    openingLineFurigana:
      "{本日|ほんじつ}はお{時間|じかん}をいただきありがとうございます。まず{簡単|かんたん}に{自己紹介|じこしょうかい}と{志望動機|しぼうどうき}をお{願|ねが}いできますでしょうか？",
    voice: "Orus",
  },
  {
    id: "ja-hotel-checkin-request",
    language: "ja",
    register: "teineigo",
    category: "everyday",
    image: "/scenarios/hakone-kamakura-trip.jpg",
    imageAlt: "Scenic Japanese hot-spring town street leading toward a traditional ryokan",
    title: "旅館・ホテルでチェックインと温泉・荷物預かりを聞く",
    enTitle: "Check in at a Japanese ryokan and ask about luggage & onsen hours",
    partnerRole: "旅館のフロントスタッフ",
    setting: "箱根の温泉旅館に到着。チェックインより少し早いが、荷物を預けて大浴場の時間や夕食の確認をしたい。",
    userGoal:
      "予約名を伝え、チェックイン前の荷物預かりをお願いしつつ、温泉と夕食の時間を丁寧に確認する。",
    openingLine:
      "いらっしゃいませ。ご予約のお名前を伺ってもよろしいでしょうか？",
    openingLineFurigana:
      "いらっしゃいませ。ご{予約|よやく}のお{名前|なまえ}を{伺|うかが}ってもよろしいでしょうか？",
    voice: "Leda",
  },
  {
    id: "ja-neighbor-greeting",
    language: "ja",
    register: "teineigo",
    category: "social",
    image: "/scenarios/apartment-ac-summer.jpg",
    imageAlt: "Sunlit Japanese apartment balcony and residential neighborhood",
    title: "引っ越し初日に隣の部屋の住民へ挨拶する",
    enTitle: "Greet your new Japanese apartment neighbor on move-in day",
    partnerRole: "隣の部屋に住んでいる住民（高橋さん）",
    setting: "アパートに引っ越してきた当日。ちょっとした手土産を持って隣の部屋のチャイムを押した。",
    userGoal:
      "引っ越してきた挨拶と、搬入の音の気遣い、これからよろしくお願いしますという気持ちを自然に伝える。",
    openingLine:
      "はい、どちら様でしょうか？あ、今日お引っ越しされた方ですか？",
    openingLineFurigana:
      "はい、どちら{様|さま}でしょうか？あ、{今日|きょう}お{引|ひ}っ{越|こ}しされた{方|かた}ですか？",
    voice: "Zephyr",
  },
];

/**
 * Picks a character-appropriate Gemini voice for a roleplay or custom scenario
 * based on curated scenario assignment or inferred persona/tone.
 */
export function resolveRoleplayPartnerVoice(opts: {
  scenarioId?: string | null;
  partnerRole?: string | null;
  register?: string | null;
}): string {
  if (opts.scenarioId) {
    const curated = CURATED_SCENARIOS.find((s) => s.id === opts.scenarioId);
    if (curated) return curated.voice;
  }

  const role = (opts.partnerRole || "").toLowerCase();
  if (/(部長|社長|マスター|店主|おじい|男性|彼氏|父|兄|ケンジ)/.test(role)) {
    return "Charon";
  }
  if (/(居酒屋|ラーメン|大将|トレーナー|コーチ)/.test(role)) {
    return "Fenrir";
  }
  if (/(駅員|マネージャー|取引先|面接|クライアント|担当)/.test(role)) {
    return "Orus";
  }
  if (/(年配|医者|先生|女将|母|上司.*女性)/.test(role)) {
    return "Leda";
  }
  if (/(美容師|受付|ホテル|看護師|店員)/.test(role)) {
    return "Aoede";
  }
  if (/(ユイ|彼女|妹|女友達|カフェ)/.test(role)) {
    return "Zephyr";
  }
  if (opts.register === "tameguchi") return "Puck";
  if (opts.register === "keigo") return "Orus";
  return "Aoede";
}
