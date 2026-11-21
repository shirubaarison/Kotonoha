export interface SnsScenario {
  id: string;
  title: string;
  enTitle: string;
  relationship: "友達" | "先輩・職場" | "グループ" | "知り合ったばかり" | "SNS DM";
  toneLabel: string;
  register: "tameguchi" | "teineigo" | "keigo";
  partnerName: string;
  partnerAvatar: string;
  partnerRole: string;
  setting: string;
  userGoal: string;
  openingBubbles: string[];
  quickStamps: string[];
}

export const SNS_SCENARIOS: SnsScenario[] = [
  {
    id: "line-weekend-plans",
    title: "友達と週末ランチの予定を決める",
    enTitle: "Making weekend lunch plans with a close friend",
    relationship: "友達",
    toneLabel: "カジュアルLINE（タメ口）",
    register: "tameguchi",
    partnerName: "みさき",
    partnerAvatar: "み",
    partnerRole: "仲のいい日本人の友達",
    setting: "木曜の夜。週末に渋谷あたりでランチしようと話しているが、日時とお店がまだ決まっていない。",
    userGoal: "自然なカジュアルLINE（短い文・〜・絵文字など）で曜日・時間・食べたいものを決める。",
    openingBubbles: [
      "おつかれ〜！",
      "今週末のランチって土曜と日曜どっちが空いてる？🍝",
      "渋谷らへんで探そうと思ってるんだけど！",
    ],
    quickStamps: ["おつかれ〜！", "了解！", "それなw", "ありがとう🙏", "楽しみ！"],
  },
  {
    id: "line-senpai-shift",
    title: "職場・バイトの先輩に遅刻・シフト相談",
    enTitle: "Texting a senpai/manager about running late or a shift",
    relationship: "先輩・職場",
    toneLabel: "やわらかい職場LINE敬語",
    register: "keigo",
    partnerName: "高橋先輩",
    partnerAvatar: "高",
    partnerRole: "職場・バイト先の優しい先輩",
    setting: "出勤前。電車が遅延していて15分ほど遅れそうなのと、来週のシフト変更を相談したい。",
    userGoal: "硬すぎるメール調ではなく、日本の職場LINEらしい「やわらかい敬語」（お疲れ様です！・🙇‍♂️など）で連絡する。",
    openingBubbles: [
      "お疲れ様です！",
      "今日10時からでしたよね？準備進めて待ってます〜",
    ],
    quickStamps: ["お疲れ様です！", "承知しました🙇‍♂️", "ありがとうございます！", "すみません💦"],
  },
  {
    id: "line-reschedule-cancel",
    title: "急な体調不良で約束をリスケする",
    enTitle: "Rescheduling a hangout last-minute without sounding cold",
    relationship: "友達",
    toneLabel: "気遣いカジュアルLINE",
    register: "tameguchi",
    partnerName: "けんた",
    partnerAvatar: "け",
    partnerRole: "大学の友達",
    setting: "今日の夜に飲みに行く約束だったが、朝から少し熱っぽくて行けなくなってしまった。",
    userGoal: "ドタキャンの申し訳なさを自然に伝えつつ、来週以降の埋め合わせを提案する。",
    openingBubbles: [
      "おはよー！",
      "今日19時に新宿駅で大丈夫だよね？",
      "楽しみにしてた居酒屋予約しといたよ🍻",
    ],
    quickStamps: ["本当にごめん💦", "埋め合わせさせて！", "ありがとう🙏", "また連絡するね"],
  },
  {
    id: "line-new-acquaintance",
    title: "知り合ったばかりの人と距離を縮める",
    enTitle: "Texting someone you just met & softening formality",
    relationship: "知り合ったばかり",
    toneLabel: "丁寧→ゆる敬語LINE",
    register: "teineigo",
    partnerName: "はるか",
    partnerAvatar: "は",
    partnerRole: "イベントでLINE交換した同世代の人",
    setting: "昨日の交流イベントで仲良くなり、LINEを交換した翌日。共通の趣味（カフェ巡り・映画）で盛り上がりたい。",
    userGoal: "硬すぎない丁寧なLINEで会話を広げ、タイミングを見て「敬語外しませんか？」と距離を縮める。",
    openingBubbles: [
      "昨日はありがとうございました！😊",
      "お話できてすごく楽しかったです！",
      "またゆっくりカフェとか行けたら嬉しいです〜",
    ],
    quickStamps: ["こちらこそ！😊", "ぜひぜひ！", "わかる〜", "敬語なしでも大丈夫ですよ！"],
  },
  {
    id: "line-group-nomikai",
    title: "グループLINEで飲み会の日程を調整する",
    enTitle: "Coordinating a group dinner in a LINE group chat",
    relationship: "グループ",
    toneLabel: "グループLINE（空気読み）",
    register: "teineigo",
    partnerName: "幹事・りょう",
    partnerAvatar: "幹",
    partnerRole: "サークル・職場の飲み会幹事",
    setting: "6人のグループLINE。来月の送別会の日程と場所を決めているところ。",
    userGoal: "幹事への感謝を添えながら、自分の都合（金曜OK・予算感など）を簡潔に返信する。",
    openingBubbles: [
      "みなさんお疲れ様です！来月の送別会の件です🙌",
      "候補日：①来週金曜 19:30〜 ②再来週木曜 19:00〜",
      "行ける日と苦手な食べ物あれば教えてください〜！",
    ],
    quickStamps: ["幹事ありがとうございます🙏", "①で大丈夫です！", "どちらでもOKです✨", "了解です！"],
  },
  {
    id: "sns-mercari-dm",
    title: "メルカリ・XのDMで丁寧にやり取りする",
    enTitle: "Polite SNS DM / Mercari marketplace negotiation",
    relationship: "SNS DM",
    toneLabel: "SNS・フリマ丁寧文",
    register: "teineigo",
    partnerName: "出品者・あおい",
    partnerAvatar: "出",
    partnerRole: "メルカリの出品者",
    setting: "ずっと欲しかった限定カメラバッグが出品されている。状態の確認と、少しだけ値下げ可能か聞いてみたい。",
    userGoal: "「コメント失礼します」など日本のフリマ・SNS特有の礼儀を押さえて、感じよく質問＆交渉する。",
    openingBubbles: [
      "ご覧いただきありがとうございます！",
      "気になる点があればお気軽にコメントください😊",
    ],
    quickStamps: ["コメント失礼します！", "ありがとうございます🙇", "購入させていただきます！"],
  },
];
