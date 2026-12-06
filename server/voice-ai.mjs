import { PLATFORM_ORDER, PLATFORM_SPECS } from './platforms.mjs';
import { extractCreatorProfile } from './memory-loader.mjs';

function cleanTopic(raw = '') {
  return String(raw || '')
    .replace(/\b(naya|new|ek|please|plz|bhai|jaroor|banao|likho|generate|create|karo|karna|hai|post|reel|carousel|kit|caption|hashtags?|15\s*platforms?|sab\s*apps?|ke\s*liye|par|pe|about|on|for|topic)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toHashtagSlug(word) {
  return word.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function buildTopicHashtags(topic, niche) {
  const words = topic
    .split(/\s+/)
    .map(toHashtagSlug)
    .filter((w) => w.length >= 3 && !['the', 'and', 'for', 'with', 'kaise', 'kya', 'mein', 'aur'].includes(w))
    .slice(0, 4);

  const base = [
    ...words.map((w) => `#${w}`),
    '#mindset',
    '#motivation',
    '#discipline',
    '#selfimprovement',
    '#hindimotivation',
    '#hindiquotes',
    '#indiancreators',
    '#growthmindset',
    '#successhabits',
    '#consistency',
    '#dailyinspiration',
    '#focus',
    '#mentalstrength',
    '#hustleindia',
    '#theblacktearboy',
  ];

  if (/business|startup|money|wealth/i.test(`${topic} ${niche}`)) {
    base.splice(2, 0, '#entrepreneurindia', '#wealthmindset');
  }
  return Array.from(new Set(base));
}

function clampText(text, maxLen) {
  if (!maxLen || text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(0, maxLen - 3)).trimEnd()}...`;
}

/**
 * Generate a complete, memory-aware 15-platform content kit
 * following the creator's signature Hinglish mindset template & rules.
 */
export function generateFull15PlatformKit({
  topic = 'Silent Discipline aur Consistency',
  contentType = 'carousel',
  theme = 'Dark Fire',
  memories = [],
  channels = [],
} = {}) {
  const clean = (topic || '').trim() || 'Silent Discipline aur Consistency';
  const profile = extractCreatorProfile(memories);
  const handle = profile.handle || '@the.black.tear.boy';
  const tagsPool = buildTopicHashtags(clean, profile.niche);
  const channelHandleMap = new Map((channels || []).map((c) => [c.platform, c.handle || '']));

  const ig15Tags = tagsPool.slice(0, 15).join(' ');
  const ig10PinTags = tagsPool.slice(0, 10).join(' ');
  const tiktok5Tags = [...tagsPool.slice(0, 3), '#fyp', '#viralindia'].slice(0, 5).join(' ');
  const yt15Tags = [...tagsPool.slice(0, 12), '#shorts', '#youtubeshorts', '#viralshorts'].slice(0, 15).join(' ');
  const li5Tags = ['#Leadership', '#Mindset', '#Consistency', '#PersonalGrowth', '#India'].join(' ');
  const threads3Tags = tagsPool.slice(0, 3).join(' ');
  const x2Tags = tagsPool.slice(0, 2).join(' ');
  const pin6Tags = tagsPool.slice(0, 6).join(' ');

  const geoLine = profile.geoLine;

  // 10-Slide Signature Carousel Script (from user memory)
  const carouselSlides = [
    { slide: 1, role: 'Hook', headline: `${clean.toUpperCase()} — Jo Koi Nahi Batata`, body: '99% log yahin ruk jaate hain. Swipe karo sach dekhne ke liye.', watermark: handle },
    { slide: 2, role: 'Truth', headline: 'Kadwa Sach', body: `Motivation sirf 2 din chalta hai. ${clean} hi aapko roz jeetata hai.`, watermark: handle },
    { slide: 3, role: 'Value List', headline: '3 Cheezein Jo Game Badalti Hain', body: '01. Silence mein kaam\n02. Zero excuses\n03. Roz 1% upgrade', watermark: handle },
    { slide: 4, role: 'Quote', headline: 'Remember This', body: '"Jab duniya so rahi ho, tab aapka focus aapka future likh raha hota hai."', watermark: handle },
    { slide: 5, role: 'Deep Dive', headline: 'Asli Problem Kya Hai?', body: `Log result chahte hain par ${clean} ki daily keemat nahi chukate.`, watermark: handle },
    { slide: 6, role: 'Pillars', headline: '3 Core Pillars', body: '• Clarity (Goal fix)\n• Focus (Distraction cut)\n• Consistency (Daily proof)', watermark: handle },
    { slide: 7, role: 'Wake-Up Call', headline: 'Wake-Up Call', body: 'Kal kabhi nahi aata. Aaj ka 1 ghanta aapke agle 5 saal decide karega.', watermark: handle },
    { slide: 8, role: 'Hindi Wisdom', headline: 'Dil Ki Baat', body: 'Khamoshi se mehnat karo — kamyabi khud shor macha degi.', watermark: handle },
    { slide: 9, role: 'Harsh Truth', headline: 'Harsh Truth', body: 'Koi aapko bachane nahi aayega. Aap khud apni aakhri umeed ho.', watermark: handle },
    { slide: 10, role: 'CTA', headline: `Follow ${handle}`, body: 'Save karo yeh post, kisi 1 dost ko tag karo aur comment mein "100%" likho.', watermark: handle },
  ];

  // Instagram 3 Caption Variants
  const igCaptions = {
    viralHook: `Ruko! ${clean} ke bina sab mehnat waste ho sakti hai ⚡\n\nZyada log sirf start karte hain, par jo silent rehkar roz tikta hai wahi jeetta hai.\n\nSwipe all 10 slides → Slide 8 aapka mindset shift kar degi 🔥\n\nSave karo dobara padhne ke liye aur share karo apni story par!\n${geoLine}`,
    emotionalHook: `Kabhi kabhi sab kuch chhod dene ka mann karta hai… par yahin se asli ${clean} shuru hota hai 🖤\n\nKhud se ek promise karo: chahe slow chalo, par rukna mat. Aaj ki chhoti jeet kal ki badi kahani banegi.\n\nComment "READY" agar aap aaj se restart kar rahe ho.\n${geoLine}`,
    shortPunchy: `No excuses. Sirf ${clean}. 🔥\nRoz 1% better — baaki sab noise hai.\nSave & Follow ${handle}\n${geoLine}`,
  };

  // Instagram 4 Pinned Comments
  const igPinnedComments = {
    maxEngagementPoll: `POLL 👇 Aap abhi kis stage par ho?\n1️⃣ Consistency build kar raha hu\n2️⃣ Restart kar raha hu\n3️⃣ Full locked-in mode 🔥\nNumber comment karo!\n${geoLine}\n${ig10PinTags}`,
    saveTag: `Is post ko SAVE kar lo jab bhi low feel ho tab padhna 📌 aur apne us 1 dost ko TAG karo jisko aaj yeh sunne ki zaroorat hai!\n${geoLine}\n${ig10PinTags}`,
    followCta: `Roz aise raw Hinglish mindset drops ke liye ${handle} ko follow karo 🖤 Next post kis topic par chahiye?\n${geoLine}\n${ig10PinTags}`,
    storyHook: `Agar Slide 8 & 9 ne hit kiya toh isko Story par lagakar ${handle} mention zaroor karna — main repost karunga! 🔥\n${geoLine}\n${ig10PinTags}`,
  };

  // LinkedIn 2 Caption Variants + 2 Pinned Comments
  const liCaptions = {
    thoughtLeadership: `${clean} is the most underrated edge in today's distracted world.\n\nMost people overestimate what they can build in 7 days and completely underestimate what daily, silent execution builds in 12 months.\n\n3 shifts that changed everything for me:\n• Replacing motivation with non-negotiable daily systems\n• Protecting deep-work hours before checking notifications\n• Measuring progress weekly instead of chasing overnight hype\n\nConsistency doesn't make noise—it compounds quietly until results speak.\n\nRepost to help someone in your network stay locked in today.`,
    shortSharp: `Intensity gets applause.\n${clean} builds careers.\n\nShow up on the days nobody is watching. That's where separation happens.\n\nRepost if you agree.`,
  };

  const liPinnedComments = {
    poll: `Quick question for this network: What is harder for you right now — starting strong or staying consistent after Week 2?\n${geoLine}\n${li5Tags}`,
    valueCta: `Save this checklist for your Monday morning reset, and follow for weekly mindset & execution frameworks.\n${geoLine}\n${li5Tags}`,
  };

  const masterTitle = clampText(`${clean} — 10 Rules Jo Game Badal De`, 100);
  const masterCaption = igCaptions.viralHook;
  const masterHashtags = ig15Tags;

  const platformOverrides = {
    instagram: {
      title: masterTitle,
      hook: `Ruko! ${clean} ke bina sab mehnat adhoori hai ⚡`,
      content: igCaptions.viralHook,
      description: `10-Slide ${theme} Carousel Breakdown (${handle}):\n` + carouselSlides.map((s) => `Slide ${s.slide} (${s.role}): ${s.headline}`).join('\n'),
      hashtags: ig15Tags,
      pinnedComment: igPinnedComments.maxEngagementPoll,
      geoTags: geoLine,
      cta: `Save karo & Follow ${handle}`,
      altText: `${clean} Hinglish motivational carousel by ${handle}`,
      linkUrl: '',
      settings: {
        postType: contentType === 'short_video' ? 'reel' : 'carousel',
        captionStyle: 'viral_hook',
        themePreset: theme,
        audioName: 'Dark Focus Beat (Trending)',
        collabHandle: '',
      },
    },
    tiktok: {
      title: clampText(`POV: ${clean} jab sab quit kar dete hain`, 90),
      hook: `Wait till 0:05 — ${clean} ka yeh sach koi nahi bolta 🔥`,
      content: `Aaj se bas ek rule: silent rehkar ${clean} build karo. Save karo aur apne partner ko bhejo!`,
      description: `Hinglish mindset micro-clip on ${clean}. Creator: ${handle} | ${profile.geoCities.slice(0, 4).join(', ')}`,
      hashtags: tiktok5Tags,
      pinnedComment: `Aapka day 1 kab shuru hua? Comment "DAY 1" 👇🔥`,
      geoTags: `India • Delhi • Mumbai • Bangalore`,
      cta: `Follow ${handle} for daily dark mindset drops`,
      altText: `TikTok short video on ${clean}`,
      linkUrl: '',
      settings: {
        coverText: `${clean.toUpperCase()} TRUTH`,
        soundName: 'Original Motivation Audio',
        privacy: 'public',
        allowDuet: 'yes',
        allowStitch: 'yes',
      },
    },
    youtube: {
      title: clampText(`${clean} | 1% Mindset Rule Jo Life Badal De #shorts`, 100),
      hook: `Agar aap focus lose kar rahe ho toh agle 45 seconds miss mat karna.`,
      content: `Aaj hum baat karenge ${clean} ke bare mein — kaise roz ka 1% improvement aapko bheed se alag karta hai.`,
      description:
        `${clean} — Complete Hinglish Mindset Breakdown by ${handle}\n\n` +
        `Is video mein aap seekhenge:\n` +
        `• Motivation vs Silent Discipline ka asli farq\n` +
        `• Distractions cut karne ke 3 practical steps\n` +
        `• Daily execution checklist\n\n` +
        `Chapters:\n00:00 Hook\n00:08 Kadwa Sach\n00:25 3 Pillars\n00:48 Action CTA\n\n` +
        `Connect: Instagram ${handle}\n${geoLine}`,
      hashtags: yt15Tags,
      pinnedComment: `Aap aaj se kaunsi 1 habit lock kar rahe ho? Comment mein likho 👇\n${ig10PinTags}`,
      geoTags: geoLine,
      cta: `Subscribe & Follow ${handle}`,
      altText: `YouTube video thumbnail (${theme} 9:16)`,
      linkUrl: `https://instagram.com/${handle.replace(/^@/, '')}`,
      settings: {
        visibility: 'public',
        isShorts: contentType !== 'long_video',
        category: '22',
        thumbnailStyle: theme === 'Gold Minimal' ? 'Gold Minimal' : 'Dark Fire',
        chapters: '00:00 Hook\n00:10 Core Truth\n00:30 3 Pillars\n00:50 CTA',
      },
    },
    threads: {
      title: clean,
      hook: `Unpopular truth about ${clean}:`,
      content: clampText(`Log motivation dhundhte reh jaate hain, aur silent builders ${clean} se pura saal jeet jaate hain.\n\nAgree or disagree? 👇\n\n— ${handle}`, 490),
      description: `Thread starter for Indian mindset builders`,
      hashtags: threads3Tags,
      pinnedComment: `Part 2: Roz subah phone se pehle apna top 1 kaam khatam karo. Game wahin palat jaata hai.`,
      geoTags: `India`,
      cta: `Reply with your Day-1 rule`,
      altText: `${clean} on Threads`,
      linkUrl: '',
      settings: {
        topicTag: 'Mindset',
        replyControl: 'everyone',
      },
    },
    facebook: {
      title: `${clean} — Daily Mindset Reminder`,
      hook: `Jo roz 1% badhta hai, 1 saal mein pehchan mein nahi aata.`,
      content: igCaptions.emotionalHook,
      description: `Full mindset carousel & Hindi wisdom drop by ${handle}`,
      hashtags: tagsPool.slice(0, 8).join(' '),
      pinnedComment: igPinnedComments.saveTag,
      geoTags: geoLine,
      cta: `Share on your timeline so someone sees this today!`,
      altText: `Facebook mindset post by ${handle}`,
      linkUrl: '',
      settings: {
        postType: contentType === 'short_video' ? 'reel' : 'post',
        accountType: 'page',
        ctaButton: 'none',
      },
    },
    twitter: {
      title: clean,
      hook: `Hard truth on ${clean}:`,
      content: clampText(`Motivation fades in 48 hours.\n${clean} is what builds the year.\n\nWork in silence. Let results make the noise.\n\n— ${handle}`, 240),
      description: `Short viral X post optimized under 280 chars`,
      hashtags: x2Tags,
      pinnedComment: `Bookmark this for the days you feel like quitting.`,
      geoTags: '',
      cta: `Repost if you're locked in.`,
      altText: `${clean} quote card`,
      linkUrl: '',
      settings: {
        longPost: false,
        whoCanReply: 'everyone',
        threadMode: 'single',
      },
    },
    linkedin: {
      title: `${clean}: The Silent Advantage`,
      hook: `${clean} is the most underrated edge in today's distracted world.`,
      content: liCaptions.thoughtLeadership,
      description: `Short & Sharp Alternative:\n${liCaptions.shortSharp}`,
      hashtags: li5Tags,
      pinnedComment: liPinnedComments.poll,
      geoTags: `India • Delhi • Mumbai • Bangalore • Pune`,
      cta: `Repost to help someone in your network.`,
      altText: `LinkedIn mindset carousel by ${handle}`,
      linkUrl: '',
      settings: {
        toneStyle: 'thought_leadership',
        accountType: 'personal',
        postAsCarousel: true,
        repostCta: 'Repost to help someone in your network stay consistent.',
      },
    },
    snapchat: {
      title: clampText(clean, 55),
      hook: `STOP SCROLLING ⚡`,
      content: clampText(`${clean} > Excuses. Roz 1% better bano! Follow ${handle}`, 200),
      description: `9:16 Spotlight vertical hook`,
      hashtags: tiktok5Tags,
      pinnedComment: '',
      geoTags: `India`,
      cta: `Subscribe to ${handle}`,
      altText: `Snapchat Spotlight clip`,
      linkUrl: '',
      settings: {
        deliveryTarget: 'spotlight',
        topic: 'Motivation',
        soundCredit: 'Dark Beat',
      },
    },
    pinterest: {
      title: clampText(`${clean} | 10 Daily Mindset Rules (Infographic)`, 100),
      hook: `Save this 10-step blueprint`,
      content: clampText(`Save this ${clean} visual guide for your daily reset. Includes 3 execution pillars & Hindi wisdom by ${handle}.`, 420),
      description: `Searchable evergreen Pinterest Idea Pin covering ${clean}, focus habits, and self-discipline for students & creators.`,
      hashtags: pin6Tags,
      pinnedComment: '',
      geoTags: `India`,
      cta: `Save to your Mindset Board`,
      altText: `Vertical dark-gold infographic about ${clean} by ${handle}`,
      linkUrl: `https://instagram.com/${handle.replace(/^@/, '')}`,
      settings: {
        boardName: 'Mindset & Daily Discipline',
        pinType: 'idea_pin',
        destinationLink: `https://instagram.com/${handle.replace(/^@/, '')}`,
      },
    },
    telegram: {
      title: `🔥 ${clean}`,
      hook: `<b>${clean.toUpperCase()}</b>`,
      content:
        `Jo insaan khamoshi se roz 1% better banta hai, ek saal mein uski life 37x badal jaati hai.\n\n` +
        `✅ Clarity fix karo\n✅ Distraction cut karo\n✅ Roz prove karo\n\n` +
        `<i>Save & forward to your focus circle!</i> — ${handle}`,
      description: `Formatted Telegram broadcast drop with inline CTA button`,
      hashtags: tagsPool.slice(0, 5).join(' '),
      pinnedComment: '',
      geoTags: `India`,
      cta: `Join & Follow ${handle}`,
      altText: `Telegram channel drop`,
      linkUrl: `https://instagram.com/${handle.replace(/^@/, '')}`,
      settings: {
        parseMode: 'HTML',
        buttonText: `Follow ${handle}`,
        buttonUrl: `https://instagram.com/${handle.replace(/^@/, '')}`,
        disablePreview: 'false',
      },
    },
    reddit: {
      title: clampText(`What actually changed my consistency: ${clean} (No-BS breakdown)`, 280),
      hook: `Here is the exact mindset shift that stopped me from quitting after week 2.`,
      content:
        `For months I kept relying on temporary motivation bursts, only to burn out days later.\n\n` +
        `Shifting to **${clean}** came down to 3 simple rules:\n` +
        `1. Show up for 20 focused minutes even on your worst day.\n` +
        `2. Measure weekly streaks, not daily mood.\n` +
        `3. Keep your goals quiet until the habit is automatic.\n\n` +
        `Curious to hear — what single habit helped you stay consistent longest?`,
      description: `Discussion-first value post tailored for Reddit communities (zero hashtag spam)`,
      hashtags: '',
      pinnedComment: `Happy to share the full 10-step daily checklist if anyone wants it in the replies!`,
      geoTags: '',
      cta: `Drop your biggest consistency hack below.`,
      altText: `Reddit guide post`,
      linkUrl: '',
      settings: {
        subreddit: 'r/selfimprovement',
        flair: 'Mindset',
        postKind: 'text',
      },
    },
    bluesky: {
      title: clean,
      hook: `Daily reminder:`,
      content: clampText(`Motivation is loud.\n${clean} is quiet.\n\nKeep building when nobody is clapping. 🔥\n— ${handle}`, 260),
      description: `AT Protocol concise post (<300 chars)`,
      hashtags: threads3Tags,
      pinnedComment: '',
      geoTags: '',
      cta: `Repost to remind someone.`,
      altText: `${clean} graphic`,
      linkUrl: '',
      settings: {
        lang: 'en',
        replyPolicy: 'everyone',
      },
    },
    discord: {
      title: `⚡ New Mindset Drop: ${clean}`,
      hook: `Hey builders! Naya drop live hai 👇`,
      content:
        `**${clean}**\n` +
        `• Motivation starts the engine, discipline drives the car.\n` +
        `• Focus on today's 1% win.\n\n` +
        `Drop your daily check-in below! — ${handle}`,
      description: `Rich Discord community announcement embed`,
      hashtags: '',
      pinnedComment: '',
      geoTags: '',
      cta: `React 🔥 if you completed today's deep work.`,
      altText: `Discord embed visual`,
      linkUrl: `https://instagram.com/${handle.replace(/^@/, '')}`,
      settings: {
        channelName: '#daily-mindset',
        embedTitle: `🔥 ${clean}`,
        embedColor: '#f59e0b',
        mentionRole: 'none',
      },
    },
    mastodon: {
      title: clean,
      hook: `Thoughts on ${clean}:`,
      content: clampText(`Consistency isn't glamorous, it's repetitive.\n\nDo the work quietly, protect your focus, and let compounding do the heavy lifting.\n\n— ${handle}`, 440),
      description: `Fediverse post with accessibility alt-text`,
      hashtags: tagsPool.slice(0, 5).join(' '),
      pinnedComment: '',
      geoTags: '',
      cta: `Boost if this resonated.`,
      altText: `${clean} dark fire visual slide by ${handle}`,
      linkUrl: '',
      settings: {
        instanceUrl: 'https://mastodon.social',
        visibility: 'public',
        contentWarning: '',
      },
    },
    whatsapp: {
      title: clean,
      hook: `🔥 *${clean}*`,
      content:
        `Aaj ka reminder:\n` +
        `Jo log silent rehkar roz 1% improve karte hain, ek saal mein unki growth 37x ho jaati hai.\n\n` +
        `Save karo aur aage share karo! ⚡\nFollow: ${handle}`,
      description: `WhatsApp Status & Channel formatted message`,
      hashtags: tagsPool.slice(0, 3).join(' '),
      pinnedComment: '',
      geoTags: `India`,
      cta: `Forward to 1 friend who needs this.`,
      altText: `WhatsApp status slide`,
      linkUrl: `https://instagram.com/${handle.replace(/^@/, '')}`,
      settings: {
        deliveryMode: 'share_kit',
        targetType: 'channel',
      },
    },
  };

  // Attach stored channel handles if user customized them
  for (const pid of PLATFORM_ORDER) {
    const chHandle = channelHandleMap.get(pid);
    if (chHandle && platformOverrides[pid]) {
      platformOverrides[pid].accountHandle = chHandle;
    } else if (platformOverrides[pid]) {
      platformOverrides[pid].accountHandle = PLATFORM_SPECS[pid]?.defaultHandle || handle;
    }
  }

  return {
    topic: clean,
    theme,
    contentType,
    profile,
    master: {
      title: masterTitle,
      masterContent: masterCaption,
      hashtags: masterHashtags,
      contentType,
      linkUrl: '',
    },
    carouselSlides,
    thumbnailSpec: {
      ratio: '9:16',
      theme,
      headline: clean.toUpperCase(),
      subline: 'JO KOI NAHI BATATA ⚡',
      footerWatermark: handle,
    },
    igVariants: igCaptions,
    igPinnedComments,
    liVariants: liCaptions,
    liPinnedComments,
    platformOverrides,
    pinWindowMinutes: profile.pinWindowMinutes || 30,
  };
}

/**
 * Optional local Ollama / OpenAI-compatible enrichment when user explicitly opts in.
 * Automatically falls back to null if offline or unreachable.
 */
async function tryExternalLocalLlm({ prompt, systemPrompt, settings }) {
  const mode = settings?.aiMode || 'local_offline';
  if (mode === 'local_ollama') {
    const base = (settings.ollamaBaseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
    const model = settings.ollamaModel || 'qwen2.5:3b';
    const resp = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return null;
    const data = await resp.json().catch(() => ({}));
    return data?.message?.content?.trim() || null;
  }

  if (mode === 'custom_openai_compatible' && settings.aiApiBaseUrl) {
    const base = settings.aiApiBaseUrl.replace(/\/+$/, '');
    const headers = { 'Content-Type': 'application/json' };
    if (settings.aiApiKey) headers.Authorization = `Bearer ${settings.aiApiKey}`;
    const resp = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: settings.aiApiModel || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt },
        ],
        temperature: 0.7,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) return null;
    const data = await resp.json().catch(() => ({}));
    return data?.choices?.[0]?.message?.content?.trim() || null;
  }

  return null;
}

