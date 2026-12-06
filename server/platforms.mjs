/**
 * Uniform platform capabilities, limits, separate field schemas, and validation rules
 * across all 15 trending high-engagement platforms.
 */

export const PLATFORM_ORDER = [
  'instagram',
  'tiktok',
  'youtube',
  'threads',
  'facebook',
  'twitter',
  'linkedin',
  'snapchat',
  'pinterest',
  'telegram',
  'reddit',
  'bluesky',
  'discord',
  'mastodon',
  'whatsapp',
];

export const PLATFORM_CATEGORIES = {
  short_video: 'Short Video & Viral',
  visual_social: 'Visual & Pins',
  microblog: 'Microblog & Threads',
  community: 'Community & Broadcast',
  messaging: 'Direct & Groups',
};

export const PLATFORM_SPECS = {
  instagram: {
    id: 'instagram',
    name: 'Instagram',
    shortName: 'IG',
    category: 'visual_social',
    tagline: 'Carousels, Reels & Stories',
    engagementScore: 98,
    bestFormat: '10-Slide Carousel / 9:16 Reel',
    peakHoursIST: '7:00 PM - 9:30 PM IST',
    defaultHandle: '@the.black.tear.boy',
    supportsDirectApi: true,
    maxChars: 2200,
    maxTitleChars: 100,
    maxDescriptionChars: 2200,
    optimalHashtags: 15,
    maxImages: 10,
    maxVideos: 1,
    requiresMedia: true,
    requiresVideo: false,
    titleRequired: false,
    supportsText: false,
    supportsCarousel: true,
    supportsShortVideo: true,
    supportsLongVideo: false,
    supportsPinComment: true,
    aggregatorKeys: { ayrshare: 'instagram', postiz: 'instagram' },
    defaultSettings: {
      postType: 'carousel',
      captionStyle: 'viral_hook',
      accountType: 'business',
      isReel: false,
      themePreset: 'Dark Fire',
      audioName: '',
      collabHandle: '',
    },
    nativeFields: [
      { key: 'postType', label: 'Post Format', type: 'select', options: ['carousel', 'reel', 'feed', 'story'] },
      { key: 'captionStyle', label: 'Caption Hook Style', type: 'select', options: ['viral_hook', 'emotional_hook', 'short_punchy'] },
      { key: 'themePreset', label: 'Visual Theme', type: 'select', options: ['Dark Fire', 'Gold Minimal', 'Neon Purple'] },
      { key: 'audioName', label: 'Trending Audio / Sound', type: 'text', placeholder: 'e.g. Dark Motivational Beat' },
      { key: 'collabHandle', label: 'Collab Account', type: 'text', placeholder: '@partner.handle' },
    ],
    notes: 'Requires at least 1 image/carousel or video; 30-min pin comment window maximizes Reel/Carousel reach.',
  },
  tiktok: {
    id: 'tiktok',
    name: 'TikTok',
    shortName: 'TT',
    category: 'short_video',
    tagline: 'Viral Short Videos, Sounds & Photo Mode',
    engagementScore: 99,
    bestFormat: '9:16 Vertical Video / Photo Carousel',
    peakHoursIST: '6:30 PM - 10:00 PM IST',
    defaultHandle: '@the.black.tear.boy',
    supportsDirectApi: false,
    maxChars: 4000,
    maxTitleChars: 90,
    maxDescriptionChars: 4000,
    optimalHashtags: 5,
    maxImages: 35,
    maxVideos: 1,
    requiresMedia: true,
    requiresVideo: false,
    titleRequired: false,
    supportsText: false,
    supportsCarousel: true,
    supportsShortVideo: true,
    supportsLongVideo: true,
    supportsPinComment: true,
    aggregatorKeys: { ayrshare: 'tiktok', postiz: 'tiktok' },
    defaultSettings: {
      privacy: 'public',
      soundName: '',
      coverText: '',
      allowDuet: 'yes',
      allowStitch: 'yes',
      allowComments: 'yes',
      aiLabel: 'no',
    },
    nativeFields: [
      { key: 'coverText', label: 'Cover Hook Text', type: 'text', placeholder: 'STOP SCROLLING...' },
      { key: 'soundName', label: 'Trending Sound / Audio', type: 'text', placeholder: 'Original Sound / Viral Beat' },
      { key: 'privacy', label: 'Who Can Watch', type: 'select', options: ['public', 'friends', 'private'] },
      { key: 'allowDuet', label: 'Allow Duet', type: 'select', options: ['yes', 'no'] },
      { key: 'allowStitch', label: 'Allow Stitch', type: 'select', options: ['yes', 'no'] },
    ],
    notes: 'Supports 9:16 video and multi-photo swipe carousels. High-retention 3-sec hook + 5 focused hashtags work best.',
  },
  youtube: {
    id: 'youtube',
    name: 'YouTube',
    shortName: 'YT',
    category: 'short_video',
    tagline: 'Shorts, Long Videos & Thumbnails',
    engagementScore: 96,
    bestFormat: 'YouTube Shorts (<60s) / Deep Dive',
    peakHoursIST: '5:30 PM - 8:30 PM IST',
    defaultHandle: '@the.black.tear.boy',
    supportsDirectApi: true,
    maxChars: 5000,
    maxTitleChars: 100,
    maxDescriptionChars: 5000,
    optimalHashtags: 15,
    maxImages: 0,
    maxVideos: 1,
    requiresMedia: true,
    requiresVideo: true,
    titleRequired: true,
    supportsText: false,
    supportsCarousel: false,
    supportsShortVideo: true,
    supportsLongVideo: true,
    supportsPinComment: true,
    aggregatorKeys: { ayrshare: 'youtube', postiz: 'youtube' },
    defaultSettings: {
      visibility: 'public',
      isShorts: true,
      category: '22',
      madeForKids: 'no',
      thumbnailStyle: 'Dark Fire',
      chapters: '',
    },
    nativeFields: [
      { key: 'visibility', label: 'Visibility', type: 'select', options: ['public', 'unlisted', 'private'] },
      { key: 'isShorts', label: 'Format Type', type: 'boolean', trueLabel: 'YouTube Shorts', falseLabel: 'Long Video' },
      { key: 'category', label: 'Category ID', type: 'select', options: ['22', '27', '26', '24', '28'] },
      { key: 'thumbnailStyle', label: '9:16 / 16:9 Thumbnail Theme', type: 'select', options: ['Dark Fire', 'Gold Minimal'] },
      { key: 'chapters', label: 'Video Chapters / Timestamps', type: 'textarea', placeholder: '00:00 Hook\n00:15 Core Truth\n00:45 Action Plan' },
    ],
    notes: 'Requires a video file and a video title (max 100 chars). Separate Description, Tags & Pinned Comment supported.',
  },
  threads: {
    id: 'threads',
    name: 'Threads',
    shortName: 'TH',
    category: 'microblog',
    tagline: 'High-Reach Text Hooks & Carousels',
    engagementScore: 93,
    bestFormat: 'Conversational Hook + Poll/Reply',
    peakHoursIST: '8:00 PM - 10:30 PM IST',
    defaultHandle: '@the.black.tear.boy',
    supportsDirectApi: false,
    maxChars: 500,
    maxTitleChars: 80,
    maxDescriptionChars: 500,
    optimalHashtags: 3,
    maxImages: 20,
    maxVideos: 1,
    requiresMedia: false,
    requiresVideo: false,
    titleRequired: false,
    supportsText: true,
    supportsCarousel: true,
    supportsShortVideo: true,
    supportsLongVideo: false,
    supportsPinComment: true,
    aggregatorKeys: { ayrshare: 'threads', postiz: 'threads' },
    defaultSettings: {
      topicTag: 'Mindset',
      replyControl: 'everyone',
      quoteBoost: 'yes',
    },
    nativeFields: [
      { key: 'topicTag', label: 'Threads Topic Tag', type: 'text', placeholder: 'e.g. Mindset, Motivation, IndiaCreators' },
      { key: 'replyControl', label: 'Who Can Reply', type: 'select', options: ['everyone', 'accounts_you_follow', 'mentioned'] },
    ],
    notes: 'Meta Threads rewards punchy opinions, 1 topic tag, and quick conversational replies under 500 chars.',
  },
  facebook: {
    id: 'facebook',
    name: 'Facebook',
    shortName: 'FB',
    category: 'visual_social',
    tagline: 'Pages, Reels & Stories',
    engagementScore: 89,
    bestFormat: 'Facebook Reels / Shareable Quote',
    peakHoursIST: '7:00 PM - 9:00 PM IST',
    defaultHandle: 'The Black Tear Boy',
    supportsDirectApi: true,
    maxChars: 63206,
    maxTitleChars: 120,
    maxDescriptionChars: 63206,
    optimalHashtags: 8,
    maxImages: 10,
    maxVideos: 1,
    requiresMedia: false,
    requiresVideo: false,
    titleRequired: false,
    supportsText: true,
    supportsCarousel: true,
    supportsShortVideo: true,
    supportsLongVideo: true,
    supportsPinComment: true,
    aggregatorKeys: { ayrshare: 'facebook', postiz: 'facebook' },
    defaultSettings: {
      postType: 'post',
      accountType: 'page',
      ctaButton: 'none',
    },
    nativeFields: [
      { key: 'postType', label: 'Post Type', type: 'select', options: ['post', 'reel', 'story'] },
      { key: 'accountType', label: 'Destination', type: 'select', options: ['page', 'group'] },
      { key: 'ctaButton', label: 'Action Button', type: 'select', options: ['none', 'learn_more', 'watch_more', 'send_message'] },
    ],
    notes: 'Official APIs publish to Facebook Pages; Reels & link shares work seamlessly via 1-Tap Share or Direct Token.',
  },
  twitter: {
    id: 'twitter',
    name: 'X (Twitter)',
    shortName: 'X',
    category: 'microblog',
    tagline: 'Viral Posts, Threads & Media',
    engagementScore: 91,
    bestFormat: 'Sharp Hook / Multi-Slide Thread',
    peakHoursIST: '8:30 PM - 11:00 PM IST',
    defaultHandle: '@the_blacktearboy',
    supportsDirectApi: true,
    maxChars: 280,
    premiumMaxChars: 25000,
    maxTitleChars: 80,
    maxDescriptionChars: 280,
    optimalHashtags: 2,
    maxImages: 4,
    maxVideos: 1,
    requiresMedia: false,
    requiresVideo: false,
    titleRequired: false,
    supportsText: true,
    supportsCarousel: true,
    supportsShortVideo: true,
    supportsLongVideo: false,
    supportsPinComment: true,
    aggregatorKeys: { ayrshare: 'twitter', postiz: 'x' },
    defaultSettings: {
      longPost: false,
      whoCanReply: 'everyone',
      threadMode: 'single',
    },
    nativeFields: [
      { key: 'longPost', label: 'X Premium Long Post (25k chars)', type: 'boolean', trueLabel: 'Enabled', falseLabel: 'Standard 280' },
      { key: 'whoCanReply', label: 'Reply Settings', type: 'select', options: ['everyone', 'following', 'mentioned'] },
      { key: 'threadMode', label: 'Post Style', type: 'select', options: ['single', 'thread_starter'] },
    ],
    notes: 'Standard X limit is 280 chars & up to 4 images per post (or enable X Premium Long Post in override).',
  },
  linkedin: {
    id: 'linkedin',
    name: 'LinkedIn',
    shortName: 'IN',
    category: 'community',
    tagline: 'Thought Leadership, Carousels & Insights',
    engagementScore: 94,
    bestFormat: 'PDF/Image Carousel + Deep Insight',
    peakHoursIST: '9:00 AM - 11:30 AM IST',
    defaultHandle: 'Creator Profile',
    supportsDirectApi: true,
    maxChars: 3000,
    maxTitleChars: 120,
    maxDescriptionChars: 3000,
    optimalHashtags: 5,
    maxImages: 9,
    maxVideos: 1,
    requiresMedia: false,
    requiresVideo: false,
    titleRequired: false,
    supportsText: true,
    supportsCarousel: true,
    supportsShortVideo: true,
    supportsLongVideo: true,
    supportsPinComment: true,
    aggregatorKeys: { ayrshare: 'linkedin', postiz: 'linkedin' },
    defaultSettings: {
      accountType: 'personal',
      toneStyle: 'thought_leadership',
      postAsCarousel: true,
      repostCta: 'Repost to help someone in your network.',
    },
    nativeFields: [
      { key: 'toneStyle', label: 'Writing Tone', type: 'select', options: ['thought_leadership', 'short_sharp'] },
      { key: 'accountType', label: 'Account Type', type: 'select', options: ['personal', 'page'] },
      { key: 'postAsCarousel', label: 'Post Images as Carousel', type: 'boolean', trueLabel: 'Carousel ON', falseLabel: 'Standard Grid' },
      { key: 'repostCta', label: 'Repost / Network CTA', type: 'text', placeholder: 'Repost to inspire your network.' },
    ],
    notes: 'Professional tone, minimal emojis, strong opening line + Repost CTA & Value Poll in pinned comments.',
  },
  snapchat: {
    id: 'snapchat',
    name: 'Snapchat',
    shortName: 'SC',
    category: 'short_video',
    tagline: 'Spotlight Viral Clips & Public Stories',
    engagementScore: 90,
    bestFormat: '9:16 Spotlight (15-60s)',
    peakHoursIST: '7:30 PM - 11:00 PM IST',
    defaultHandle: '@the.black.tear.boy',
    supportsDirectApi: false,
    maxChars: 250,
    maxTitleChars: 60,
    maxDescriptionChars: 250,
    optimalHashtags: 5,
    maxImages: 1,
    maxVideos: 1,
    requiresMedia: true,
    requiresVideo: false,
    titleRequired: false,
    supportsText: false,
    supportsCarousel: false,
    supportsShortVideo: true,
    supportsLongVideo: false,
    supportsPinComment: false,
    aggregatorKeys: { ayrshare: null, postiz: null },
    defaultSettings: {
      deliveryTarget: 'spotlight',
      topic: 'Motivation',
      soundCredit: '',
    },
    nativeFields: [
      { key: 'deliveryTarget', label: 'Snapchat Surface', type: 'select', options: ['spotlight', 'public_story'] },
      { key: 'topic', label: 'Spotlight Topic', type: 'text', placeholder: 'e.g. Mindset, Motivation, Lifestyle' },
      { key: 'soundCredit', label: 'Lens / Sound Name', type: 'text', placeholder: 'Optional Spotlight Sound' },
    ],
    notes: 'Vertical 9:16 video/photo works best on Snapchat Spotlight for massive organic discovery in India.',
  },
  pinterest: {
    id: 'pinterest',
    name: 'Pinterest',
    shortName: 'PIN',
    category: 'visual_social',
    tagline: 'Idea Pins, Infographics & Evergreen Search',
    engagementScore: 88,
    bestFormat: '2:3 / 9:16 Carousel Idea Pin',
    peakHoursIST: '8:00 PM - 11:00 PM IST',
    defaultHandle: '@theblacktearboy',
    supportsDirectApi: false,
    maxChars: 500,
    maxTitleChars: 100,
    maxDescriptionChars: 500,
    optimalHashtags: 6,
    maxImages: 5,
    maxVideos: 1,
    requiresMedia: true,
    requiresVideo: false,
    titleRequired: false,
    supportsText: false,
    supportsCarousel: true,
    supportsShortVideo: true,
    supportsLongVideo: false,
    supportsPinComment: false,
    aggregatorKeys: { ayrshare: 'pinterest', postiz: 'pinterest' },
    defaultSettings: {
      boardName: 'Mindset & Daily Discipline',
      pinType: 'idea_pin',
      destinationLink: '',
    },
    nativeFields: [
      { key: 'boardName', label: 'Pinterest Board Name', type: 'text', placeholder: 'e.g. Mindset & Daily Discipline' },
      { key: 'pinType', label: 'Pin Format', type: 'select', options: ['idea_pin', 'standard_pin', 'video_pin'] },
      { key: 'destinationLink', label: 'Pin Destination URL', type: 'text', placeholder: 'https://instagram.com/the.black.tear.boy' },
    ],
    notes: 'Search-driven evergreen traffic! Always fill SEO Title, Description, Alt Text, and Board Name.',
  },
  telegram: {
    id: 'telegram',
    name: 'Telegram',
    shortName: 'TG',
    category: 'community',
    tagline: 'Broadcast Channels, Communities & Media Drops',
    engagementScore: 92,
    bestFormat: 'Formatted Broadcast + Inline CTA Button',
    peakHoursIST: '6:00 PM - 9:30 PM IST',
    defaultHandle: '@theblacktearboy',
    supportsDirectApi: true,
    maxChars: 4096,
    maxTitleChars: 120,
    maxDescriptionChars: 4096,
    optimalHashtags: 5,
    maxImages: 10,
    maxVideos: 1,
    requiresMedia: false,
    requiresVideo: false,
    titleRequired: false,
    supportsText: true,
    supportsCarousel: true,
    supportsShortVideo: true,
    supportsLongVideo: true,
    supportsPinComment: false,
    aggregatorKeys: { ayrshare: 'telegram', postiz: 'telegram' },
    defaultSettings: {
      parseMode: 'HTML',
      disablePreview: 'false',
      buttonText: 'Follow on Instagram',
      buttonUrl: 'https://instagram.com/the.black.tear.boy',
    },
    nativeFields: [
      { key: 'parseMode', label: 'Formatting Mode', type: 'select', options: ['HTML', 'Markdown', 'Plain'] },
      { key: 'buttonText', label: 'Inline CTA Button Label', type: 'text', placeholder: 'Watch Full Reel' },
      { key: 'buttonUrl', label: 'Inline CTA Button URL', type: 'text', placeholder: 'https://instagram.com/the.black.tear.boy' },
      { key: 'disablePreview', label: 'Disable Link Preview', type: 'select', options: ['false', 'true'] },
    ],
    notes: 'Supports 100% Free Direct Bot API auto-posting! Create a bot via @BotFather and add it as channel admin.',
  },
  reddit: {
    id: 'reddit',
    name: 'Reddit',
    shortName: 'RD',
    category: 'community',
    tagline: 'Subreddits, Long-Form Stories & Discussions',
    engagementScore: 91,
    bestFormat: 'Value Story / High-Signal Advice Post',
    peakHoursIST: '7:00 PM - 11:30 PM IST',
    defaultHandle: 'u/theblacktearboy',
    supportsDirectApi: false,
    maxChars: 40000,
    maxTitleChars: 300,
    maxDescriptionChars: 40000,
    optimalHashtags: 0,
    maxImages: 20,
    maxVideos: 1,
    requiresMedia: false,
    requiresVideo: false,
    titleRequired: false,
    supportsText: true,
    supportsCarousel: true,
    supportsShortVideo: true,
    supportsLongVideo: true,
    supportsPinComment: true,
    aggregatorKeys: { ayrshare: 'reddit', postiz: 'reddit' },
    defaultSettings: {
      subreddit: 'r/selfimprovement',
      flair: 'Mindset',
      postKind: 'text',
      nsfw: 'false',
    },
    nativeFields: [
      { key: 'subreddit', label: 'Target Subreddit', type: 'text', placeholder: 'r/selfimprovement' },
      { key: 'flair', label: 'Post Flair', type: 'text', placeholder: 'Motivation / Discussion' },
      { key: 'postKind', label: 'Submission Type', type: 'select', options: ['text', 'link', 'media'] },
    ],
    notes: 'Avoid hashtag spam on Reddit; focus on strong Title, genuine value body, and clean Subreddit + Flair.',
  },
  bluesky: {
    id: 'bluesky',
    name: 'Bluesky',
    shortName: 'BSKY',
    category: 'microblog',
    tagline: 'Open AT Protocol Microblog & Clips',
    engagementScore: 87,
    bestFormat: 'Concise Insight + 4 Images / Video',
    peakHoursIST: '8:00 PM - 11:00 PM IST',
    defaultHandle: 'theblacktearboy.bsky.social',
    supportsDirectApi: true,
    maxChars: 300,
    maxTitleChars: 80,
    maxDescriptionChars: 300,
    optimalHashtags: 3,
    maxImages: 4,
    maxVideos: 1,
    requiresMedia: false,
    requiresVideo: false,
    titleRequired: false,
    supportsText: true,
    supportsCarousel: true,
    supportsShortVideo: true,
    supportsLongVideo: false,
    supportsPinComment: false,
    aggregatorKeys: { ayrshare: 'bluesky', postiz: 'bluesky' },
    defaultSettings: {
      lang: 'en',
      replyPolicy: 'everyone',
    },
    nativeFields: [
      { key: 'lang', label: 'Post Language', type: 'select', options: ['en', 'hi'] },
      { key: 'replyPolicy', label: 'Reply Policy', type: 'select', options: ['everyone', 'following', 'nobody'] },
    ],
    notes: 'Supports 100% Free Direct AT Protocol Auto-Post using your Bluesky Handle + App Password (300 grapheme limit).',
  },
  discord: {
    id: 'discord',
    name: 'Discord',
    shortName: 'DC',
    category: 'community',
    tagline: 'Community Servers, Rich Embeds & Drops',
    engagementScore: 86,
    bestFormat: 'Rich Embed Card + Media Drop',
    peakHoursIST: '7:30 PM - 11:30 PM IST',
    defaultHandle: 'Creator Server',
    supportsDirectApi: true,
    maxChars: 2000,
    maxTitleChars: 256,
    maxDescriptionChars: 4096,
    optimalHashtags: 0,
    maxImages: 10,
    maxVideos: 1,
    requiresMedia: false,
    requiresVideo: false,
    titleRequired: false,
    supportsText: true,
    supportsCarousel: true,
    supportsShortVideo: true,
    supportsLongVideo: false,
    supportsPinComment: false,
    aggregatorKeys: { ayrshare: null, postiz: 'discord' },
    defaultSettings: {
      channelName: '#daily-mindset',
      embedTitle: '',
      embedColor: '#f59e0b',
      mentionRole: 'none',
    },
    nativeFields: [
      { key: 'channelName', label: 'Server Channel', type: 'text', placeholder: '#announcements' },
      { key: 'embedTitle', label: 'Embed Card Header', type: 'text', placeholder: 'New Drop Live!' },
      { key: 'embedColor', label: 'Embed Accent Color', type: 'text', placeholder: '#f59e0b' },
      { key: 'mentionRole', label: 'Ping / Mention', type: 'select', options: ['none', '@here', '@everyone'] },
    ],
    notes: 'Supports instant 100% Free Direct Auto-Post via any Discord Channel Webhook URL!',
  },
  mastodon: {
    id: 'mastodon',
    name: 'Mastodon',
    shortName: 'MAST',
    category: 'microblog',
    tagline: 'Fediverse Microblogging & Communities',
    engagementScore: 82,
    bestFormat: 'Thoughtful Post + Alt-Tagged Media',
    peakHoursIST: '7:00 PM - 10:00 PM IST',
    defaultHandle: '@theblacktearboy@mastodon.social',
    supportsDirectApi: true,
    maxChars: 500,
    maxTitleChars: 80,
    maxDescriptionChars: 500,
    optimalHashtags: 5,
    maxImages: 4,
    maxVideos: 1,
    requiresMedia: false,
    requiresVideo: false,
    titleRequired: false,
    supportsText: true,
    supportsCarousel: true,
    supportsShortVideo: true,
    supportsLongVideo: false,
    supportsPinComment: false,
    aggregatorKeys: { ayrshare: null, postiz: 'mastodon' },
    defaultSettings: {
      instanceUrl: 'https://mastodon.social',
      visibility: 'public',
      contentWarning: '',
    },
    nativeFields: [
      { key: 'instanceUrl', label: 'Mastodon Instance URL', type: 'text', placeholder: 'https://mastodon.social' },
      { key: 'visibility', label: 'Visibility', type: 'select', options: ['public', 'unlisted', 'followers'] },
      { key: 'contentWarning', label: 'Content Warning / Topic Header', type: 'text', placeholder: 'Optional spoiler / topic label' },
    ],
    notes: 'Supports 100% Free Direct Mastodon REST API auto-post with instance URL + access token.',
  },
  whatsapp: {
    id: 'whatsapp',
    name: 'WhatsApp',
    shortName: 'WA',
    category: 'messaging',
    tagline: 'Status Kit, Channels, Cloud API & Bridge',
    engagementScore: 95,
    bestFormat: 'Status / Channel Broadcast Drop',
    peakHoursIST: '8:00 AM - 10:00 PM IST',
    defaultHandle: 'Personal Status & Channel',
    supportsDirectApi: false,
    maxChars: 4096,
    maxTitleChars: 100,
    maxDescriptionChars: 4096,
    optimalHashtags: 3,
    maxImages: 10,
    maxVideos: 1,
    requiresMedia: false,
    requiresVideo: false,
    titleRequired: false,
    supportsText: true,
    supportsCarousel: true,
    supportsShortVideo: true,
    supportsLongVideo: false,
    supportsPinComment: false,
    aggregatorKeys: { ayrshare: null, postiz: null },
    defaultSettings: {
      deliveryMode: 'share_kit',
      targetType: 'channel',
      recipients: '',
    },
    nativeFields: [
      { key: 'targetType', label: 'Share Destination', type: 'select', options: ['channel', 'status', 'broadcast'] },
      { key: 'deliveryMode', label: 'Delivery Mode', type: 'select', options: ['share_kit', 'cloud_api', 'bridge_webhook'] },
    ],
    notes: 'Auto-send works via Cloud API or custom webhook bridge; Status/Channels use 1-Tap Phone Share.',
  },
};

