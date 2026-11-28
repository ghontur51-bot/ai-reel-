import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type {
  CartoonAction,
  CartoonCamera,
  CartoonEmotion,
  CartoonEnvironment,
  CartoonProp,
  NicheId,
  StoryCharacter,
  TrendSource,
  TrendTopic,
  VideoScene,
  VideoScript,
  VisualMotif,
} from '../src/types/workflow.ts';

function getGeminiClient(timeoutMs = 45000): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      timeout: timeoutMs,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const NICHE_LABELS: Record<NicheId, string> = {
  'tech-ai':
    'breakthrough artificial intelligence models, consumer tech launches, robotics, and major software announcements',
  'viral-internet':
    'viral internet culture phenomena, creator economy stories, trending memes, and social platform shifts',
  'ai-tools':
    'newly released free AI tools, developer workflows, coding agents, and viral productivity breakthroughs',
  'science-future':
    'mind-blowing space discoveries, quantum computing milestones, biotech breakthroughs, and clean energy news',
  'bengali-moral':
    'emotionally gripping, realistic Bengali social & psychological moral short stories with twists and life lessons',
  'food-making':
    'fast, appetizing step-by-step viral recipes, street food twists, and 2D animated culinary prep',
  'madhyamik-imp':
    'West Bengal Madhyamik 2027 high-probability board exam important questions revealed through a relatable student story in pure Bengali',
};

interface LiveFeedItem {
  title: string;
  url: string;
  sourceName: string;
  metric: string;
  snippet?: string;
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

async function fetchHackerNewsTop(limit = 10): Promise<LiveFeedItem[]> {
  try {
    const idsRes = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json', {
      signal: AbortSignal.timeout(4500),
    });
    if (!idsRes.ok) return [];
    const ids = (await idsRes.json()) as number[];
    const topIds = ids.slice(0, limit);

    const stories = await Promise.all(
      topIds.map(async (id) => {
        try {
          const r = await fetch(
            `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
            { signal: AbortSignal.timeout(3500) }
          );
          if (!r.ok) return null;
          return (await r.json()) as {
            title?: string;
            url?: string;
            score?: number;
            descendants?: number;
          };
        } catch {
          return null;
        }
      })
    );

    return stories
      .filter((s): s is NonNullable<typeof s> => Boolean(s?.title))
      .map((s) => ({
        title: s.title!,
        url: s.url || 'https://news.ycombinator.com',
        sourceName: 'Hacker News',
        metric: `${s.score ?? 0} points · ${s.descendants ?? 0} comments`,
      }));
  } catch {
    return [];
  }
}

async function fetchGoogleTrendsRss(): Promise<LiveFeedItem[]> {
  try {
    const res = await fetch('https://trends.google.com/trending/rss?geo=US', {
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const xml = await res.text();

    const items: LiveFeedItem[] = [];
    const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
    for (const block of itemMatches.slice(0, 12)) {
      const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
      const trafficMatch = block.match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/);
      const newsTitleMatch = block.match(
        /<ht:news_item_title>([\s\S]*?)<\/ht:news_item_title>/
      );
      const newsUrlMatch = block.match(
        /<ht:news_item_url>([\s\S]*?)<\/ht:news_item_url>/
      );

      const topic = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
      const newsTitle = newsTitleMatch ? decodeXmlEntities(newsTitleMatch[1]) : '';
      const url = newsUrlMatch ? decodeXmlEntities(newsUrlMatch[1]) : '';
      const traffic = trafficMatch ? decodeXmlEntities(trafficMatch[1]) : 'Trending';

      if (topic) {
        items.push({
          title: newsTitle ? `${topic}: ${newsTitle}` : topic,
          url: url || `https://trends.google.com/trends/explore?q=${encodeURIComponent(topic)}`,
          sourceName: 'Google Trends US',
          metric: `${traffic} searches`,
          snippet: newsTitle
            ? `Trending search spike (${traffic}) around ${topic}: ${newsTitle}.`
            : `Surging US search interest (${traffic}) for ${topic}.`,
        });
      }
    }
    return items;
  } catch {
    return [];
  }
}

