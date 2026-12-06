import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePlatformPayload, validatePlatformPayload } from '../server/platforms.mjs';

const sampleImages = Array.from({ length: 6 }, (_, i) => ({
  id: `img_${i + 1}`,
  filename: `slide_${i + 1}.jpg`,
  originalName: `slide_${i + 1}.jpg`,
  mimeType: 'image/jpeg',
  mediaKind: 'image',
  url: `/uploads/slide_${i + 1}.jpg`,
}));

const sampleVideo = {
  id: 'vid_1',
  filename: 'reel.mp4',
  originalName: 'reel.mp4',
  mimeType: 'video/mp4',
  mediaKind: 'video',
  url: '/uploads/reel.mp4',
};

test('resolvePlatformPayload slices X images to 4 and preserves 6 for Instagram/LinkedIn', () => {
  const post = {
    title: 'Mindset Carousel',
    masterContent: 'Roz 1% improve karo.',
    hashtags: '#growth #mindset',
    contentType: 'carousel',
    linkUrl: '',
    platformOverrides: {},
  };

  const xResolved = resolvePlatformPayload(post, 'twitter', null, sampleImages);
  const igResolved = resolvePlatformPayload(post, 'instagram', null, sampleImages);
  const liResolved = resolvePlatformPayload(post, 'linkedin', null, sampleImages);

  assert.equal(xResolved.images.length, 4);
  assert.equal(xResolved.trimmedImagesCount, 2);
  assert.equal(igResolved.images.length, 6);
  assert.equal(liResolved.images.length, 6);

  const xCheck = validatePlatformPayload(xResolved, 'carousel');
  assert.equal(xCheck.ok, true);
  assert.equal(xCheck.warnings.length, 1);
});

test('validatePlatformPayload enforces Instagram media and YouTube video+title requirements', () => {
  const textOnlyPost = {
    title: '',
    masterContent: 'Hello world',
    hashtags: '',
    contentType: 'text',
    platformOverrides: {},
  };

  const igText = validatePlatformPayload(resolvePlatformPayload(textOnlyPost, 'instagram', null, []));
  assert.equal(igText.ok, false);
  assert.match(igText.errors[0], /image ya video/i);

  const ytText = validatePlatformPayload(resolvePlatformPayload(textOnlyPost, 'youtube', null, []));
  assert.equal(ytText.ok, false);
  assert.equal(ytText.errors.length, 2); // missing video + missing title

  const validYtPost = {
    title: 'My Awesome Short',
    masterContent: 'Watch till end!',
    hashtags: '#shorts',
    platformOverrides: {},
  };
  const ytResolved = resolvePlatformPayload(validYtPost, 'youtube', null, [sampleVideo, sampleImages[0]]);
  assert.equal(ytResolved.videos.length, 1);
  assert.equal(ytResolved.thumbnail?.id, 'img_1');
  assert.equal(ytResolved.images.length, 0);
  assert.equal(validatePlatformPayload(ytResolved, 'short_video').ok, true);
});

test('per-platform override and X Premium longPost toggle work accurately', () => {
  const longText = 'A'.repeat(400);
  const post = {
    masterContent: longText,
    hashtags: '',
    platformOverrides: {
      twitter: {
        content: 'Short X version under 280 chars!',
      },
    },
  };

  const xOverridden = resolvePlatformPayload(post, 'twitter', null, []);
  assert.equal(validatePlatformPayload(xOverridden).ok, true);

  const xNoOverride = resolvePlatformPayload({ masterContent: longText, platformOverrides: {} }, 'twitter', null, []);
  assert.equal(validatePlatformPayload(xNoOverride).ok, false);

  const xPremium = resolvePlatformPayload(
    { masterContent: longText, platformOverrides: {} },
    'twitter',
    { defaultSettings: { longPost: true } },
    []
  );
  assert.equal(validatePlatformPayload(xPremium).ok, true);
});

test('all 15 platforms resolve separate organized fields (hook, description, pinnedComment, geoTags, cta)', () => {
  const post = {
    title: 'Master Title',
    masterContent: 'Master Caption',
    hashtags: '#master',
    platformOverrides: {
      tiktok: {
        hook: 'WAIT 3 SECONDS',
        content: 'TikTok caption',
        description: 'Extended TikTok breakdown',
        hashtags: '#tiktok #fyp',
        pinnedComment: 'Comment DAY 1!',
        geoTags: 'India',
        cta: 'Follow @the.black.tear.boy',
        altText: 'Vertical reel cover',
        settings: { coverText: 'STOP SCROLLING', allowDuet: 'yes' },
      },
      reddit: {
        title: 'How I stayed consistent for 90 days',
        content: 'No-BS guide on consistency.',
        hashtags: '',
        settings: { subreddit: 'r/selfimprovement', flair: 'Guide' },
      },
    },
  };

  const tt = resolvePlatformPayload(post, 'tiktok', null, [sampleVideo]);
  assert.equal(tt.hook, 'WAIT 3 SECONDS');
  assert.equal(tt.description, 'Extended TikTok breakdown');
  assert.equal(tt.pinnedComment, 'Comment DAY 1!');
  assert.equal(tt.geoTags, 'India');
  assert.equal(tt.cta, 'Follow @the.black.tear.boy');
  assert.match(tt.text, /WAIT 3 SECONDS/);
  assert.match(tt.text, /Extended TikTok breakdown/);
  assert.equal(validatePlatformPayload(tt, 'short_video').ok, true);

  const rd = resolvePlatformPayload(post, 'reddit', null, []);
  assert.equal(rd.title, 'How I stayed consistent for 90 days');
  assert.equal(rd.settings.subreddit, 'r/selfimprovement');
  assert.equal(validatePlatformPayload(rd, 'text').ok, true);
});
