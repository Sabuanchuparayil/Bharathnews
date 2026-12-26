/** Map kids_submissions rows to app shape. */

import { publicCoverPath } from '@/lib/public-cover';

const FIELD_MAP = {
  parent_user_id: 'parentUserId',
  child_first_name: 'childFirstName',
  age_band: 'ageBand',
  work_type: 'workType',
  image_url: 'imageUrl',
  video_url: 'videoUrl',
  moderation_feedback: 'moderationFeedback',
  parent_consent_at: 'parentConsentAt',
  takedown_requested_at: 'takedownRequestedAt',
  published_at: 'publishedAt',
  created_at: 'createdAt',
  updated_at: 'updatedAt',
};

export function rowToKidsSubmission(row) {
  if (!row || typeof row !== 'object') return null;
  const out = { ...row };
  for (const [snake, camel] of Object.entries(FIELD_MAP)) {
    if (snake in row) {
      out[camel] = row[snake];
      delete out[snake];
    }
  }
  if (out.imageUrl) out.imageUrl = publicCoverPath(out.imageUrl);
  return out;
}

export function rowsToKidsSubmissions(rows) {
  return (rows || []).map(rowToKidsSubmission).filter(Boolean);
}

export function kidsSubmissionToRow(data) {
  return {
    parent_user_id: data.parentUserId,
    child_first_name: data.childFirstName,
    age_band: data.ageBand,
    work_type: data.workType,
    title: data.title,
    description: data.description || '',
    body: data.body || '',
    image_url: data.imageUrl || '',
    video_url: data.videoUrl || '',
    language: data.language || 'en',
    status: data.status || 'pending',
    slug: data.slug || null,
    moderation_feedback: data.moderationFeedback || '',
    parent_consent_at: data.parentConsentAt,
    takedown_requested_at: data.takedownRequestedAt || null,
    published_at: data.publishedAt || null,
    updated_at: data.updatedAt || new Date().toISOString(),
  };
}