async function fetchLobstersHottest(limit = 8): Promise<LiveFeedItem[]> {
  try {
    const res = await fetch('https://lobste.rs/hottest.json', {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return [];
    const items = (await res.json()) as Array<{
      title?: string;
      url?: string;
      short_id_url?: string;
      score?: number;
      comment_count?: number;
    }>;
    return items
      .filter((s) => Boolean(s.title))
      .slice(0, limit)
      .map((s) => ({
        title: s.title!,
        url: s.url || s.short_id_url || 'https://lobste.rs',
        sourceName: 'Lobsters',
        metric: `${s.score ?? 0} score · ${s.comment_count ?? 0} comments`,
      }));
  } catch {
    return [];
  }
}

async function fetchDevToTop(niche: NicheId): Promise<LiveFeedItem[]> {
  const tagMap: Record<NicheId, string> = {
    'tech-ai': 'ai',
    'viral-internet': 'webdev',
    'ai-tools': 'opensource',
    'science-future': 'future',
    'bengali-moral': 'story',
    'food-making': 'cooking',
    'madhyamik-imp': 'education',
  };
  const tag = tagMap[niche] || 'ai';
  try {
    const res = await fetch(
      `https://dev.to/api/articles?tag=${encodeURIComponent(tag)}&top=3&per_page=8`,
      { signal: AbortSignal.timeout(3000) }
    );
    if (!res.ok) return [];
    const items = (await res.json()) as Array<{
      title?: string;
      description?: string;
      url?: string;
      public_reactions_count?: number;
      comments_count?: number;
    }>;
    return items
      .filter((a) => Boolean(a.title && a.url))
      .map((a) => ({
        title: a.title!,
        url: a.url!,
        sourceName: 'DEV Community',
        metric: `${a.public_reactions_count ?? 0} reactions · ${a.comments_count ?? 0} comments`,
        snippet: a.description?.trim() || undefined,
      }));
  } catch {
    return [];
  }
}

async function fetchLiveInternetTrends(niche: NicheId): Promise<LiveFeedItem[]> {
  const [hn, gtrends, lobsters, devto] = await Promise.all([
    fetchHackerNewsTop(10),
    fetchGoogleTrendsRss(),
    fetchLobstersHottest(8),
    fetchDevToTop(niche),
  ]);
  return [...hn, ...lobsters, ...devto, ...gtrends];
}

const BENGALI_MORAL_TOPICS: Array<{
  category: string;
  headline: string;
  angle: string;
  summary: string;
  keyStat: string;
  hookIdea: string;
}> = [
  {
    category: 'মানবিকতা ও সহানুভূতি',
    headline: 'রাতের শেষ ট্রেনে পড়ে থাকা একটা পুরনো টিফিন বক্স',
    angle: 'যাকে সবাই স্বার্থপর ভাবত, তার নীরব ত্যাগের সত্যিটা বদলে দিল গোটা পাড়ার ধারণা।',
    summary:
      'মফস্বলের শান্ত স্টেশনের এক কেরানিকে সবাই ভীষণ কৃপণ বলে জানত। কিন্তু একদিন মাঝরাতে স্টেশনের বেঞ্চে পড়ে থাকা একটি খাতা ও টিফিন বক্স সব ভুল ধারণা ভেঙে দেয়।',
    keyStat: 'মানবিকতা ও সহানুভূতি',
    hookIdea: 'লোকটার পকেটে টাকা দেখেও সবাই ওকে কৃপণ বলত—কিন্তু সেদিন রাতে যা দেখা গেল!',
  },
  {
    category: 'সামাজিক ভণ্ডামি',
    headline: 'বড়বাবুর সই করা চ্যারিটি খাতার পেছনের আসল গল্প',
    angle: 'মঞ্চে বড় বড় নীতিকথা বলা মানুষটা যখন নিজের ঘরের সামনেই পরীক্ষার মুখে পড়লেন।',
    summary:
      'পাড়ার পূজা ও সমাজসেবা কমিটির সভাপতি সর্বদা সততার বক্তৃতা দেন। কিন্তু একটি হারানো রসিদ ও চা দোকানের ছেলের সততা সবার সামনে আসল মুখোশ খুলে দেয়।',
    keyStat: 'সামাজিক ভণ্ডামি',
    hookIdea: 'হাজার লোকের সামনে যাঁকে আদর্শ মানুষ বলা হতো, একটা সিসিটিভি ফুটেজ বদলে দিল সব!',
  },
  {
    category: 'ভুল ধারণা ও বাস্তব সত্য',
    headline: 'ভাঙা চশমা আর নীরব দর্জি কাকার অদ্ভুত অভ্যাস',
    angle: 'যে মানুষকে পাড়ার ছেলেরা রোজ ঠাট্টা করত, তার ঘরের ভেতরের সত্যটা চোখে জল এনে দেয়।',
    summary:
      'পাড়ার পুরনো দর্জি কাকা রোজ বিকেলে দোকান বন্ধ করে চুপিচুপি স্কুলের গেটে দাঁড়িয়ে থাকতেন। সবাই সন্দেহ করলেও, আসল কারণ জানার পর গোটা পাড়া লজ্জায় মাথা নিচু করে।',
    keyStat: 'ভুল ধারণা ও বাস্তব সত্য',
    hookIdea: 'রোজ বিকেল চারটেয় বৃদ্ধ দর্জি স্কুলের গেটে দাঁড়িয়ে কী খুঁজতেন?',
  },
  {
    category: 'লোভ ও অহংকার',
    headline: 'দোকানের পাল্লায় সামান্য কারচুপি ও হঠাৎ ফিরে আসা খদ্দের',
    angle: 'ছোট্ট লোভের ওপর গড়ে ওঠা অহংকার কীভাবে এক রাতে আত্ম-উপলব্ধিতে বদলে গেল।',
    summary:
      'নতুন মুদি দোকানের মালিক দ্রুত বড়লোক হওয়ার নেশায় সামান্য ওজনে কম দিতেন। কিন্তু এক অসহায় বৃদ্ধার ছোট্ট প্রশ্ন তার বিবেক নাড়িয়ে দেয়।',
    keyStat: 'লোভ ও অহংকার',
    hookIdea: 'মাত্র পঞ্চাশ গ্রাম কম ওজন—কিন্তু বৃদ্ধার একটা কথাতেই ভেঙে পড়ল দোকানি!',
  },
  {
    category: 'পরিবার ও সম্পর্ক',
    headline: 'বাবার পুরনো কাঠের আলমারিতে তালাবন্ধ লাল ডায়েরি',
    angle: 'ছেলের চোখে যে বাবা ছিলেন কঠোর ও অনুভূতিহীন, সেই বাবার নীরব ভালোবাসার গল্প।',
    summary:
      'চাকরি পাওয়ার পর ছেলে বাবার কড়া শাসনের ওপর রাগ করে বাড়ি ছাড়তে চায়। যাওয়ার রাতে পুরনো আলমারি গোছাতে গিয়ে বেরিয়ে আসে চমকে দেওয়া সত্য।',
    keyStat: 'পরিবার ও সম্পর্ক',
    hookIdea: 'যে বাবা কোনোদিন ছেলেকে জড়িয়ে ধরেননি, তাঁর তালাবন্ধ আলমারিতে কী ছিল?',
  },
  {
    category: 'মানুষের মনস্তত্ত্ব',
    headline: 'সবসময় অন্যের দোষ ধরা প্রতিবেশীর নিজের ঘরের আয়না',
    angle: 'মানুষ নিজের ভেতরের যে ভয়টা ঢাকতে চায়, অন্যের মধ্যে সেই দোষই সবচেয়ে বেশি খোঁজে।',
    summary:
      'কলোনির এক প্রাক্তন শিক্ষক প্রতিবেশীর ছেলেদের ছোটখাটো ভুল নিয়ে সারাক্ষণ কটূক্তি করতেন। একদিন মাঝরাতের বৃষ্টিতে এক অপ্রত্যাশিত ঘটনায় তার নিজের গোপন অতীত সামনে আসে।',
    keyStat: 'মানুষের মনস্তত্ত্ব',
    hookIdea: 'যিনি সারাক্ষণ অন্যের চরিত্র নিয়ে প্রশ্ন তুলতেন, রাত বারোটায় তাঁকেই দেখা গেল অন্ধকার গলিতে!',
  },
  {
    category: 'বিশ্বাস ও প্রতারণা',
    headline: 'চাবি ছাড়া বিশ্বাসের দোকানে রেখে যাওয়া দশ হাজার টাকা',
    angle: 'সন্দেহের চোখে দেখা মানুষটার সততা যখন প্রমাণ করল আসল বিশ্বাস কাকে বলে।',
    summary:
      'অফিসের ক্যান্টিনের নতুন কর্মচারীকে সবাই চুরির সন্দেহ করত। কিন্তু ম্যানেজারের ফেলে যাওয়া খাম ঘিরে তৈরি হওয়া রহস্য সবার চোখ খুলে দেয়।',
    keyStat: 'বিশ্বাস ও প্রতারণা',
    hookIdea: 'টাকা হারানোর পর সবাই নতুন ছেলেটাকেই দোষ দিল—কিন্তু আসল সত্য জানল শুধু সিসিটিভি!',
  },
  {
    category: 'ক্ষমা ও অনুশোচনা',
    headline: 'দশ বছর পর পুকুরপাড়ের চায়ের দোকানে পুরনো বন্ধুর চিঠি',
    angle: 'অভিমান আর ভুল বোঝাবুঝির দেয়াল ভেঙে যখন অনুশোচনা বদলে দেয় দুটি জীবন।',
    summary:
      'একটি মিথ্যা অপবাদের জেরে দশ বছর কথা বন্ধ ছিল দুই বাল্যবন্ধুর। হঠাৎ অসুস্থ মায়ের চিকিৎসার রাতে এক অচেনা সাহায্যকারী সব দূরত্ব মুছে দেয়।',
    keyStat: 'ক্ষমা ও অনুশোচনা',
    hookIdea: 'দশ বছর যার মুখ দেখতে চায়নি, বিপদের রাতে সেই অচেনা মানুষের চেহারায় কী দেখল?',
  },
  {
    category: 'সততা ও নৈতিকতা',
    headline: 'পরীক্ষার হলের বাইরে কুড়িয়ে পাওয়া হাতে লেখা নোটস',
    angle: 'সহজ জয়ের প্রলোভন ছেড়ে কঠিন সততাকে বেছে নেওয়ার এক অসাধারণ মুহূর্ত।',
    summary:
      'গুরুত্বপূর্ণ চাকরির পরীক্ষার ঠিক আগে অটোরিকশায় পাওয়া একটি ফোল্ডার ঘিরে দোটানায় পড়ে অভাবী ছাত্র। তার একটি সিদ্ধান্ত বদলে দেয় পুরো জীবন।',
    keyStat: 'সততা ও নৈতিকতা',
    hookIdea: 'অভাবের সংসারে চাকরিটা ভীষণ দরকার ছিল—তবুও কেন সে ফাইলটা ফিরিয়ে দিল?',
  },
  {
    category: 'জীবনের অপ্রত্যাশিত শিক্ষা',
    headline: 'রেলগেটের পাশে দাঁড়িয়ে থাকা ছেঁড়া জামার বৃদ্ধ ও নতুন গাড়ি',
    angle: 'ক্ষমতা ও অর্থের দম্ভ মুহূর্তে ভেঙে দেয় জীবনের ছোট্ট এক বাস্তব শিক্ষা।',
    summary:
      'নতুন গাড়ির দম্ভে রাস্তার বৃদ্ধ হকারকে ধমক দিয়েছিল তরুণ ব্যবসায়ী। আধঘণ্টা পর অফিসের কনফারেন্স রুমে ঢুকে থমকে দাঁড়ায় সে।',
    keyStat: 'জীবনের অপ্রত্যাশিত শিক্ষা',
    hookIdea: 'রেলগেটে যে বৃদ্ধকে অপমান করে তাড়িয়ে দিয়েছিল, আধঘণ্টা পর তাঁকেই দেখল বোর্ডরুমে!',
  },
];

const FOOD_MAKING_TOPICS: Array<{
  headline: string;
  angle: string;
  summary: string;
  keyStat: string;
  hookIdea: string;
}> = [
  {
    headline: '10-Minute Crispy Chili Garlic Noodles',
    angle: 'Hot oil blooms smashed garlic and chili flakes into glossy restaurant-level noodles in minutes.',
    summary:
      'Boil wheat noodles, whisk dark soy, chili crisp, and toasted sesame, then pour sizzling garlic oil right over the aromatics for an instant midnight feast.',
    keyStat: '10 MINS · 5 INGREDIENTS',
    hookIdea: 'Stop ordering takeout—this crispy garlic oil hack takes 10 minutes.',
  },
  {
    headline: 'Street-Style Flaky Egg Kathi Roll',
    angle: 'Crisp lachha paratha layered with spiced omelet, pickled onions, and green chutney.',
    summary:
      'Pan-toast a flaky paratha with beaten seasoned egg, sear spiced onions and peppers on high heat, drizzle mint-coriander chutney, and roll tight.',
    keyStat: '12 MINS · STREET CLASSIC',
    hookIdea: 'This 12-minute Kolkata street roll beats every restaurant wrap.',
  },
  {
    headline: 'Golden Butter Garlic Paneer Skillet',
    angle: 'Caramelized paneer cubes tossed in velvety roasted-garlic spiced butter sauce.',
    summary:
      'Sear paneer cubes until golden brown, bloom crushed garlic, cumin, and Kashmiri chili in butter, simmer with cream and kasuri methi.',
    keyStat: '15 MINS · HIGH PROTEIN',
    hookIdea: 'Turn plain paneer into a smoky golden skillet in 15 minutes.',
  },
  {
    headline: 'Korean Street Corn Cheese Toast',
    angle: 'Sweet charred corn folded into melty mozzarella on crisp caramelized butter toast.',
    summary:
      'Char sweet corn kernels in butter, fold with mayo, black pepper, and mozzarella, then press between golden brioche slices on a hot skillet.',
    keyStat: '8 MINS · EXTRA CHEESY',
    hookIdea: 'One skillet is all you need for this ultra-crispy corn cheese pull.',
  },
  {
    headline: 'Smoky Bengali Begun Bharta Mash',
    angle: 'Fire-roasted eggplant mashed with raw mustard oil, green chilies, and crisp shallots.',
    summary:
      'Roast whole brinjal until charred and silky, peel gently, and hand-mash with pungent mustard oil, finely chopped onions, coriander, and green chili.',
    keyStat: '14 MINS · ZERO CREAM',
    hookIdea: 'Forget heavy curries—this smoky mustard-oil mash steals every meal.',
  },
];

const MADHYAMIK_TOPICS: Array<{
  subject: string;
  headline: string;
  angle: string;
  summary: string;
  keyStat: string;
  hookIdea: string;
}> = [
  {
    subject: 'ইতিহাস (History)',
    headline: 'মাধ্যমিক ২০২৭ ইতিহাস — সবচেয়ে গুরুত্বপূর্ণ ৩টি ৮ ও ৪ নম্বরের প্রশ্ন',
    angle: 'বিগত ১০ বছরের বোর্ড প্যাটার্ন বিশ্লেষণ করে বাছাই করা ২০২৭ মাধ্যমিকের সেরা ৩টি প্রশ্ন।',
    summary:
      'রাত জেগে গোটা বই মুখস্থ করার আগে জানো কোন ৩টি অধ্যায় থেকে ২০২৭ মাধ্যমিকে বড় প্রশ্ন প্রায় নিশ্চিত আসতে চলেছে।',
    keyStat: '৯৮% কমন সম্ভাবনা',
    hookIdea: 'মাধ্যমিক ২০২৭ ইতিহাস পরীক্ষায় এই ৩টি প্রশ্ন ছাড়া হলে যাওয়া মানে বড় ঝুঁকি!',
  },
  {
    subject: 'ভৌত বিজ্ঞান (Physical Science)',
    headline: 'মাধ্যমিক ২০২৭ ভৌত বিজ্ঞান — পরীক্ষায় আসার মতো সেরা ৩টি প্রশ্ন',
    angle: 'গ্যাসের আচরণ, আলো ও চলতড়িৎ থেকে ২০২৭-এর সবচেয়ে হাই-প্রোবাবিলিটি ৩টি প্রশ্ন।',
    summary:
      'ভৌত বিজ্ঞানে ভয় কাটিয়ে ৯০+ নম্বর তুলতে হলে এই ৩টি সূত্র ও প্রমাণ এখনই তৈরি করা সবচেয়ে জরুরি।',
    keyStat: '১৫+ নম্বরের নিশ্চয়তা',
    hookIdea: 'ভৌত বিজ্ঞানে ভয়? মাধ্যমিক ২০২৭-এর এই ৩টি প্রশ্নই বদলে দেবে তোমার রেজাল্ট!',
  },
  {
    subject: 'জীবন বিজ্ঞান (Life Science)',
    headline: 'মাধ্যমিক ২০২৭ জীবন বিজ্ঞান — অঙ্কন ও বড় প্রশ্নের সেরা ৩টি সাজেশন',
    angle: 'কোষ বিভাজন, স্নায়ুতন্ত্র ও বংশগতি থেকে ২০২৭ সালের সবচেয়ে গুরুত্বপূর্ণ ৩টি প্রশ্ন।',
    summary:
      'বোর্ডের পরীক্ষায় বারবার ঘুরে ফিরে আসা এমন ৩টি অধ্যায়ভিত্তিক প্রশ্ন ও চিত্র, যেগুলো ২০২৭-এ আসার সম্ভাবনা সর্বাধিক।',
    keyStat: '৯৭% বোর্ড কমন',
    hookIdea: 'জীবন বিজ্ঞানের সম্পূর্ণ বই না পড়েও এই ৩টি প্রশ্ন দেখলে চমকে যাবে!',
  },
  {
    subject: 'বাংলা (Bengali)',
    headline: 'মাধ্যমিক ২০২৭ বাংলা — রচনা ও বড় প্রশ্নের সবচেয়ে দামি ৩টি সাজেশন',
    angle: 'গল্প, কবিতা ও প্রবন্ধ রচনা থেকে ২০২৭ সালের চূড়ান্ত বাছাই করা ৩টি প্রশ্ন।',
    summary:
      'বাংলায় ৯০-এর ওপর নম্বর তোলার গোপন কৌশল ও ২০২৭ মাধ্যমিকের জন্য সবচেয়ে সম্ভাব্য ৩টি বড় প্রশ্ন।',
    keyStat: '৯৬% কমন টার্গেট',
    hookIdea: 'বাংলা পরীক্ষায় নম্বর কাটা যায় কেন? ২০২৭-এর এই ৩টি প্রশ্ন আগে দেখে নাও!',
  },
  {
    subject: 'ভূগোল (Geography)',
    headline: 'মাধ্যমিক ২০২৭ ভূগোল — ৫ নম্বরের সেরা ৩টি নিশ্চিত প্রশ্ন',
    angle: 'বহির্জাত প্রক্রিয়া, বায়ুমণ্ডল ও ভারতের অর্থনৈতিক ভূগোল থেকে ২০২৭-এর টপ ৩ প্রশ্ন।',
    summary:
      'চিত্রসহ উত্তর লিখলে পূর্ণ ৫-এ ৫ পাওয়া যায় এমন ৩টি সবচেয়ে গুরুত্বপূর্ণ মাধ্যমিক ২০২৭ ভূগোল প্রশ্ন।',
    keyStat: '৫×৩ = ১৫ নম্বর',
    hookIdea: 'ভূগোলে পুরো ৫ নম্বর পেতে চাও? মাধ্যমিক ২০২৭-এর এই ৩টি প্রশ্ন মিস কোরো না!',
  },
];

const modelCooldownUntil = new Map<string, number>();

function isDailyQuotaExhausted(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('GenerateRequestsPerDay') ||
    msg.includes('per day limit') ||
    msg.includes('FreeTier')
  );
}

function parseRetryDelayMs(err: unknown): number {
  const msg = err instanceof Error ? err.message : String(err);
  const match = msg.match(/"retryDelay"\s*:\s*"(\d+)s"/);
  if (match) {
    const secs = Number(match[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(secs * 1000, 6 * 60 * 60 * 1000);
    }
  }
  return 60 * 60 * 1000;
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('quota') ||
    msg.includes('rate')
  );
}

function isRetryableModelError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    isQuotaOrRateLimitError(err) ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('500') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('DEADLINE_EXCEEDED') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('aborted') ||
    msg.includes('AbortError')
  );
}