export const VALID_CONTENT_TYPES = ['text', 'image', 'carousel', 'short_video', 'long_video'];

/**
 * Resolve final hook, caption, description, hashtags, pinned comment, GEO tags, CTA,
 * and media list for a specific platform, applying per-platform structured overrides.
 */
export function resolvePlatformPayload(post, platformId, channelRow = null, allMedia = []) {
  const spec = PLATFORM_SPECS[platformId];
  if (!spec) {
    throw new Error(`Unknown platform: ${platformId}`);
  }

  const overrides = (post.platformOverrides && post.platformOverrides[platformId]) || {};
  const channelDefaults = (channelRow && channelRow.defaultSettings) || spec.defaultSettings;

  const content = typeof overrides.content === 'string' && overrides.content.trim().length > 0
    ? overrides.content
    : (post.masterContent || '');

  const hook = typeof overrides.hook === 'string' ? overrides.hook.trim() : '';

  const title = typeof overrides.title === 'string' && overrides.title.trim().length > 0
    ? overrides.title.trim()
    : (post.title || '').trim();

  const description = typeof overrides.description === 'string' ? overrides.description.trim() : '';

  const hashtags = typeof overrides.hashtags === 'string'
    ? overrides.hashtags.trim()
    : (post.hashtags || '').trim();

  const pinnedComment = typeof overrides.pinnedComment === 'string' ? overrides.pinnedComment.trim() : '';
  const geoTags = typeof overrides.geoTags === 'string' ? overrides.geoTags.trim() : '';
  const cta = typeof overrides.cta === 'string' ? overrides.cta.trim() : '';
  const altText = typeof overrides.altText === 'string' ? overrides.altText.trim() : '';

  const parts = [];
  if (hook && !content.includes(hook)) {
    parts.push(hook);
  }
  if (content) {
    parts.push(content);
  }
  if (description && description !== content && !content.includes(description)) {
    parts.push(description);
  }
  if (cta && !content.includes(cta) && !description.includes(cta)) {
    parts.push(cta);
  }
  if (geoTags && !content.includes(geoTags) && !description.includes(geoTags)) {
    parts.push(geoTags);
  }

  const coreText = parts.join('\n\n');
  const combinedText = hashtags && !coreText.includes(hashtags)
    ? (coreText ? `${coreText}\n\n${hashtags}` : hashtags)
    : coreText;

  const linkUrl = typeof overrides.linkUrl === 'string'
    ? overrides.linkUrl.trim()
    : (post.linkUrl || '').trim();

  const images = allMedia.filter((m) => m.mediaKind === 'image');
  const videos = allMedia.filter((m) => m.mediaKind === 'video');

  // For YouTube, a separate image in the attachment list acts as an optional video thumbnail.
  let usableImages = images;
  let thumbnail = null;
  if (platformId === 'youtube') {
    thumbnail = images[0] || null;
    usableImages = [];
  } else if (spec.maxImages > 0 && images.length > spec.maxImages) {
    usableImages = images.slice(0, spec.maxImages);
  }

  const usableVideos = spec.maxVideos > 0 ? videos.slice(0, spec.maxVideos) : [];

  return {
    platform: platformId,
    spec,
    text: combinedText,
    rawContent: content,
    hook,
    description,
    hashtags,
    pinnedComment,
    geoTags,
    cta,
    altText,
    title,
    linkUrl,
    images: usableImages,
    videos: usableVideos,
    thumbnail,
    trimmedImagesCount: Math.max(0, images.length - usableImages.length),
    settings: { ...spec.defaultSettings, ...channelDefaults, ...(overrides.settings || {}) },
  };
}

