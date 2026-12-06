import fs from 'node:fs';
import path from 'node:path';

const FALLBACK_MEMORIES = [
  {
    id: 'mem_hinglish_voice',
    title: 'Hinglish Communication Style',
    category: 'voice',
    content: 'User communicates in Hinglish (Hindi + English mix, Roman script) for Indian creators & audience. Keep technical terms in English.',
    tags: ['hinglish', 'language', 'india', 'tone'],
    source: 'core_seed',
  },
  {
    id: 'mem_creator_identity',
    title: 'Creator Handle & Brand Identity (@the.black.tear.boy)',
    category: 'identity',
    content: 'INSTAGRAM HANDLE: @the.black.tear.boy — Always include in every carousel slide watermark, 9:16 thumbnail footer, all captions GEO lines, all pinned comments GEO lines, and CTA slides.',
    tags: ['@the.black.tear.boy', 'handle', 'watermark', 'instagram', 'brand'],
    source: 'core_seed',
  },
  {
    id: 'mem_signature_template',
    title: 'Signature 10-Slide Carousel & Visual Themes',
    category: 'template',
    content: 'Niche: Motivational & Mindset content. Visual themes: Dark Fire (crimson/red + gold), Gold Minimal (black + gold), Neon Purple. Carousel 10 slides: Hook → Truth → Value list → Quote → Deep dive → Pillars → Wake-up call → Hindi wisdom → Harsh truth → CTA. Thumbnail 9:16 ratio (Dark Fire + Gold Minimal).',
    tags: ['carousel', '10-slides', 'dark-fire', 'gold-minimal', 'neon-purple', 'mindset'],
    source: 'core_seed',
  },
  {
    id: 'mem_captions_pin_rules',
    title: 'Captions, India GEO Tags & 30-Min Pin Comment Formula',
    category: 'platforms',
    content: 'Instagram captions: 3 types (Viral Hook, Emotional Hook, Short Punchy) + India GEO tags (Delhi, Mumbai, Bangalore, Pune, Hyderabad, Chennai, Kolkata) + 15 hashtags. LinkedIn captions: 2 types (Thought Leadership, Short & Sharp, minimal emojis, reposts CTA). Pinned comments: 4 IG (Max Engagement Poll, Save+Tag, Follow CTA, Story Hook) + 2 LinkedIn (Poll, Value CTA) with GEO tags + 10 hashtags. Pin window reminder: first 30 minutes after posting.',
    tags: ['captions', 'geo-tags', 'pinned-comment', '30-min', 'hashtags', 'linkedin'],
    source: 'core_seed',
  },
];

function parseMarkdownMemory(filePath, relKey) {
  const raw = fs.readFileSync(filePath, 'utf8');
  let description = '';
  let body = raw.trim();

  if (raw.startsWith('---')) {
    const endIdx = raw.indexOf('\n---', 3);
    if (endIdx !== -1) {
      const front = raw.slice(3, endIdx);
      body = raw.slice(endIdx + 4).trim();
      const descMatch = front.match(/^description:\s*(.+)$/im);
      if (descMatch) description = descMatch[1].trim();
    }
  }

  const baseName = path.basename(filePath, '.md');
  const lower = `${baseName} ${description} ${body}`.toLowerCase();
  let category = 'custom';
  if (lower.includes('hinglish') || lower.includes('language')) category = 'voice';
  else if (lower.includes('handle') || lower.includes('@')) category = 'identity';
  if (lower.includes('template') || lower.includes('carousel') || lower.includes('caption')) category = 'template';

  const tags = [];
  if (lower.includes('hinglish')) tags.push('hinglish');
  if (lower.includes('instagram')) tags.push('instagram');
  if (lower.includes('linkedin')) tags.push('linkedin');
  if (lower.includes('tiktok')) tags.push('tiktok');
  const handleMatches = body.match(/@[a-zA-Z0-9_.]+/g);
  if (handleMatches) {
    for (const h of handleMatches.slice(0, 3)) tags.push(h);
  }

  return {
    id: `mem_disk_${relKey.replace(/[^a-zA-Z0-9]+/g, '_').toLowerCase()}`,
    title: description || baseName.replace(/[-_]+/g, ' '),
    category,
    content: body,
    tags: Array.from(new Set(tags)),
    source: `disk:${relKey}`,
  };
}