export function formatGeminiErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (isQuotaOrRateLimitError(err)) {
    return 'Gemini API free-tier rate limit or daily quota reached (429). Wait a moment or attach a paid/higher-quota API key in Settings > Secrets.';
  }
  if (
    raw.includes('503') ||
    raw.includes('504') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('DEADLINE_EXCEEDED') ||
    raw.includes('high demand')
  ) {
    return 'Gemini model is temporarily experiencing high demand. Please wait a moment and click Retry Step.';
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return 'Gemini API key is invalid or missing permissions. Please verify your key in Settings > Secrets.';
  }
  return raw;
}

async function generateWithFallback(params: {
  contents: string;
  systemInstruction: string;
  responseMimeType?: string;
  responseSchema?: Record<string, unknown>;
  useGoogleSearch?: boolean;
}) {
  const now = Date.now();
  const basePlan: Array<{ model: string; thinkingLevel?: ThinkingLevel; useSearch: boolean }> =
    params.useGoogleSearch
      ? [
          {
            model: 'gemini-4-hydrogen',
            thinkingLevel: ThinkingLevel.LOW,
            useSearch: true,
          },
          {
            model: 'gemini-3.1-flash-lite',
            useSearch: false,
          },
        ]
      : [
          {
            model: 'gemini-3.1-flash-lite',
            useSearch: false,
          },
          {
            model: 'gemini-3.1-flash-lite',
            useSearch: false,
          },
          {
            model: 'gemini-4-hydrogen',
            useSearch: false,
          },
        ];

  const attempts = basePlan.filter((a) => {
    const until = modelCooldownUntil.get(a.model) ?? 0;
    return now >= until;
  });

  if (attempts.length === 0) {
    throw new Error(
      'Gemini API free-tier quota is temporarily exhausted for all available text models. Wait for quota reset or select a billing-enabled API key in Settings > Secrets.'
    );
  }

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    const ai = getGeminiClient(attempt.model === 'gemini-4-hydrogen' ? 45000 : 45000);
    const startedAt = Date.now();
    try {
      const config: Record<string, unknown> = {
        systemInstruction: params.systemInstruction,
      };
      if (attempt.thinkingLevel) {
        config.thinkingConfig = { thinkingLevel: attempt.thinkingLevel };
      }
      if (attempt.useSearch) {
        config.tools = [{ googleSearch: {} }];
      }
      if (params.responseMimeType && !attempt.useSearch) {
        config.responseMimeType = params.responseMimeType;
      }
      if (params.responseSchema && !attempt.useSearch) {
        config.responseSchema = params.responseSchema;
      }

      return await ai.models.generateContent({
        model: attempt.model,
        contents: params.contents,
        config,
      });
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[Gemini attempt ${i + 1}/${attempts.length}] model=${attempt.model} ms=${Date.now() - startedAt} err=${errMsg}`
      );

      if (isDailyQuotaExhausted(err)) {
        modelCooldownUntil.set(attempt.model, Date.now() + parseRetryDelayMs(err));
      }

      if (isRetryableModelError(err) && i < attempts.length - 1) {
        const nextAttempt = attempts[i + 1];
        if ((modelCooldownUntil.get(nextAttempt.model) ?? 0) <= Date.now()) {
          await new Promise((r) => setTimeout(r, 900 * (i + 1)));
          continue;
        }
      }
    }
  }

  throw new Error(formatGeminiErrorMessage(lastError));
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('Model returned an unexpected non-JSON format.');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
}

const NICHE_KEYWORDS: Record<NicheId, string[]> = {
  'tech-ai': ['ai', 'llm', 'gpt', 'claude', 'gemini', 'nvidia', 'chip', 'model', 'robot', 'openai', 'anthropic', 'agent', 'gpu', 'code', 'tech'],
  'viral-internet': ['viral', 'youtube', 'tiktok', 'instagram', 'meme', 'creator', 'game', 'stream', 'social', 'reddit', 'x', 'video', 'internet'],
  'ai-tools': ['open source', 'github', 'cli', 'tool', 'app', 'agent', 'local', 'free', 'sdk', 'api', 'workflow', 'mcp', 'browser', 'dev'],
  'science-future': ['space', 'nasa', 'quantum', 'fusion', 'energy', 'biotech', 'brain', 'cancer', 'mars', 'rocket', 'physics', 'battery', 'climate'],
  'bengali-moral': ['story', 'moral', 'lesson'],
  'food-making': ['food', 'recipe', 'cook'],
  'madhyamik-imp': ['exam', 'study', 'madhyamik'],
};

function scoreLiveFeedItem(
  item: LiveFeedItem,
  niche: NicheId,
  excludeLower: string[]
): number {
  const titleLower = item.title.toLowerCase();
  if (excludeLower.some((ex) => ex && (titleLower.includes(ex) || ex.includes(titleLower)))) {
    return -1000;
  }

  let score = 0;
  const keywords = NICHE_KEYWORDS[niche] ?? NICHE_KEYWORDS['tech-ai'];
  for (const kw of keywords) {
    if (titleLower.includes(kw)) score += 35;
  }

  const numMatch = item.metric.match(/(\d+)/);
  if (numMatch) {
    score += Math.min(60, Math.log10(Math.max(10, Number(numMatch[1]))) * 18);
  }
  if (item.sourceName === 'Hacker News') score += 15;
  if (item.sourceName === 'DEV Community' && (niche === 'ai-tools' || niche === 'tech-ai')) {
    score += 18;
  }
  if (item.sourceName === 'Google Trends US' && niche === 'viral-internet') {
    score += 22;
  }
  return score;
}

function pickRotatingTopic<T extends { headline: string }>(
  pool: T[],
  excludeHeadlines: string[]
): T {
  const excludeLower = excludeHeadlines.map((h) => h.trim().toLowerCase()).filter(Boolean);
  const available = pool.filter(
    (item) => !excludeLower.some((ex) => item.headline.toLowerCase().includes(ex) || ex.includes(item.headline.toLowerCase()))
  );
  const candidates = available.length > 0 ? available : pool;
  const idx = Math.floor(Math.random() * candidates.length);
  return candidates[idx];
}

export async function discoverTrendingTopic(
  niche: NicheId,
  excludeHeadlines: string[] = []
): Promise<TrendTopic> {
  // Specialized zero-quota story/recipe/exam topic discovery for the 3 dedicated niches
  if (niche === 'bengali-moral') {
    const picked = pickRotatingTopic(BENGALI_MORAL_TOPICS, excludeHeadlines);
    return {
      id: `trend_${Date.now().toString(36)}`,
      niche,
      headline: picked.headline,
      angle: picked.angle,
      summary: picked.summary,
      keyStat: picked.keyStat,
      hookIdea: picked.hookIdea,
      sources: [],
      discoveredAt: new Date().toISOString(),
    };
  }

  if (niche === 'food-making') {
    const picked = pickRotatingTopic(FOOD_MAKING_TOPICS, excludeHeadlines);
    return {
      id: `trend_${Date.now().toString(36)}`,
      niche,
      headline: picked.headline,
      angle: picked.angle,
      summary: picked.summary,
      keyStat: picked.keyStat,
      hookIdea: picked.hookIdea,
      sources: [],
      discoveredAt: new Date().toISOString(),
    };
  }

  if (niche === 'madhyamik-imp') {
    const picked = pickRotatingTopic(MADHYAMIK_TOPICS, excludeHeadlines);
    return {
      id: `trend_${Date.now().toString(36)}`,
      niche,
      headline: picked.headline,
      angle: picked.angle,
      summary: picked.summary,
      keyStat: picked.keyStat,
      hookIdea: picked.hookIdea,
      sources: [],
      discoveredAt: new Date().toISOString(),
    };
  }

  const nicheFocus = NICHE_LABELS[niche] ?? NICHE_LABELS['tech-ai'];
  const liveFeed = await fetchLiveInternetTrends(niche);
  const excludeLower = excludeHeadlines.map((h) => h.trim().toLowerCase()).filter(Boolean);
  const exclusionText =
    excludeHeadlines.length > 0
      ? `Avoid repeating these previously covered topics: ${excludeHeadlines.slice(0, 8).join(' | ')}.`
      : '';

  const today = new Date().toISOString().slice(0, 10);

  if (liveFeed.length > 0) {
    const ranked = [...liveFeed].sort(
      (a, b) => scoreLiveFeedItem(b, niche, excludeLower) - scoreLiveFeedItem(a, niche, excludeLower)
    );
    const primary = ranked[0];
    const sources: TrendSource[] = ranked
      .slice(0, 3)
      .filter((item, idx, arr) => arr.findIndex((x) => x.url === item.url) === idx)
      .map((item) => ({
        title: `${item.sourceName}: ${item.title.slice(0, 60)}`,
        uri: item.url,
      }));

    return {
      id: `trend_${Date.now().toString(36)}`,
      niche,
      headline: primary.title,
      angle: `Trending live on ${primary.sourceName} (${primary.metric}) in ${niche.replace('-', ' & ')}.`,
      summary:
        primary.snippet ||
        `"${primary.title}" is currently surging on ${primary.sourceName} with ${primary.metric}, sparking widespread discussion across the ${niche.replace('-', ' & ')} community.`,
      keyStat: primary.metric,
      hookIdea: `Everyone on ${primary.sourceName} is talking about this right now.`,
      sources,
      discoveredAt: new Date().toISOString(),
    };
  }

  // Fallback to Google Search grounding only if live public feeds returned empty
  const searchPrompt = `Today's date is ${today}. Use Google Search to find the single most viral story right now in: ${nicheFocus}.
${exclusionText}
Return ONLY valid JSON: { "headline": "...", "angle": "...", "summary": "...", "keyStat": "...", "hookIdea": "..." }`;

  const response = await generateWithFallback({
    contents: searchPrompt,
    systemInstruction:
      'You are a viral short-form trend researcher. Return strictly valid JSON.',
    useGoogleSearch: true,
  });

  const text = response.text;
  if (!text) {
    throw new Error('Trend discovery returned an empty response.');
  }

  const parsed = extractJsonObject(text);
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const sources: TrendSource[] = [];
  const seenUris = new Set<string>();
  for (const chunk of chunks) {
    const uri = chunk.web?.uri;
    const title = chunk.web?.title;
    if (uri && !seenUris.has(uri)) {
      seenUris.add(uri);
      sources.push({ title: title || new URL(uri).hostname, uri });
    }
  }

  return {
    id: `trend_${Date.now().toString(36)}`,
    niche,
    headline: String(parsed.headline || 'Breaking Tech & AI Shift'),
    angle: String(parsed.angle || 'Rapidly gaining attention across tech communities.'),
    summary: String(parsed.summary || text.slice(0, 240)),
    keyStat: String(parsed.keyStat || 'Trending #1'),
    hookIdea: String(parsed.hookIdea || 'Nobody expected this update today.'),
    sources: sources.slice(0, 5),
    discoveredAt: new Date().toISOString(),
  };
}

function sanitizeCharacters(rawChars: unknown): StoryCharacter[] {
  if (!Array.isArray(rawChars) || rawChars.length === 0) {
    return [
      {
        id: 'char_1',
        name: 'অনিমেষ',
        role: 'Protagonist',
        gender: 'male',
        ageGroup: 'young',
        skinTone: '#C68B59',
        hairColor: '#1E1B18',
        hairStyle: 'short-parted',
        outfitStyle: 'shirt-pants',
        outfitColor: '#3B556E',
        accentColor: '#C2410C',
        facialHair: 'beard',
        glasses: false,
      },
      {
        id: 'char_2',
        name: 'হরিপদবাবু',
        role: 'Elder',
        gender: 'male',
        ageGroup: 'elder',
        skinTone: '#C89265',
        hairColor: '#CBD5E1',
        hairStyle: 'slick-grey',
        outfitStyle: 'kurta',
        outfitColor: '#F3EFE6',
        accentColor: '#B91C1C',
        facialHair: 'mustache',
        glasses: false,
      },
    ];
  }

  const validHair = new Set(['short-parted', 'bun', 'slick-grey', 'braid', 'curly']);
  const validOutfit = new Set(['kurta', 'sari', 'shirt-pants', 'jacket', 'student-uniform']);
  const validFacial = new Set(['none', 'beard', 'mustache']);

  return rawChars.slice(0, 4).map((c, idx) => {
    const ch = (c || {}) as Record<string, unknown>;
    return {
      id: String(ch.id || `char_${idx + 1}`),
      name: String(ch.name || `চরিত্র ${idx + 1}`),
      role: String(ch.role || 'Character'),
      gender: ch.gender === 'female' ? 'female' : 'male',
      ageGroup:
        ch.ageGroup === 'elder' || ch.ageGroup === 'adult' ? ch.ageGroup : 'young',
      skinTone: String(ch.skinTone || '#C68B59'),
      hairColor: String(ch.hairColor || (ch.ageGroup === 'elder' ? '#CBD5E1' : '#1E1B18')),
      hairStyle: (validHair.has(String(ch.hairStyle))
        ? String(ch.hairStyle)
        : ch.gender === 'female'
        ? 'bun'
        : 'short-parted') as StoryCharacter['hairStyle'],
      outfitStyle: (validOutfit.has(String(ch.outfitStyle))
        ? String(ch.outfitStyle)
        : ch.gender === 'female'
        ? 'sari'
        : 'kurta') as StoryCharacter['outfitStyle'],
      outfitColor: String(ch.outfitColor || (idx % 2 === 0 ? '#F3EFE6' : '#3B556E')),
      accentColor: String(ch.accentColor || '#C2410C'),
      facialHair: (validFacial.has(String(ch.facialHair))
        ? String(ch.facialHair)
        : 'none') as StoryCharacter['facialHair'],
      glasses: Boolean(ch.glasses),
    };
  });
}

async function generateBengaliMoralScript(
  trend: TrendTopic,
  targetDurationSec = 120
): Promise<VideoScript> {
  const safeTarget = Math.max(60, Math.min(180, targetDurationSec));
  const sceneCount = safeTarget >= 105 ? 9 : 7;
  const perSceneSec = Math.round(safeTarget / sceneCount);
  const targetWords = Math.round(safeTarget * 1.9);

  const prompt = `Create a gripping, deeply emotional, completely original Bengali moral & psychological storytelling video script (NOT the Bapi/Nimai Kaka story — invent 100% fresh Bengali characters, setting, mystery, and plot).

Theme Category: ${trend.keyStat}
Story Seed: ${trend.headline} — ${trend.summary}

STRICT LANGUAGE & STYLE RULES:
1. Write 100% in natural, fluent, colloquial Bengali (বাংলা লিপি). Zero Banglish, zero unnecessary English words. Use authentic Bengali names (e.g., সুমন, মাধবী, হরিপদবাবু, তপনদা, রমা মাসি, অনির্বাণ) and real-life conversational tone—like a master storyteller narrating a true neighborhood incident.
2. Target total duration: ~${safeTarget} seconds (~${targetWords} spoken Bengali words across ${sceneCount} connected scenes, ~${perSceneSec}s per scene).
3. Follow this exact narrative arc across the ${sceneCount} scenes:
   - Scene 1: Powerful Hook — Start mid-action with a shocking confrontation or striking dialogue.
   - Scene 2: Character Introduction — Introduce the protagonist, social setting, and reputation.
   - Scene 3: Conflict — Build the emotional or social tension.
   - Scene 4: Mystery — A strange discovery, midnight clue, or suspicious detail.
   - Scene 5: Story Development — Gradual revelation with tense dialogue.
   - Scene 6: Emotional Twist — Truth flips what everyone believed.
   - Scene 7: Character Transformation — Confession, forgiveness, or life-changing realization.
   - Scene 8: Moral / Psychological Lesson — Editorial dark-maroon book/lesson scene ("${trend.keyStat}" — psychological insight).
   - Scene 9 (or final scene): Memorable Bengali closing thought + natural follow CTA ("এমন আরও বাস্তব গল্পের জন্য ফলো করুন").
4. Define 2 to 3 consistent 2D cartoon characters in "characters" with earthy muted hex colors (skinTone e.g. "#C68B59", hairColor, outfitColor e.g. "#F3EFE6", "#3B556E", "#8B5E3C", "#E2D5C1").
5. For EVERY scene, provide "cartoon" direction — NEVER repeat the same environment in two consecutive scenes, and constantly vary camera shots, actions, and emotions:
   - environment: one of "club-porch", "tea-stall", "office-room", "village-veranda", "night-pond", "night-street", "alleyway", "moral-card" (use "moral-card" ONLY for Scene 8 lesson)
   - camera: vary across "wide", "medium", "closeup-left", "closeup-right", "zoom-in", "pan-slow"
   - timeBadge: short Bengali time/place badge (e.g., "সেদিন বিকেলে", "রাত দুটো", "পরের দিন সকালে", "কয়েক মাস পর")
   - action: one of "confront", "talk", "walk", "phone-call", "flashlight", "handover", "collapse", "apologize", "handshake", "reflect"
   - emotion: one of "angry", "sad", "shocked", "guilty", "calm", "happy", "suspicious"
   - prop: one of "phone", "tea-cup", "torch", "notebook", "milk-can", "bag", "mic", "book", "none"
   - characterIds: array of 1-2 character ids present in the scene
   - dialogue: optional { "speakerId": "char_1", "speakerName": "...", "line": "Short punchy Bengali speech bubble line", "highlightWord": "one Bengali word" }
   - highlightSubtitleWord: ONE important Bengali word from "narration" to highlight in warm terracotta/orange (#C2410C) inside the bottom subtitle pill!
   - bookTitle & lawTitle: for "moral-card" scene, short Bengali moral principle title & takeaway.

Return ONLY valid JSON:
{
  "title": "Bengali story title",
  "hook": "Opening Bengali hook line",
  "brandHandle": "bengali.lessons",
  "youtubeTitle": "Bengali YouTube Shorts title with #Shorts",
  "youtubeDescription": "Bengali description",
  "youtubeTags": ["BengaliStory", "MoralStory", "Shorts", "BanglaGolpo"],
  "instagramCaption": "Engaging Bengali caption",
  "instagramHashtags": ["#banglagolpo", "#moralstory", "#bengalireels"],
  "characters": [
    {
      "id": "char_1",
      "name": "...",
      "role": "...",
      "gender": "male",
      "ageGroup": "young",
      "skinTone": "#C68B59",
      "hairColor": "#1E1B18",
      "hairStyle": "short-parted",
      "outfitStyle": "shirt-pants",
      "outfitColor": "#3B556E",
      "accentColor": "#C2410C",
      "facialHair": "beard",
      "glasses": false
    }
  ],
  "scenes": [
    {
      "id": "scene_1",
      "label": "শুরু ও ধাক্কা",
      "narration": "...",
      "headlineWords": ["কী", "করছো", "তুমি"],
      "highlightWord": "করছো",
      "captionBadge": "ঘটনার শুরু",
      "statCallout": "সত্য ঘটনা",
      "visualMotif": "cartoon-story",
      "durationSec": ${perSceneSec},
      "theme": { "bg": "#E8DFD1", "accent": "#C2410C", "ink": "#1E1B18", "secondary": "#6B5E53" },
      "cartoon": {
        "environment": "club-porch",
        "camera": "medium",
        "timeBadge": "সেদিন সন্ধ্যায়",
        "action": "confront",
        "emotion": "angry",
        "prop": "none",
        "characterIds": ["char_2", "char_1"],
        "dialogue": { "speakerId": "char_2", "speakerName": "...", "line": "...", "highlightWord": "..." },
        "highlightSubtitleWord": "..."
      }
    }
  ]
}`;

  const response = await generateWithFallback({
    contents: prompt,
    systemInstruction:
      'You are an acclaimed Bengali moral storyteller and 2D cartoon director. Write purely in natural, expressive Bengali script with realistic village/neighborhood dialogues, muted earthy cartoon directions, and deep human insight. Return strictly valid JSON.',
    responseMimeType: 'application/json',
  });

  const raw = extractJsonObject((response.text ?? '{}').trim()) as Record<string, unknown>;
  const characters = sanitizeCharacters(raw.characters);
  const rawScenes = Array.isArray(raw.scenes) ? raw.scenes : [];
  if (rawScenes.length === 0) {
    throw new Error('Gemini returned an empty Bengali story without scenes.');
  }

  const validEnvs = new Set<CartoonEnvironment>([
    'club-porch',
    'tea-stall',
    'office-room',
    'village-veranda',
    'night-pond',
    'night-street',
    'alleyway',
    'classroom-board',
    'moral-card',
  ]);
  const validCams = new Set<CartoonCamera>([
    'wide',
    'medium',
    'closeup-left',
    'closeup-right',
    'zoom-in',
    'pan-slow',
  ]);
  const validActions = new Set<CartoonAction>([
    'confront',
    'talk',
    'walk',
    'phone-call',
    'flashlight',
    'handover',
    'collapse',
    'apologize',
    'handshake',
    'study',
    'reflect',
  ]);
  const validEmotions = new Set<CartoonEmotion>([
    'angry',
    'sad',
    'shocked',
    'guilty',
    'calm',
    'happy',
    'suspicious',
  ]);
  const validProps = new Set<CartoonProp>([
    'phone',
    'tea-cup',
    'torch',
    'notebook',
    'milk-can',
    'bag',
    'mic',
    'book',
    'none',
  ]);

  const envPool: CartoonEnvironment[] = [
    'club-porch',
    'tea-stall',
    'office-room',
    'village-veranda',
    'night-pond',
    'night-street',
    'alleyway',
  ];
  const camPool: CartoonCamera[] = [
    'medium',
    'wide',
    'closeup-left',
    'zoom-in',
    'closeup-right',
    'pan-slow',
  ];

  let prevEnv: CartoonEnvironment | null = null;
  const scenes: VideoScene[] = rawScenes.map((s, idx) => {
    const sc = (s || {}) as Record<string, unknown>;
    const c = (sc.cartoon || {}) as Record<string, unknown>;
    const dlg = c.dialogue as Record<string, unknown> | undefined;
    const theme = (sc.theme || {}) as Record<string, unknown>;

    let env = validEnvs.has(String(c.environment) as CartoonEnvironment)
      ? (String(c.environment) as CartoonEnvironment)
      : idx === rawScenes.length - 2
      ? 'moral-card'
      : envPool[idx % envPool.length];

    // Prevent consecutive identical environments so visuals stay engaging
    if (env === prevEnv && env !== 'moral-card') {
      env = envPool[(envPool.indexOf(env) + 1) % envPool.length];
    }
    prevEnv = env;

    return {
      id: String(sc.id || `scene_${idx + 1}`),
      label: String(sc.label || `দৃশ্য ${idx + 1}`),
      narration: String(sc.narration || ''),
      headlineWords: Array.isArray(sc.headlineWords)
        ? sc.headlineWords.map((w) => String(w))
        : [String(sc.label || 'গল্প')],
      highlightWord: String(sc.highlightWord || ''),
      captionBadge: String(sc.captionBadge || trend.keyStat),
      statCallout: String(sc.statCallout || trend.keyStat),
      visualMotif: 'cartoon-story',
      durationSec: Math.max(5, Math.min(25, Number(sc.durationSec) || perSceneSec)),
      theme: {
        bg: String(theme.bg || (env === 'moral-card' ? '#2D1216' : '#E8DFD1')),
        accent: String(theme.accent || '#C2410C'),
        ink: String(theme.ink || (env === 'moral-card' ? '#F5ECD7' : '#1E1B18')),
        secondary: String(theme.secondary || '#786B5D'),
      },
      cartoon: {
        environment: env,
        camera: validCams.has(String(c.camera) as CartoonCamera)
          ? (String(c.camera) as CartoonCamera)
          : camPool[idx % camPool.length],
        timeBadge: c.timeBadge ? String(c.timeBadge) : undefined,
        action: validActions.has(String(c.action) as CartoonAction)
          ? (String(c.action) as CartoonAction)
          : 'talk',
        emotion: validEmotions.has(String(c.emotion) as CartoonEmotion)
          ? (String(c.emotion) as CartoonEmotion)
          : 'calm',
        prop: validProps.has(String(c.prop) as CartoonProp)
          ? (String(c.prop) as CartoonProp)
          : 'none',
        characterIds: Array.isArray(c.characterIds)
          ? c.characterIds.map((id) => String(id))
          : characters.slice(0, 2).map((ch) => ch.id),
        dialogue:
          dlg && dlg.line
            ? {
                speakerId: String(dlg.speakerId || characters[0].id),
                speakerName: String(dlg.speakerName || characters[0].name),
                line: String(dlg.line),
                highlightWord: dlg.highlightWord ? String(dlg.highlightWord) : undefined,
              }
            : undefined,
        highlightSubtitleWord: c.highlightSubtitleWord
          ? String(c.highlightSubtitleWord)
          : sc.highlightWord
          ? String(sc.highlightWord)
          : undefined,
        bookTitle: c.bookTitle ? String(c.bookTitle) : undefined,
        lawTitle: c.lawTitle ? String(c.lawTitle) : undefined,
      },
    };
  });

  const fullNarration = scenes.map((s) => s.narration.trim()).filter(Boolean).join(' ');
  if (!fullNarration) {
    throw new Error('Gemini returned empty Bengali narration. Please click Retry Step.');
  }
  const estimatedDurationSec = scenes.reduce((sum, s) => sum + s.durationSec, 0);

  return {
    title: String(raw.title || trend.headline),
    hook: String(raw.hook || trend.hookIdea),
    brandHandle: String(raw.brandHandle || 'bengali.lessons'),
    youtubeTitle: String(raw.youtubeTitle || `${trend.headline.slice(0, 62)} #Shorts`),
    youtubeDescription: String(raw.youtubeDescription || trend.summary),
    youtubeTags: Array.isArray(raw.youtubeTags)
      ? raw.youtubeTags.map((t) => String(t))
      : ['BengaliMoralStory', 'BanglaGolpo', 'Shorts'],
    instagramCaption: String(raw.instagramCaption || `${trend.headline}\n\n${trend.summary}`),
    instagramHashtags: Array.isArray(raw.instagramHashtags)
      ? raw.instagramHashtags.map((h) => String(h))
      : ['#banglagolpo', '#moralstory', '#bengalireels'],
    scenes,
    characters,
    storyMode: 'bengali-cartoon',
    fullNarration,
    estimatedDurationSec,
  };
}

async function generateFoodMakingScript(trend: TrendTopic): Promise<VideoScript> {
  const prompt = `Create an energetic, mouth-watering 30-to-40-second vertical 9:16 2D animated culinary recipe short for:

Dish: ${trend.headline}
Concept: ${trend.angle}
Overview: ${trend.summary}
Key Stat: ${trend.keyStat}

Rules:
1. Exactly 6 punchy cooking scenes:
   - Scene 1: DISH HOOK (4s, visualMotif: "culinary-plate") — Tease the final sizzling dish with bold appetite hook.
   - Scene 2: PREP & CHOP (6s, visualMotif: "culinary-prep") — Fresh ingredients & knife prep.
   - Scene 3: SPICE & AROMATICS (6s, visualMotif: "culinary-prep") — Garlic, chili, spices & oil bloom.
   - Scene 4: SIZZLE & SIMMER (7s, visualMotif: "culinary-simmer") — Pan heat, timing, and sauce coat.
   - Scene 5: SECRET CHEF TIP (5s, visualMotif: "culinary-simmer") — One game-changing texture/flavor trick.
   - Scene 6: PLATED REVEAL & CTA (5s, visualMotif: "culinary-plate") — Satisfying serve + "Save this recipe!".
2. Total spoken narration: 75 to 95 words.
3. Each scene must include:
   - recipeStep: { "stepNumber": 1..6, "ingredients": ["2-3 short ingredient chips"], "tempOrTime": "e.g. 2 MINS HIGH HEAT" }
   - Warm culinary color themes (e.g., bg "#1C1917" with accent "#F59E0B" & ink "#FFFBEB", or bg "#431407" with accent "#FB923C" & ink "#FFF7ED", or bg "#FFFBEB" with accent "#D97706" & ink "#1C1917").

Return ONLY valid JSON:
{
  "title": "...",
  "hook": "...",
  "youtubeTitle": "... #Shorts",
  "youtubeDescription": "...",
  "youtubeTags": ["Shorts", "Recipe", "FoodMaking", "QuickMeals"],
  "instagramCaption": "...",
  "instagramHashtags": ["#foodmaking", "#easyrecipes", "#reels"],
  "scenes": [
    {
      "id": "scene_1",
      "label": "THE DISH HOOK",
      "narration": "...",
      "headlineWords": ["CRISPY", "10-MIN", "NOODLES"],
      "highlightWord": "CRISPY",
      "captionBadge": "STEP 01",
      "statCallout": "10 MINS TOTAL",
      "visualMotif": "culinary-plate",
      "durationSec": 4,
      "theme": { "bg": "#1C1917", "accent": "#F59E0B", "ink": "#FFFBEB", "secondary": "#A8A29E" },
      "recipeStep": { "stepNumber": 1, "ingredients": ["Wheat Noodles", "Garlic"], "tempOrTime": "HIGH HEAT" }
    }
  ]
}`;

  const response = await generateWithFallback({
    contents: prompt,
    systemInstruction:
      'You are a viral culinary video director specializing in crisp 2D animated step-by-step recipes. Return strictly valid JSON.',
    responseMimeType: 'application/json',
  });

  const raw = extractJsonObject((response.text ?? '{}').trim()) as Record<string, unknown>;
  const rawScenes = Array.isArray(raw.scenes) ? raw.scenes : [];
  if (rawScenes.length === 0) {
    throw new Error('Gemini returned an empty culinary storyboard without scenes.');
  }

  const validCulinaryMotifs = new Set<VisualMotif>([
    'culinary-prep',
    'culinary-simmer',
    'culinary-plate',
    'kinetic-burst',
  ]);

  const scenes: VideoScene[] = rawScenes.map((s, idx) => {
    const sc = (s || {}) as Record<string, unknown>;
    const rs = (sc.recipeStep || {}) as Record<string, unknown>;
    const theme = (sc.theme || {}) as Record<string, unknown>;
    const motif = validCulinaryMotifs.has(String(sc.visualMotif) as VisualMotif)
      ? (String(sc.visualMotif) as VisualMotif)
      : idx === 0 || idx === rawScenes.length - 1
      ? 'culinary-plate'
      : idx < 3
      ? 'culinary-prep'
      : 'culinary-simmer';

    return {
      id: String(sc.id || `scene_${idx + 1}`),
      label: String(sc.label || `STEP ${idx + 1}`),
      narration: String(sc.narration || ''),
      headlineWords: Array.isArray(sc.headlineWords)
        ? sc.headlineWords.map((w) => String(w))
        : ['COOK', 'STEP', `${idx + 1}`],
      highlightWord: String(sc.highlightWord || 'STEP'),
      captionBadge: String(sc.captionBadge || `STEP 0${idx + 1}`),
      statCallout: String(sc.statCallout || trend.keyStat),
      visualMotif: motif,
      durationSec: Math.max(3, Math.min(10, Number(sc.durationSec) || 5)),
      theme: {
        bg: String(theme.bg || '#1C1917'),
        accent: String(theme.accent || '#F59E0B'),
        ink: String(theme.ink || '#FFFBEB'),
        secondary: String(theme.secondary || '#A8A29E'),
      },
      recipeStep: {
        stepNumber: Number(rs.stepNumber) || idx + 1,
        ingredients: Array.isArray(rs.ingredients)
          ? rs.ingredients.map((ing) => String(ing))
          : [],
        tempOrTime: rs.tempOrTime ? String(rs.tempOrTime) : undefined,
      },
    };
  });

  const fullNarration = scenes.map((s) => s.narration.trim()).filter(Boolean).join(' ');
  const estimatedDurationSec = scenes.reduce((sum, s) => sum + s.durationSec, 0);

  return {
    title: String(raw.title || trend.headline),
    hook: String(raw.hook || trend.hookIdea),
    youtubeTitle: String(raw.youtubeTitle || `${trend.headline.slice(0, 60)} #Shorts`),
    youtubeDescription: String(raw.youtubeDescription || trend.summary),
    youtubeTags: Array.isArray(raw.youtubeTags)
      ? raw.youtubeTags.map((t) => String(t))
      : ['Shorts', 'Recipe', 'Cooking', 'FoodMaking'],
    instagramCaption: String(raw.instagramCaption || `${trend.headline}\n\n${trend.summary}`),
    instagramHashtags: Array.isArray(raw.instagramHashtags)
      ? raw.instagramHashtags.map((h) => String(h))
      : ['#foodmaking', '#recipe', '#reels'],
    scenes,
    storyMode: 'food-making',
    fullNarration,
    estimatedDurationSec,
  };
}

async function generateMadhyamikImpScript(trend: TrendTopic): Promise<VideoScript> {
  const prompt = `Create a pure Bengali (বাংলা) 55-to-65-second vertical 9:16 2D animated educational storytelling video for West Bengal Board Madhyamik 2027 students.

Subject & Topic: ${trend.headline}
Angle: ${trend.angle}
Overview: ${trend.summary}

CRITICAL MANDATORY RULES:
1. PURE BENGALI ONLY (১০০% শুদ্ধ, স্বাভাবিক বাংলা লিপি). NO English words in narration, NO Banglish! Only use "DM" and "PAPER" in Scene 7 CTA (e.g., "সব সাজেশন পেতে এখনই আমাকে DM করো PAPER").
2. EVERY SINGLE ONE OF THE 7 SCENES MUST HAVE NON-EMPTY SPOKEN BENGALI "narration" (18-26 Bengali words each) AND DISTINCT VISUAL DIRECTION:
   - Scene 1 ("story_hook", 7s, environment: "night-study", visualMotif: "exam-board"): Relatable student story — রাত জেগে মোটা বই পড়া আর পরীক্ষায় কী আসবে তা নিয়ে ভয়!
   - Scene 2 ("why_important", 8s, environment: "exam-analytics", visualMotif: "exam-board"): Explain WHY these 3 questions are SO important for Madhyamik 2027 (বিগত ১০ বছরের বোর্ড পেপার প্যাটার্ন ও অধ্যায়ের নম্বর বিশ্লেষণ).
   - Scene 3 ("suspense_build", 6s, environment: "classroom-board", visualMotif: "exam-board"): Teacher reveals there are 3 golden questions that almost always repeat!
   - Scene 4 ("question_1", 10s, environment: "question-stage", visualMotif: "question-reveal"): MUST REVEAL Question 1 in full! Both speak Question 1 clearly inside "narration" AND put the full exact Bengali question inside "cartoon.questionText" with "cartoon.questionNumber": "প্রশ্ন ১", "cartoon.markWeight": "৫ নম্বর", "cartoon.probabilityPct": 98.
   - Scene 5 ("question_2", 10s, environment: "question-stage", visualMotif: "question-reveal"): MUST REVEAL Question 2 in full! Both speak Question 2 clearly inside "narration" AND put the full exact Bengali question inside "cartoon.questionText" with "cartoon.questionNumber": "প্রশ্ন ২", "cartoon.markWeight": "৫ নম্বর", "cartoon.probabilityPct": 96.
   - Scene 6 ("question_3", 10s, environment: "question-stage", visualMotif: "question-reveal"): MUST REVEAL Question 3 in full! Both speak Question 3 clearly inside "narration" AND put the full exact Bengali question inside "cartoon.questionText" with "cartoon.questionNumber": "প্রশ্ন ৩", "cartoon.markWeight": "৫ নম্বর", "cartoon.probabilityPct": 97.
   - Scene 7 ("dm_cta", 8s, environment: "moral-card", visualMotif: "question-reveal"): Final CTA after revealing all 3 questions — tell viewers clearly in Bengali: এই ৩টি প্রশ্ন এখনই খাতায় লিখে রাখো, আর সম্পূর্ণ ২০২৭ মাধ্যমিক সাজেশন চাইলে আমাকে DM করো PAPER!
3. Make sure Scenes 4, 5, and 6 contain REAL, syllabus-accurate Madhyamik (WBBSE Class 10) exam questions matching "${trend.headline}" in clear Bengali!

Return strictly valid JSON following this EXACT structure (write ALL 7 complete scene objects inside "scenes"):
{
  "title": "মাধ্যমিক ২০২৭ সেরা ৩টি গুরুত্বপূর্ণ প্রশ্ন",
  "hook": "মাধ্যমিক ২০২৭-এ এই ৩টি প্রশ্ন না পড়ে পরীক্ষার হলে যেও না!",
  "brandHandle": "madhyamik.2027",
  "youtubeTitle": "মাধ্যমিক ২০২৭ সেরা ৩টি প্রশ্ন #Shorts",
  "youtubeDescription": "মাধ্যমিক ২০২৭ সাজেশন ও ৩টি সবচেয়ে গুরুত্বপূর্ণ প্রশ্ন।",
  "youtubeTags": ["Madhyamik2027", "WBBSE", "BanglaSuggestion", "Shorts"],
  "instagramCaption": "মাধ্যমিক ২০২৭-এর সেরা ৩টি প্রশ্ন! সম্পূর্ণ সাজেশন পেতে DM করো PAPER",
  "instagramHashtags": ["#madhyamik2027", "#wbbse", "#bengalisuggestion"],
  "characters": [
    {
      "id": "char_student",
      "name": "আরিয়ান",
      "role": "Student",
      "gender": "male",
      "ageGroup": "young",
      "skinTone": "#C68B59",
      "hairColor": "#1E1B18",
      "hairStyle": "short-parted",
      "outfitStyle": "student-uniform",
      "outfitColor": "#E2E8F0",
      "accentColor": "#2563EB",
      "facialHair": "none",
      "glasses": true
    },
    {
      "id": "char_mentor",
      "name": "সুব্রত স্যার",
      "role": "Teacher",
      "gender": "male",
      "ageGroup": "adult",
      "skinTone": "#C89265",
      "hairColor": "#334155",
      "hairStyle": "short-parted",
      "outfitStyle": "kurta",
      "outfitColor": "#F3EFE6",
      "accentColor": "#C2410C",
      "facialHair": "mustache",
      "glasses": true
    }
  ],
  "scenes": [
    {
      "id": "scene_1",
      "label": "গল্পের শুরু",
      "narration": "রাত দুটো বাজে, অথচ মাধ্যমিকের মোটা বই দেখে আরিয়ানের মাথা ঘুরে যাচ্ছে—কোন প্রশ্নটা বেশি জরুরি?",
      "headlineWords": ["মাধ্যমিক", "২০২৭", "ভয়?"],
      "highlightWord": "২০২৭",
      "captionBadge": "গল্পের শুরু",
      "statCallout": "রাত ২টো · পড়ার চাপ",
      "visualMotif": "exam-board",
      "durationSec": 7,
      "theme": { "bg": "#182235", "accent": "#F59E0B", "ink": "#FAF7F2", "secondary": "#94A3B8" },
      "cartoon": {
        "environment": "night-study",
        "camera": "medium",
        "timeBadge": "রাত ২টো · পরীক্ষার চিন্তা",
        "action": "study",
        "emotion": "suspicious",
        "prop": "book",
        "characterIds": ["char_student"],
        "dialogue": { "speakerId": "char_student", "speakerName": "আরিয়ান", "line": "এত বড় সিলেবাস শেষ করব কীভাবে?", "highlightWord": "সিলেবাস" },
        "highlightSubtitleWord": "মাধ্যমিকের"
      }
    },
    {
      "id": "scene_2",
      "label": "কেন এত গুরুত্বপূর্ণ",
      "narration": "গত দশ বছরের মাধ্যমিক বোর্ডের প্রশ্নপত্র ঘেঁটে দেখা গেছে এই অধ্যায় থেকে প্রতি বছর বড় প্রশ্ন আসেই।",
      "headlineWords": ["১০", "বছরের", "বিশ্লেষণ"],
      "highlightWord": "বিশ্লেষণ",
      "captionBadge": "বোর্ড প্যাটার্ন",
      "statCallout": "৯৮% কমন ট্রেন্ড",
      "visualMotif": "exam-board",
      "durationSec": 8,
      "theme": { "bg": "#E8DFD1", "accent": "#C2410C", "ink": "#1E1B18", "secondary": "#64748B" },
      "cartoon": {
        "environment": "exam-analytics",
        "camera": "zoom-in",
        "timeBadge": "১০ বছরের প্রশ্ন বিশ্লেষণ",
        "action": "talk",
        "emotion": "calm",
        "prop": "notebook",
        "characterIds": ["char_mentor", "char_student"],
        "dialogue": { "speakerId": "char_mentor", "speakerName": "সুব্রত স্যার", "line": "সব নয়, স্মার্ট বাছাইই আসল!", "highlightWord": "স্মার্ট" },
        "highlightSubtitleWord": "প্রশ্নপত্র",
        "probabilityPct": 98
      }
    },
    {
      "id": "scene_3",
      "label": "সাজেশন রহস্য",
      "narration": "সুব্রত স্যার জানালেন, ২০২৭ সালের পরীক্ষার জন্য মাত্র তিনটি প্রশ্ন ভালোভাবে করলেই নম্বর নিশ্চিত!",
      "headlineWords": ["সেরা", "৩টি", "প্রশ্ন"],
      "highlightWord": "৩টি",
      "captionBadge": "ব্রহ্মাস্ত্র",
      "statCallout": "লক্ষ্য ৯০%+",
      "visualMotif": "exam-board",
      "durationSec": 6,
      "theme": { "bg": "#EFE6D5", "accent": "#B45309", "ink": "#1E293B", "secondary": "#475569" },
      "cartoon": {
        "environment": "classroom-board",
        "camera": "closeup-right",
        "timeBadge": "সেরা ৩টি প্রশ্ন",
        "action": "talk",
        "emotion": "shocked",
        "prop": "none",
        "characterIds": ["char_student", "char_mentor"],
        "dialogue": { "speakerId": "char_student", "speakerName": "আরিয়ান", "line": "স্যার, সেই ৩টি প্রশ্ন কী কী?", "highlightWord": "প্রশ্ন" },
        "highlightSubtitleWord": "তিনটি"
      }
    },
    {
      "id": "scene_4",
      "label": "প্রশ্ন ১ প্রকাশ",
      "narration": "প্রথম সবচেয়ে গুরুত্বপূর্ণ প্রশ্ন হলো—...",
      "headlineWords": ["প্রশ্ন", "১", "গুরুত্বপূর্ণ"],
      "highlightWord": "১",
      "captionBadge": "প্রশ্ন ১",
      "statCallout": "৫ নম্বর · ৯৮% কমন",
      "visualMotif": "question-reveal",
      "durationSec": 10,
      "theme": { "bg": "#1E293B", "accent": "#F59E0B", "ink": "#FFFBEB", "secondary": "#94A3B8" },
      "cartoon": {
        "environment": "question-stage",
        "camera": "zoom-in",
        "timeBadge": "প্রশ্ন ১ · ৫ নম্বর",
        "action": "talk",
        "emotion": "happy",
        "prop": "book",
        "characterIds": ["char_mentor"],
        "questionNumber": "প্রশ্ন ১",
        "questionText": "এখানে সম্পূর্ণ শুদ্ধ বাংলায় প্রথম মাধ্যমিক ২০২৭ প্রশ্নটি লেখো।",
        "markWeight": "৫ নম্বর",
        "probabilityPct": 98,
        "highlightSubtitleWord": "প্রথম"
      }
    }
  ]
}
Remember: output ALL 7 scenes (scene_1 through scene_7), including Question 1 (scene_4), Question 2 (scene_5), Question 3 (scene_6), and the DM "PAPER" CTA (scene_7)! Never leave narration or questionText empty.`;

  const callAndParse = async (extraReminder = '') => {
    const response = await generateWithFallback({
      contents: extraReminder ? `${prompt}\n\n${extraReminder}` : prompt,
      systemInstruction:
        'You are an expert West Bengal Madhyamik (WBBSE) educator and 2D motion designer. Write strictly in pure Bengali script (no Banglish). Output ALL 7 complete scenes with rich Bengali narration AND full questionText values in scenes 4, 5, and 6. Return strictly valid JSON.',
      responseMimeType: 'application/json',
    });
    return extractJsonObject((response.text ?? '{}').trim()) as Record<string, unknown>;
  };

  let raw = await callAndParse();
  let rawScenes = Array.isArray(raw.scenes) ? raw.scenes : [];
  const countValid = (arr: unknown[]) =>
    arr.filter((s) => {
      const sc = (s || {}) as Record<string, unknown>;
      return String(sc.narration || '').trim().length > 8;
    }).length;
  const countQuestions = (arr: unknown[]) =>
    arr.filter((s) => {
      const sc = (s || {}) as Record<string, unknown>;
      const c = (sc.cartoon || {}) as Record<string, unknown>;
      return String(c.questionText || '').trim().length > 5;
    }).length;

  if (rawScenes.length < 5 || countValid(rawScenes) < 5 || countQuestions(rawScenes) < 3) {
    raw = await callAndParse(
      'CRITICAL CORRECTION: Every scene MUST have a complete Bengali "narration" sentence, and scenes 4, 5, 6 MUST each include a full syllabus-accurate Bengali question in "cartoon.questionText"!'
    );
    rawScenes = Array.isArray(raw.scenes) ? raw.scenes : [];
  }

  if (rawScenes.length === 0 || countValid(rawScenes) === 0) {
    throw new Error('Gemini returned incomplete Madhyamik scenes. Please click Retry Step.');
  }

  const characters = sanitizeCharacters(raw.characters);
  const defaultEnvs: CartoonEnvironment[] = [
    'night-study',
    'exam-analytics',
    'classroom-board',
    'question-stage',
    'question-stage',
    'question-stage',
    'moral-card',
  ];
  const defaultCams: CartoonCamera[] = [
    'medium',
    'zoom-in',
    'closeup-right',
    'zoom-in',
    'pan-slow',
    'zoom-in',
    'wide',
  ];
  const stageThemes = [
    { bg: '#182235', accent: '#F59E0B', ink: '#FAF7F2', secondary: '#94A3B8' },
    { bg: '#E8DFD1', accent: '#C2410C', ink: '#1E1B18', secondary: '#64748B' },
    { bg: '#EFE6D5', accent: '#B45309', ink: '#1E293B', secondary: '#475569' },
    { bg: '#1E293B', accent: '#F59E0B', ink: '#FFFBEB', secondary: '#94A3B8' },
    { bg: '#14332B', accent: '#34D399', ink: '#ECFDF5', secondary: '#94A3B8' },
    { bg: '#2B192E', accent: '#FB7185', ink: '#FFF1F2', secondary: '#CBD5E1' },
    { bg: '#1E1B2E', accent: '#FBBF24', ink: '#FAF7F2', secondary: '#94A3B8' },
  ];

  const validEnvs = new Set<CartoonEnvironment>([
    'night-study',
    'exam-analytics',
    'classroom-board',
    'question-stage',
    'moral-card',
    'club-porch',
    'office-room',
  ]);
  const validCams = new Set<CartoonCamera>([
    'wide',
    'medium',
    'closeup-left',
    'closeup-right',
    'zoom-in',
    'pan-slow',
  ]);
  const validActions = new Set<CartoonAction>([
    'study',
    'talk',
    'reflect',
    'confront',
    'handover',
  ]);
  const validEmotions = new Set<CartoonEmotion>([
    'suspicious',
    'calm',
    'shocked',
    'happy',
    'sad',
  ]);
  const validProps = new Set<CartoonProp>(['book', 'notebook', 'none']);

  const scenes: VideoScene[] = rawScenes.map((s, idx) => {
    const sc = (s || {}) as Record<string, unknown>;
    const c = (sc.cartoon || {}) as Record<string, unknown>;
    const dlg = c.dialogue as Record<string, unknown> | undefined;
    const theme = (sc.theme || {}) as Record<string, unknown>;
    const fallbackTheme = stageThemes[idx % stageThemes.length];
    const qText = c.questionText ? String(c.questionText).trim() : '';
    const isQuestionReveal =
      String(sc.visualMotif) === 'question-reveal' || Boolean(qText);

    const env =
      idx === rawScenes.length - 1
        ? 'moral-card'
        : qText
        ? 'question-stage'
        : validEnvs.has(String(c.environment) as CartoonEnvironment)
        ? (String(c.environment) as CartoonEnvironment)
        : defaultEnvs[idx % defaultEnvs.length];

    let narration = String(sc.narration || '').trim();
    if (qText && !narration.includes(qText.slice(0, 12))) {
      narration = narration ? `${narration} প্রশ্নটি হলো— ${qText}` : qText;
    }

    return {
      id: String(sc.id || `scene_${idx + 1}`),
      label: String(sc.label || `পর্ব ${idx + 1}`),
      narration,
      headlineWords: Array.isArray(sc.headlineWords)
        ? sc.headlineWords.map((w) => String(w))
        : ['মাধ্যমিক', '২০২৭', 'সাজেশন'],
      highlightWord: String(sc.highlightWord || '২০২৭'),
      captionBadge: String(sc.captionBadge || 'মাধ্যমিক ২০২৭'),
      statCallout: String(sc.statCallout || trend.keyStat),
      visualMotif: isQuestionReveal ? 'question-reveal' : 'exam-board',
      durationSec: Math.max(5, Math.min(18, Number(sc.durationSec) || 8)),
      theme: {
        bg:
          env === 'question-stage' && (!theme.bg || String(theme.bg) === '#1E293B')
            ? fallbackTheme.bg
            : String(theme.bg || fallbackTheme.bg),
        accent:
          env === 'question-stage' && (!theme.accent || String(theme.accent) === '#F59E0B')
            ? fallbackTheme.accent
            : String(theme.accent || fallbackTheme.accent),
        ink:
          env === 'question-stage' && (!theme.ink || String(theme.ink) === '#FFFBEB')
            ? fallbackTheme.ink
            : String(theme.ink || fallbackTheme.ink),
        secondary: String(theme.secondary || fallbackTheme.secondary),
      },
      cartoon: {
        environment: env,
        camera: validCams.has(String(c.camera) as CartoonCamera)
          ? (String(c.camera) as CartoonCamera)
          : defaultCams[idx % defaultCams.length],
        timeBadge: c.timeBadge
          ? String(c.timeBadge)
          : qText
          ? String(c.questionNumber || `প্রশ্ন`)
          : 'মাধ্যমিক ২০২৭',
        action: validActions.has(String(c.action) as CartoonAction)
          ? (String(c.action) as CartoonAction)
          : idx === 0
          ? 'study'
          : 'talk',
        emotion: validEmotions.has(String(c.emotion) as CartoonEmotion)
          ? (String(c.emotion) as CartoonEmotion)
          : idx === 0
          ? 'suspicious'
          : idx === rawScenes.length - 1
          ? 'happy'
          : 'calm',
        prop: validProps.has(String(c.prop) as CartoonProp)
          ? (String(c.prop) as CartoonProp)
          : idx === 0
          ? 'book'
          : 'notebook',
        characterIds: Array.isArray(c.characterIds)
          ? c.characterIds.map((id) => String(id))
          : characters.slice(0, 2).map((ch) => ch.id),
        dialogue:
          dlg && dlg.line
            ? {
                speakerId: String(dlg.speakerId || characters[0].id),
                speakerName: String(dlg.speakerName || characters[0].name),
                line: String(dlg.line),
                highlightWord: dlg.highlightWord ? String(dlg.highlightWord) : undefined,
              }
            : undefined,
        highlightSubtitleWord: c.highlightSubtitleWord
          ? String(c.highlightSubtitleWord)
          : sc.highlightWord
          ? String(sc.highlightWord)
          : undefined,
        questionNumber: c.questionNumber ? String(c.questionNumber) : undefined,
        questionText: qText || undefined,
        markWeight: c.markWeight ? String(c.markWeight) : '৫ নম্বর',
        probabilityPct: Number(c.probabilityPct) || 97,
      },
    };
  });

  const fullNarration = scenes.map((s) => s.narration.trim()).filter(Boolean).join(' ');
  const estimatedDurationSec = scenes.reduce((sum, s) => sum + s.durationSec, 0);

  return {
    title: String(raw.title || trend.headline),
    hook: String(raw.hook || trend.hookIdea),
    brandHandle: String(raw.brandHandle || 'madhyamik.2027'),
    youtubeTitle: String(raw.youtubeTitle || `${trend.headline.slice(0, 62)} #Shorts`),
    youtubeDescription: String(raw.youtubeDescription || trend.summary),
    youtubeTags: Array.isArray(raw.youtubeTags)
      ? raw.youtubeTags.map((t) => String(t))
      : ['Madhyamik2027', 'WBBSE', 'Shorts'],
    instagramCaption: String(raw.instagramCaption || `${trend.headline}\n\nDM 'PAPER'`),
    instagramHashtags: Array.isArray(raw.instagramHashtags)
      ? raw.instagramHashtags.map((h) => String(h))
      : ['#madhyamik2027', '#wbbse', '#suggestion'],
    scenes,
    characters,
    storyMode: 'madhyamik-imp',
    fullNarration,
    estimatedDurationSec,
  };
}

export async function generateShortFormScript(
  trend: TrendTopic,
  targetDurationSec?: number
): Promise<VideoScript> {
  if (trend.niche === 'bengali-moral') {
    return generateBengaliMoralScript(trend, targetDurationSec ?? 120);
  }
  if (trend.niche === 'food-making') {
    return generateFoodMakingScript(trend);
  }
  if (trend.niche === 'madhyamik-imp') {
    return generateMadhyamikImpScript(trend);
  }

  // Existing 4 niches (Tech & AI, Viral Culture, Free AI Tools, Science & Future) — UNCHANGED
  const prompt = `Create a super-engaging, fast-paced 25-to-32-second vertical short-form 2D kinetic video script about this trending topic:

Headline: ${trend.headline}
Angle: ${trend.angle}
Summary: ${trend.summary}
Key Stat/Proof: ${trend.keyStat}
Hook Idea: ${trend.hookIdea}

Rules for maximum retention:
1. Exactly 5 punchy scenes:
   - Scene 1: THE HOOK (3-4s) — Stop the scroll immediately with a bold pattern-interrupt statement or question.
   - Scene 2: THE REVEAL (5-7s) — Explain what just happened in plain, energetic language.
   - Scene 3: THE PROOF (5-7s) — Drop the jaw-dropping stat, comparison, or mechanism.
   - Scene 4: THE IMPACT (5-7s) — Why this changes things for everyday people or creators.
   - Scene 5: THE PAYOFF (3-4s) — Memorable closing punchline + natural comment CTA ("Would you use this?").
2. Keep total narration around 65 to 85 spoken words so it sounds crisp and punchy in ~26 seconds.
3. For each scene, provide:
   - id: "scene_1" .. "scene_5"
   - label: Short scene beat name (e.g. "THE HOOK", "THE REVEAL")
   - narration: Spoken voiceover lines for this scene
   - headlineWords: 3 to 5 bold uppercase-ready words for kinetic typography on screen
   - highlightWord: ONE single word from headlineWords to emphasize in an electric color block
   - captionBadge: 1-2 word kicker label (e.g. "BREAKING", "THE SHIFT", "BY NUMBERS", "REAL IMPACT", "YOUR MOVE")
   - statCallout: Short 2-4 word visual data callout (e.g. "10X SPEED", "$0 COST", "94% FASTER")
   - visualMotif: Choose ONLY one from: "kinetic-burst", "neural-nodes", "trend-chart", "terminal-card", "versus-split", "orbital-badges", "alert-pulse"
   - theme: High-contrast hex palette object { "bg": "#0B1120", "accent": "#38BDF8", "ink": "#F8FAFC", "secondary": "#94A3B8" } (vary palettes across scenes between dark slate/obsidian/indigo and crisp bone #F8FAFC with ink #0F172A)
   - durationSec: realistic seconds (e.g. 4, 6, 6, 6, 4)
4. Provide optimized YouTube Shorts metadata (youtubeTitle under 70 chars including #Shorts, youtubeDescription, youtubeTags array) and Instagram Reels metadata (instagramCaption, instagramHashtags array).

Return ONLY a valid JSON object matching:
{
  "title": "...",
  "hook": "...",
  "youtubeTitle": "...",
  "youtubeDescription": "...",
  "youtubeTags": ["Shorts", "Tech", "AI"],
  "instagramCaption": "...",
  "instagramHashtags": ["#tech", "#ai", "#shorts"],
  "scenes": [
    {
      "id": "scene_1",
      "label": "THE HOOK",
      "narration": "...",
      "headlineWords": ["THIS", "CHANGED", "EVERYTHING"],
      "highlightWord": "CHANGED",
      "captionBadge": "BREAKING",
      "statCallout": "VIRAL #1",
      "visualMotif": "kinetic-burst",
      "durationSec": 4,
      "theme": { "bg": "#0B1120", "accent": "#38BDF8", "ink": "#F8FAFC", "secondary": "#94A3B8" }
    }
  ]
}`;

  const response = await generateWithFallback({
    contents: prompt,
    systemInstruction:
      'You are an elite short-form video director and motion designer specializing in kinetic typography 2D explainers. Return strictly valid JSON.',
    responseMimeType: 'application/json',
  });

  const jsonStr = (response.text ?? '{}').trim();
  const raw = extractJsonObject(jsonStr) as unknown as Partial<
    Omit<VideoScript, 'fullNarration' | 'estimatedDurationSec'>
  >;

  const validMotifs = new Set([
    'kinetic-burst',
    'neural-nodes',
    'trend-chart',
    'terminal-card',
    'versus-split',
    'orbital-badges',
    'alert-pulse',
  ]);

  const rawScenes = Array.isArray(raw.scenes) ? raw.scenes : [];
  if (rawScenes.length === 0) {
    throw new Error('Gemini returned an empty storyboard without scenes.');
  }

  const scenes = rawScenes.map((scene, idx) => ({
    id: String(scene.id || `scene_${idx + 1}`),
    label: String(scene.label || `SCENE ${idx + 1}`),
    narration: String(scene.narration || ''),
    headlineWords: Array.isArray(scene.headlineWords)
      ? scene.headlineWords.map((w) => String(w))
      : ['BREAKING', 'UPDATE'],
    highlightWord: String(
      scene.highlightWord ||
        (Array.isArray(scene.headlineWords) ? scene.headlineWords[0] : 'BREAKING')
    ),
    captionBadge: String(scene.captionBadge || 'LIVE'),
    statCallout: String(scene.statCallout || trend.keyStat || 'TRENDING'),
    visualMotif: validMotifs.has(scene.visualMotif)
      ? scene.visualMotif
      : ('kinetic-burst' as const),
    durationSec: Math.max(3, Math.min(10, Number(scene.durationSec) || 5)),
    theme: {
      bg: String(scene.theme?.bg || '#0B1120'),
      accent: String(scene.theme?.accent || '#38BDF8'),
      ink: String(scene.theme?.ink || '#F8FAFC'),
      secondary: String(scene.theme?.secondary || '#94A3B8'),
    },
  }));

  const fullNarration = scenes.map((s) => s.narration.trim()).filter(Boolean).join(' ');
  const estimatedDurationSec = scenes.reduce((sum, s) => sum + s.durationSec, 0);

  return {
    title: String(raw.title || trend.headline),
    hook: String(raw.hook || trend.hookIdea),
    youtubeTitle: String(raw.youtubeTitle || `${trend.headline.slice(0, 60)} #Shorts`),
    youtubeDescription: String(raw.youtubeDescription || trend.summary),
    youtubeTags: Array.isArray(raw.youtubeTags)
      ? raw.youtubeTags.map((t) => String(t))
      : ['Shorts', 'Tech', 'AI'],
    instagramCaption: String(raw.instagramCaption || `${trend.headline}\n\n${trend.summary}`),
    instagramHashtags: Array.isArray(raw.instagramHashtags)
      ? raw.instagramHashtags.map((h) => String(h))
      : ['#tech', '#ai', '#reels'],
    scenes,
    storyMode: 'kinetic',
    fullNarration,
    estimatedDurationSec,
  };
}

function getSpeechStyleForNiche(niche?: NicheId): string {
  if (niche === 'bengali-moral') {
    return 'Warm, expressive, suspenseful Bengali storyteller narrating a gripping human moral story with natural pauses and emotional depth';
  }
  if (niche === 'madhyamik-imp') {
    return 'Confident, motivating Bengali teacher and exam mentor guiding Madhyamik students clearly and urgently';
  }
  if (niche === 'food-making') {
    return 'Bright, upbeat, appetizing culinary creator walking through a quick delicious recipe';
  }
  return 'Energetic, crisp, confident short-form creator voiceover';
}

function findWavDataOffset(buf: Buffer): { dataOffset: number; dataSize: number; byteRate: number } {
  const byteRate = buf.length >= 32 ? buf.readUInt32LE(28) || 48000 : 48000;
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    if (chunkId === 'data') {
      return {
        dataOffset: offset + 8,
        dataSize: Math.min(chunkSize, buf.length - (offset + 8)),
        byteRate,
      };
    }
    offset += 8 + chunkSize;
  }
  return {
    dataOffset: Math.min(44, buf.length),
    dataSize: Math.max(0, buf.length - 44),
    byteRate,
  };
}