/**
 * Validate a resolved platform payload against platform rules.
 * Returns { ok, errors: string[], warnings: string[] }.
 */
export function validatePlatformPayload(resolved, postContentType = 'text') {
  const { spec, text, title, hashtags, images, videos, trimmedImagesCount, settings } = resolved;
  const errors = [];
  const warnings = [];

  const maxChars = resolved.platform === 'twitter' && settings.longPost
    ? spec.premiumMaxChars
    : spec.maxChars;

  if (!text.trim() && images.length === 0 && videos.length === 0) {
    errors.push(`${spec.name}: Post text ya media empty hai.`);
  }

  if (text.length > maxChars) {
    errors.push(`${spec.name}: Text ${text.length}/${maxChars} characters limit se zyada hai.`);
  }

  if (spec.requiresVideo && videos.length === 0) {
    errors.push(`${spec.name}: Video file zaroori hai.`);
  } else if (spec.requiresMedia && images.length === 0 && videos.length === 0) {
    errors.push(`${spec.name}: Kam se kam 1 image ya video zaroori hai.`);
  }

  if (spec.titleRequired) {
    if (!title) {
      errors.push(`${spec.name}: Video Title zaroori hai.`);
    } else if (title.length > spec.maxTitleChars) {
      errors.push(`${spec.name}: Title ${title.length}/${spec.maxTitleChars} chars se zyada hai.`);
    }
  } else if (title && spec.maxTitleChars && title.length > spec.maxTitleChars) {
    warnings.push(`${spec.name}: Title ${title.length}/${spec.maxTitleChars} chars se lamba hai.`);
  }

  if (resolved.platform !== 'youtube' && trimmedImagesCount > 0) {
    warnings.push(`${spec.name}: Max ${spec.maxImages} images support hoti hain — pehli ${spec.maxImages} bheji jayengi.`);
  }

  if (postContentType === 'long_video' && !spec.supportsLongVideo) {
    warnings.push(`${spec.name}: Long videos (>60-140s) par auto-trim ya size limit lag sakti hai.`);
  }

  const tagCount = (hashtags || '').split(/\s+/).filter((t) => t.startsWith('#')).length;
  if (spec.optimalHashtags === 0 && tagCount > 0) {
    warnings.push(`${spec.name}: Hashtags zyada effective nahi hote — organic title/body use karein.`);
  } else if (spec.optimalHashtags > 0 && tagCount > spec.optimalHashtags + 3) {
    warnings.push(`${spec.name}: ${tagCount} hashtags lage hain (recommended ~${spec.optimalHashtags}).`);
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
  };
}