/**
 * Load user memories from ~/.antigem/memory (if present) merged with core defaults.
 */
export function loadMemoriesFromDisk(memoryDir) {
  const discovered = [];

  if (memoryDir && fs.existsSync(memoryDir)) {
    const subdirs = ['global', 'projects'];
    for (const sub of subdirs) {
      const dirPath = path.join(memoryDir, sub);
      if (!fs.existsSync(dirPath)) continue;
      const walk = (curDir, prefix) => {
        for (const entry of fs.readdirSync(curDir, { withFileTypes: true })) {
          const full = path.join(curDir, entry.name);
          const rel = `${prefix}/${entry.name}`;
          if (entry.isDirectory()) {
            walk(full, rel);
          } else if (entry.isFile() && entry.name.endsWith('.md')) {
            try {
              discovered.push(parseMarkdownMemory(full, rel));
            } catch {
              // Ignore unreadable individual markdown file
            }
          }
        }
      };
      walk(dirPath, sub);
    }
  }

  if (discovered.length > 0) {
    // Also ensure structured identity/template split entries exist if a single file covers all
    const combinedText = discovered.map((d) => d.content).join('\n');
    const extras = FALLBACK_MEMORIES.filter((fb) => {
      if (fb.id === 'mem_hinglish_voice' && combinedText.toLowerCase().includes('hinglish')) return false;
      if (fb.id === 'mem_creator_identity' && combinedText.includes('@the.black.tear.boy')) return false;
      if (fb.id === 'mem_signature_template' && combinedText.toLowerCase().includes('dark fire')) return false;
      if (fb.id === 'mem_captions_pin_rules' && combinedText.toLowerCase().includes('pinned comments')) return false;
      return true;
    });
    return [...discovered, ...extras];
  }

  return FALLBACK_MEMORIES;
}

/**
 * Extract actionable creator persona & formatting preferences from active memory records.
 */
export function extractCreatorProfile(memories = []) {
  const active = memories.filter((m) => m.active !== false);
  const allText = active.map((m) => `${m.title}\n${m.content}`).join('\n');

  const igMatch = allText.match(/INSTAGRAM HANDLE:\s*(@[a-zA-Z0-9_.]+)/i)
    || allText.match(/(@the\.black\.tear\.boy)/i)
    || allText.match(/(@[a-zA-Z0-9_.]{3,30})/);

  const handle = igMatch ? igMatch[1] : '@the.black.tear.boy';

  const geoMatch = allText.match(/India GEO tags\s*\(([^)]+)\)/i);
  const geoCities = geoMatch
    ? geoMatch[1].split(',').map((s) => s.trim()).filter(Boolean)
    : ['Delhi', 'Mumbai', 'Bangalore', 'Pune', 'Hyderabad', 'Chennai', 'Kolkata'];

  const isHinglish = /hinglish/i.test(allText);
  const niche = /motivational|mindset/i.test(allText) ? 'Mindset & Motivation' : 'Creator Growth';

  const pinMatch = allText.match(/first\s+(\d+)\s+minutes/i);
  const pinWindowMinutes = pinMatch ? Number(pinMatch[1]) : 30;

  return {
    handle,
    niche,
    language: isHinglish ? 'Hinglish' : 'English',
    geoCities,
    geoLine: `📍 ${geoCities.join(' • ')} | Follow ${handle}`,
    themes: ['Dark Fire', 'Gold Minimal', 'Neon Purple'],
    pinWindowMinutes,
    carouselFormula: [
      '1. Hook (Pattern Interrupt)',
      '2. Harsh Truth',
      '3. Value List',
      '4. Power Quote',
      '5. Deep Dive',
      '6. 3 Core Pillars',
      '7. Wake-Up Call',
      '8. Hindi Wisdom',
      '9. Reality Check',
      `10. CTA (${handle})`,
    ],
    memoryCount: active.length,
    customMemories: active.filter((m) => m.source === 'user').map((m) => `${m.title}: ${m.content}`),
  };
}