function concatenateWavBuffers(clips: Buffer[]): { mergedWav: Buffer; clipDurationsSec: number[] } {
  if (clips.length === 1) {
    const info = findWavDataOffset(clips[0]);
    return {
      mergedWav: clips[0],
      clipDurationsSec: [Math.max(1.5, info.dataSize / info.byteRate)],
    };
  }

  const firstInfo = findWavDataOffset(clips[0]);
  const header = Buffer.from(clips[0].subarray(0, firstInfo.dataOffset));
  const pcmParts: Buffer[] = [];
  const clipDurationsSec: number[] = [];

  for (const clip of clips) {
    const info = findWavDataOffset(clip);
    const pcm = clip.subarray(info.dataOffset, info.dataOffset + info.dataSize);
    pcmParts.push(pcm);
    clipDurationsSec.push(Math.max(1.5, pcm.length / info.byteRate));
  }

  const totalPcm = Buffer.concat(pcmParts);
  const mergedWav = Buffer.concat([header, totalPcm]);
  if (mergedWav.length >= 44) {
    mergedWav.writeUInt32LE(mergedWav.length - 8, 4);
    mergedWav.writeUInt32LE(totalPcm.length, firstInfo.dataOffset - 4);
  }
  return { mergedWav, clipDurationsSec };
}