/**
 * Process a Hinglish/English voice or text command using the user's personal Memory Vault.
 */
export async function processVoiceCommand({
  transcript = '',
  memories = [],
  channels = [],
  settings = {},
  activeDraft = {},
} = {}) {
  const raw = String(transcript || '').trim();
  const lower = raw.toLowerCase();
  const profile = extractCreatorProfile(memories);
  const usedMemoryTitles = memories.filter((m) => m.active !== false).map((m) => m.title);

  if (!raw) {
    return {
      ok: false,
      engine: 'local_offline',
      replyText: 'Kuch boliye ya likhiye — jaise "Discipline ke upar 15-platform kit banao" ya "Meri memories batao".',
      spokenText: 'Kuch boliye ya likhiye.',
      actions: [],
      usedMemories: usedMemoryTitles,
    };
  }

  // 1. Save a new personal memory
  if (/^(remember|yaad rakho|memory add|save memory|note karo)\b/i.test(lower)) {
    const fact = raw.replace(/^(remember|yaad rakho|memory add karo|memory add|save memory|note karo)\s*(ki|that|:)?\s*/i, '').trim();
    if (!fact) {
      return {
        ok: true,
        engine: 'local_offline',
        replyText: 'Kya yaad rakhna hai woh bhi boliye! Jaise: "Remember ki mera TikTok handle @the.black.tear.boy hai".',
        spokenText: 'Kya yaad rakhna hai woh boliye.',
        actions: [],
        usedMemories: usedMemoryTitles,
      };
    }
    return {
      ok: true,
      engine: 'local_offline',
      replyText: `Samajh gaya! Maine aapki Personal Memory Vault mein save kar diya: "${fact}"`,
      spokenText: `Done! Maine aapki memory save kar li hai.`,
      actions: [
        {
          type: 'save_memory',
          memory: {
            title: fact.slice(0, 48),
            category: 'custom',
            content: fact,
            tags: ['voice-added'],
          },
        },
      ],
      usedMemories: usedMemoryTitles,
    };
  }

  // 2. Theme change commands
  if (/theme|midnight|clean light|light mode|white mode|day mode|dark fire|gold minimal|neon purple|cyber neon/i.test(lower) && !/generate|kit|post|caption|banao/i.test(lower)) {
    let targetTheme = 'midnight';
    let label = 'Midnight High-Contrast';
    if (/clean light|light mode|light\b|white|day/i.test(lower)) {
      targetTheme = 'light';
      label = 'Clean Light';
    } else if (/dark fire|crimson|laal/i.test(lower)) {
      targetTheme = 'dark_fire';
      label = 'Dark Fire (Crimson + Gold)';
    } else if (/gold minimal|gold|sona/i.test(lower)) {
      targetTheme = 'gold_minimal';
      label = 'Gold Minimal';
    }
    return {
      ok: true,
      engine: 'local_offline',
      replyText: `Theme "${label}" activate kar diya gaya hai!`,
      spokenText: `${label} theme activate ho gaya.`,
      actions: [{ type: 'set_theme', theme: targetTheme }],
      usedMemories: usedMemoryTitles,
    };
  }

  // 3. Navigation commands
  if (/^(open|kholo|go to|dikhao|show|le chalo|tab)\b/i.test(lower) || /(home|dashboard|studio|compose|create|apps|channels|memories|memory|queue|schedule|library|settings)\s*(kholo|open|dikhao|pe jao|par jao)?$/i.test(lower)) {
    const tabMap = [
      [/\b(home|deck|dashboard)\b/i, 'home', 'Phone Home'],
      [/\b(compose|create|studio|fields|post banao)\b/i, 'compose', '15-Platform Studio'],
      [/\b(apps|channels|handles|15 apps)\b/i, 'channels', '15 Social Apps'],
      [/\b(memor|brain|vault)\b/i, 'memories', 'Personal Memory Vault'],
      [/\b(queue|schedule|history)\b/i, 'schedule', 'Queue & History'],
      [/\b(library|vault|templates|media)\b/i, 'library', 'Media & Templates'],
      [/\b(settings|config|pin)\b/i, 'settings', 'App Settings'],
    ];
    for (const [regex, tab, label] of tabMap) {
      if (regex.test(lower) && !/banao|generate|kit|likho/i.test(lower)) {
        return {
          ok: true,
          engine: 'local_offline',
          replyText: `${label} khol raha hoon!`,
          spokenText: `${label} khol raha hoon.`,
          actions: [{ type: 'navigate', tab }],
          usedMemories: usedMemoryTitles,
        };
      }
    }
  }

  // 4. Platform selection commands
  if (/select|chuno|lagao|enable/i.test(lower) && /(all|sab|saare|short video|reels|tiktok|instagram|youtube|threads|linkedin|twitter|pinterest|reddit|telegram|bluesky|discord|mastodon|snapchat|facebook|whatsapp)/i.test(lower)) {
    let selected = [];
    if (/\b(all|sab|saare|15)\b/i.test(lower)) {
      selected = [...PLATFORM_ORDER];
    } else if (/short\s*video|reels?|tiktok\s*type/i.test(lower)) {
      selected = ['instagram', 'tiktok', 'youtube', 'snapchat', 'facebook'];
    } else if (/microblog|text/i.test(lower)) {
      selected = ['threads', 'twitter', 'bluesky', 'mastodon', 'linkedin'];
    } else {
      for (const pid of PLATFORM_ORDER) {
        const spec = PLATFORM_SPECS[pid];
        if (lower.includes(pid) || lower.includes(spec.name.toLowerCase()) || (pid === 'twitter' && /\bx\b/i.test(lower))) {
          selected.push(pid);
        }
      }
    }
    if (selected.length > 0) {
      return {
        ok: true,
        engine: 'local_offline',
        replyText: `${selected.length} platforms select kar diye hain: ${selected.map((p) => PLATFORM_SPECS[p].name).join(', ')}`,
        spokenText: `${selected.length} platforms select ho gaye.`,
        actions: [{ type: 'select_platforms', platforms: selected }],
        usedMemories: usedMemoryTitles,
      };
    }
  }

  // 5. Pin comment 30-min reminder timer
  if (/pin\s*timer|30\s*min|pin\s*reminder/i.test(lower)) {
    return {
      ok: true,
      engine: 'local_offline',
      replyText: `${profile.pinWindowMinutes}-minute Golden Pin Comment Window timer start kar diya hai! Post ke baad Pinned Comment dalna mat bhoolna.`,
      spokenText: `${profile.pinWindowMinutes} minute pin timer start ho gaya.`,
      actions: [{ type: 'start_pin_timer', minutes: profile.pinWindowMinutes }],
      usedMemories: usedMemoryTitles,
    };
  }

  // 6. Query personal memories / identity / rules
  if (/(handle|memory|memories|yaad|template|geo|pin|rules|kaun|profile|kya pata|smjh)/i.test(lower) && !/banao|generate|likho|kit|create/i.test(lower)) {
    const customPart = profile.customMemories.length > 0
      ? `\n• Custom Notes: ${profile.customMemories.slice(0, 3).join(' | ')}`
      : '';
    const reply =
      `Haan, mujhe aapki saari personal memories yaad hain (${profile.memoryCount} active):\n` +
      `• Handle: ${profile.handle}\n` +
      `• Niche & Language: ${profile.niche} (${profile.language})\n` +
      `• Visual Themes: ${profile.themes.join(', ')} (9:16 Thumbnail + 10-Slide Carousel)\n` +
      `• GEO Line: ${profile.geoCities.join(', ')}\n` +
      `• Pin Comment Rule: 4 IG + 2 LinkedIn variants (${profile.pinWindowMinutes}-min window)${customPart}`;
    return {
      ok: true,
      engine: 'local_offline',
      replyText: reply,
      spokenText: `Mujhe aapka handle ${profile.handle}, Hinglish mindset niche, 10 slide carousel template, aur 30 minute pin rule yaad hai.`,
      actions: [],
      usedMemories: usedMemoryTitles,
    };
  }

  // 7. Full 15-Platform Content Kit Generation (Default when asking to create/write/generate)
  const isGenerationIntent = /(banao|likho|generate|create|kit|caption|hashtag|carousel|reel|post|video|hook|draft|content|suggest|idea)/i.test(lower) || raw.split(/\s+/).length >= 3;

  if (isGenerationIntent) {
    const extractedTopic = cleanTopic(raw) || activeDraft?.title || 'Silent Discipline aur Consistency';
    let contentType = activeDraft?.contentType || 'carousel';
    if (/reel|short|tiktok|video|spotlight/i.test(lower)) contentType = 'short_video';
    else if (/long\s*video|youtube\s*video/i.test(lower)) contentType = 'long_video';
    else if (/thread|text|tweet/i.test(lower)) contentType = 'text';

    let theme = 'Dark Fire';
    if (/gold/i.test(lower)) theme = 'Gold Minimal';
    else if (/purple/i.test(lower)) theme = 'Neon Purple';

    const kit = generateFull15PlatformKit({
      topic: extractedTopic,
      contentType,
      theme,
      memories,
      channels,
    });

    // Optional local LLM intro reply if user enabled Ollama/API bridge
    let llmNote = null;
    try {
      const sysPrompt = `You are OmniPost Personal Phone AI for ${profile.handle}. Reply in 2 short Hinglish sentences summarizing the generated 15-platform kit for "${extractedTopic}".`;
      llmNote = await tryExternalLocalLlm({ prompt: raw, systemPrompt: sysPrompt, settings });
    } catch {
      llmNote = null;
    }

    const replyText = llmNote ||
      `Done! "${kit.topic}" par aapki memories (${profile.handle}, Hinglish, ${theme}, India GEO tags, 10-slide carousel + Pin Comments) ke hisaab se saare 15 platforms ka alag-alag organized kit ready kar diya hai!`;

    return {
      ok: true,
      engine: llmNote ? (settings.aiMode || 'local_llm') : 'local_offline',
      replyText,
      spokenText: `Done! ${kit.topic} par saare 15 platforms ka caption, hashtag, description aur pinned comment ready ho gaya hai.`,
      actions: [
        { type: 'apply_kit', kit },
        { type: 'navigate', tab: 'compose' },
      ],
      generatedKit: kit,
      usedMemories: usedMemoryTitles,
    };
  }

  // 8. General helpful assistant reply
  return {
    ok: true,
    engine: 'local_offline',
    replyText: `Main aapka personal OmniPost Voice AI hoon (${profile.handle}). Boliye: "Discipline par 15 platform kit banao", "Dark Fire theme lagao", ya "Remember ki mera TikTok handle @..."`,
    spokenText: 'Main ready hoon. Bataiye kis topic par 15 platform ka post banana hai?',
    actions: [],
    usedMemories: usedMemoryTitles,
  };
}
