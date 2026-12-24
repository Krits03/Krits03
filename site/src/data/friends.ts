export type Friend = {
  name: string
  desc: string
  link: string
  avatar?: string
  author?: string
}

export type FriendGroup = {
  name: string
  desc?: string
  entries: Friend[]
}

/** 本站用于互换友链的信息 */
export const MY_LINK: Friend = {
  name: "Kr.Zhan",
  desc: "wKr 的个人博客，分享知识、记录实践，一名开源爱好者。",
  link: "https://site.kr-zhan.top/",
  avatar:
    "https://weavatar.com/avatar/66eb9d166e7d453d0cc9a01e460860df84d8b8b5683869607e58fbcf58b32f95?s=160",
  author: "wKr",
}

export const FRIEND_GROUPS: FriendGroup[] = [
  {
    name: "Clarity",
    desc: "主题作者。",
    entries: [
      {
        name: "纸鹿摸鱼处",
        desc: "纸鹿至麓不知路，支炉制露不止漉",
        link: "https://blog.zhilu.site/",
        avatar:
          "https://weavatar.com/avatar/47c0f2e82b76d9b10eb3023df9e02e4e3fdbeaf5b74b842063f207971e7fbe7b?s=160",
        author: "纸鹿本鹿",
      },
    ],
  },
  {
    name: "网上邻居",
    desc: "哔哔~~电波通讯中，欢迎常来串门。",
    entries: [
      {
        name: "Yulliil 游离域",
        desc: "今日はうまく笑えたかな？",
        link: "https://yulliil.moe/blog/",
        avatar: "https://yulliil.moe/blog/assets/yulliil.jpg",
        author: "Yulliil",
      },
      {
        name: "雨后初晴社",
        desc: "雨中，听雨声轻灵。雨后，赏水木清华。聆听这广阔天地，感受那动人瞬间。",
        link: "https://www.rainafter.cn",
        avatar: "https://image.rainafter.cn/i/2025/03/08/67cbf3ae27bed.jpg",
        author: "宇文Teacher",
      },
      {
        name: "史帙Daybook",
        desc: "史帙的个人知识库，记录技术实践、博客开发与生活随笔。",
        link: "https://daybook.page/",
        avatar: "https://daybook.page/attachments/picture/shelby.jpg",
        author: "史帙",
      },
    ],
  },
]
