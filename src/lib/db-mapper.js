/** Map DB snake_case rows to app camelCase (Firestore-compatible shape). */

import { resolveArticleImage } from '../utils/articleImages';
import { publicCoverPath } from './public-cover';

const FIELD_MAP = {
  full_content: 'fullContent',
  image_url: 'imageUrl',
  source_url: 'sourceUrl',
  author_slug: 'authorSlug',
  author_photo_url: 'authorPhotoUrl',
  author_title: 'authorTitle',
  editorial_status: 'editorialStatus',
  is_active: 'isActive',
  sort_order: 'sortOrder',
  quality_score: 'qualityScore',
  published_at: 'publishedAt',
  created_at: 'createdAt',
  updated_at: 'updatedAt',
  fetched_at: 'fetchedAt',
  subscribed_at: 'subscribedAt',
  display_name: 'displayName',
  photo_url: 'photoURL',
  onboarding_complete: 'onboardingComplete',
  source_id: 'sourceId',
  video_id: 'videoId',
  channel_id: 'channelId',
  trust_weight: 'trustWeight',
  last_fetched_at: 'lastFetchedAt',
  last_error: 'lastError',
  item_count: 'itemCount',
  user_id: 'userId',
  requested_role: 'requestedRole',
  portfolio_url: 'portfolioUrl',
  sample_work: 'sampleWork',
  reviewed_at: 'reviewedAt',
  cover_image: 'coverImage',
  social_links: 'socialLinks',
  follower_count: 'followerCount',
  post_count: 'postCount',
  earnings_balance: 'earningsBalance',
  revenue_share_eligible: 'revenueShareEligible',
  source_type: 'sourceType',
  licence_reference: 'licenceReference',
  image_alt: 'imageAlt',
  image_caption: 'imageCaption',
  image_source_url: 'imageSourceUrl',
  image_licence: 'imageLicence',
  image_kind: 'imageKind',
  corrected_at: 'correctedAt',
  author_id: 'authorId',
  author_name: 'authorName',
  author_slug: 'authorSlug',
  video_url: 'videoUrl',
  moderation_feedback: 'moderationFeedback',
  follower_id: 'followerId',
  creator_slug: 'creatorSlug',
  creator_post_id: 'creatorPostId',
  is_citizen_content: 'isCitizenContent',
  is_ai_assisted: 'isAiAssisted',
  editor_notes: 'editorNotes',
  revision_count: 'revisionCount',
  scheduled_at: 'scheduledAt',
  submitted_by: 'submittedBy',
  image_credit: 'imageCredit',
  assigned_topics: 'assignedTopics',
  assigned_to: 'assignedTo',
  assigned_at: 'assignedAt',
  correction_note: 'correctionNote',
  unpublished_at: 'unpublishedAt',
  skip_english: 'skipEnglish',
  skip_malayalam: 'skipMalayalam',
  received_at: 'receivedAt',
  email_verified: 'emailVerified',
  profile_complete: 'profileComplete',
  date_of_birth: 'dateOfBirth',
  telegram_posted_at: 'telegramPostedAt',
  facebook_posted_at: 'facebookPostedAt',
  cluster_id: 'clusterId',
  reject_reason: 'rejectReason',
  detected_language: 'detectedLanguage',
};

const REVERSE_MAP = Object.fromEntries(
  Object.entries(FIELD_MAP).map(([k, v]) => [v, k])
);

function toTimestampField(iso) {
  if (!iso) return null;
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return null;
  return { seconds: Math.floor(ms / 1000) };
}

export function rowToApp(row) {
  if (!row) return row;
  const out = { id: row.id };
  for (const [key, val] of Object.entries(row)) {
    if (key === 'id') continue;
    const appKey = FIELD_MAP[key] || key;
    if (key.endsWith('_at') && typeof val === 'string') {
      out[appKey] = toTimestampField(val);
      out[`_${appKey}Iso`] = val;
    } else if (key === 'channel' && val) {
      out.channel = val;
      if (!out.channelName) out.channelName = val;
    } else {
      out[appKey] = val;
    }
  }
  out.imageUrl = resolveArticleImage(out);
  if (out.coverImage) out.coverImage = publicCoverPath(out.coverImage);
  if (out.photoURL) out.photoURL = publicCoverPath(out.photoURL);
  return out;
}

export function rowsToApp(rows) {
  return (rows || []).map(rowToApp);
}

export function appToRow(data, extraReverse = {}) {
  if (!data) return data;
  const out = {};
  const reverse = { ...REVERSE_MAP, ...extraReverse };
  for (const [key, val] of Object.entries(data)) {
    if (key === 'id' || key.startsWith('_')) continue;
    const dbKey = reverse[key] || key.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
    if (val && typeof val === 'object' && 'seconds' in val) {
      out[dbKey] = new Date(val.seconds * 1000).toISOString();
    } else {
      out[dbKey] = val;
    }
  }
  return out;
}

export function serializeDoc(data) {
  if (!data) return data;
  const out = { ...data };
  for (const field of ['publishedAt', 'createdAt', 'updatedAt', 'fetchedAt', 'subscribedAt', 'reviewedAt']) {
    if (typeof out[field] === 'string') {
      out[field] = toTimestampField(out[field]);
    }
  }
  return out;
}