async function synthesizeSingleTtsClip(
  ai: GoogleGenAI,
  text: string,
  safeVoice: string,
  style: string
): Promise<Buffer> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: { style },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: safeVoice },
            },
          },
        },
      });

      const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineData?.data) {
        throw new Error('Gemini TTS did not return audio data.');
      }
      return Buffer.from(inlineData.data, 'base64');
    } catch (err) {
      lastError = err;
      if (isRetryableModelError(err) && attempt < 3) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        continue;
      }
      throw new Error(formatGeminiErrorMessage(err));
    }
  }
  throw new Error(formatGeminiErrorMessage(lastError));
}

export async function synthesizeVoiceover(
  fullNarration: string,
  voiceName = 'Puck',
  options?: { scenes?: Array<{ narration: string }>; niche?: NicheId }
): Promise<{ audioBase64: string; mimeType: string; sceneDurationsSec?: number[] }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your Settings > Secrets panel.'
    );
  }
  const ai = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      timeout: 45000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  const allowedVoices = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
  const safeVoice = allowedVoices.has(voiceName) ? voiceName : 'Puck';
  const style = getSpeechStyleForNiche(options?.niche);

  const scenes = options?.scenes?.filter((s) => s.narration?.trim().length > 0);
  const wordCount = fullNarration.trim().split(/\s+/).length;
  const shouldSynthesizePerScene =
    Boolean(scenes && scenes.length > 1) &&
    (options?.niche === 'bengali-moral' ||
      options?.niche === 'madhyamik-imp' ||
      wordCount > 105);

  if (shouldSynthesizePerScene && scenes) {
    const clipBuffers: Buffer[] = [];
    for (const sc of scenes) {
      const buf = await synthesizeSingleTtsClip(ai, sc.narration.trim(), safeVoice, style);
      clipBuffers.push(buf);
    }
    const { mergedWav, clipDurationsSec } = concatenateWavBuffers(clipBuffers);
    return {
      audioBase64: mergedWav.toString('base64'),
      mimeType: 'audio/wav',
      sceneDurationsSec: clipDurationsSec,
    };
  }

  const singleBuf = await synthesizeSingleTtsClip(ai, fullNarration, safeVoice, style);
  return {
    audioBase64: singleBuf.toString('base64'),
    mimeType: 'audio/wav',
  };
}
