# OmniPost — Phone-First 15-App AI Social Studio

Ek clean, ultra-fast, **Phone-Only** (2D High-Contrast) aur **100% Private On-Phone** cross-posting + AI content studio jo **Termux (phone par locally)** bina kisi `node_modules` dependency ke chalta hai — aapka code aur data hamesha aapke personal phone par rehta hai, aur bina Chrome Desktop Mode ke perfectly fit hota hai.

---

## Key Features

1. **Pure Phone-First UI (`Home` tab):**
   - Zero 3D heavy animations, zero desktop sidebar — seedha portrait mobile screen ke liye tuned (`max-width: 680px` + bottom navigation bar), jo Chrome Desktop Mode mein bhi cleanly centered rehta hai.
   - 4 High-Contrast Themes: **Midnight**, **Clean Light**, **Dark Fire**, aur **Gold Minimal**.
2. **15 High-Engagement Trending Handles (`Apps` tab):**
   - Instagram (`@the.black.tear.boy`), TikTok, YouTube, Threads, Facebook, X (Twitter), LinkedIn, Snapchat, Pinterest, Telegram, Reddit, Bluesky, Discord, Mastodon, aur WhatsApp.
   - Free Direct Auto-Post wizards for **9 apps** (Telegram Bot, Discord Webhook, Bluesky AT Protocol, Mastodon, Facebook, Instagram, YouTube, LinkedIn, X) + **1-Tap Phone Share** across all 15!
3. **Organized Separate Platform Fields (`Compose` tab):**
   - Har platform ke liye separate, neatly organized sections: **Account Handle**, **Title / Headline**, **Opening Hook / Cover Text**, **Caption**, **Extended Description**, **Hashtags (with optimal counter)**, **Pinned Comment (30-min pin timer)**, **GEO Tags**, **CTA**, **Alt Text**, **Link URL**, aur **Platform-Native Settings** + **All 15 Matrix View**.
   - Signature **10-Slide Carousel + 9:16 Thumbnail** preview & **IG (3 Captions + 4 Pins) / LinkedIn (2 Captions + 2 Pins)** with Copy buttons on every card.
4. **On-Phone Memory-Aware Voice AI (`OmniVoice AI` + `Memory` tab):**
   - 100% Local Offline Smart Voice Engine (Web Speech Mic + TTS + text prompt) jo aapki personal memories (`~/.antigem/memory` synced into SQLite `memories` table) ko samajhkar poore 15-platform kits generate aur actions execute karta hai.
   - Optional local Termux `Ollama / llama.cpp` ya private endpoint bridge bhi Settings mein available hai.

---

## Quick Start (Termux Local Server)

```bash
cd ~/projects/omnipost
./start-omnipost.sh start-open
```

Phone Chrome mein `http://localhost:7979` kholkar **Add to Home screen** karein.

Commands:
- `./start-omnipost.sh status` — Running status check karein
- `./start-omnipost.sh stop` — Server band karein
- `./start-omnipost.sh logs` — Logs dekhein
- `pnpm test` — Automated test suite run karein
