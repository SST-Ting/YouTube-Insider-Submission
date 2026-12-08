import { formats, topics, type Channel, type Video } from './model';
export const channels: Channel[] = [
  { id: 'pixel', name: { en: 'Pixel Lab', 'zh-Hant': '像素研究室' }, handle: 'pixel-lab-demo', initials: 'P', subscribers: 128000, color: 'var(--chart-1)' },
  { id: 'next', name: { en: 'Next Tech', 'zh-Hant': '下一站科技' }, handle: 'next-tech-demo', initials: 'N', subscribers: 86000, color: 'var(--chart-2)' },
  { id: 'daily', name: { en: 'Everyday Digital', 'zh-Hant': '日常數位' }, handle: 'daily-digital-demo', initials: 'D', subscribers: 64000, color: 'var(--chart-3)' },
];
const titles = {
  ai: { en: ['5 AI tools I actually use every day', 'My AI editing workflow: one month later', 'Free vs paid AI: what really changes?', 'The new AI update, explained'], 'zh-Hant': ['每天真正用得上的 5 個 AI 工具', 'AI 剪片流程，一個月真實使用心得', '免費 vs 付費 AI：差別到底在哪？', '這次 AI 更新，重點一次看懂'] },
  phones: { en: ['Take better phone photos in 10 minutes', 'A week with the new flagship phone', 'Two phones. One everyday camera test.', 'What is next for smartphone cameras?'], 'zh-Hant': ['十分鐘學會更好看的手機攝影', '新旗艦手機，一星期真實使用心得', '兩部手機，同一個日常拍攝測試', '手機相機的下一步，值得期待嗎？'] },
  cameras: { en: ['A beginner guide to cinematic light', 'My compact camera setup for creators', 'Small camera vs smartphone: a real test', 'The camera features you can skip'], 'zh-Hant': ['新手也能學會的電影感打光', '創作者的輕便相機組合，實際體驗', '輕便相機 vs 手機：真實場景比較', '這些相機新功能，你真的需要嗎？'] },
  workflow: { en: ['7 small upgrades for a calmer desk', 'My creative project system: a month later', 'Which editing app fits your workflow?', 'A simpler way to create every day'], 'zh-Hant': ['讓桌面更舒服的 7 個小升級', '創作專案管理系統，一個月實測', '哪款剪片工具更適合你的工作流程？', '每天創作，可以更簡單'] },
};
export const videos: Video[] = channels.flatMap((channel, ci) => Array.from({ length: 24 }, (_, i) => {
  const topic = topics[(i + ci) % topics.length]; const fi = (Math.floor(i / 4) + ci) % 4;
  const published = new Date(Date.UTC(2026, 9, 29 - i * 14 - ci, [1, 5, 10, 16][(i + ci) % 4]));
  const views = Math.round((12000 + ((i * 7919 + ci * 4261) % 76000)) * (fi === 0 ? 1.6 : 1) * (ci === 0 ? 1.35 : 1));
  return { id: channel.id + '-' + i, channelId: channel.id, title: { en: titles[topic].en[fi] + (i >= 16 ? ' · revisited' : i >= 8 ? ' · practical guide' : ''), 'zh-Hant': titles[topic]['zh-Hant'][fi] + (i >= 16 ? '・再體驗' : i >= 8 ? '・實用篇' : '') }, topic, format: formats[fi], duration: [148, 354, 632, 1086, 1904][(i + ci * 2) % 5] + i, publishedAt: published.toISOString(), views, likes: i === 5 ? null : Math.round(views * (0.023 + (i % 4) * 0.007)), comments: i === 9 ? null : Math.round(views * 0.0017), thumbnail: '/insider/' + topic + '-' + (fi % 2) + '.svg', titleStyle: fi === 2 ? 'comparison' : fi === 3 ? 'question' : fi === 0 && (topic === 'ai' || topic === 'workflow') ? 'list' : fi === 0 ? 'howto' : 'review' };
}));
