import { z } from 'zod';
import { isHttpUrl } from '@/lib/profile-fields';

export const KIDS_AGE_BANDS = [
  { id: 'under-6', label: 'Under 6' },
  { id: '6-8', label: '6–8' },
  { id: '9-12', label: '9–12' },
  { id: '13-17', label: '13–17' },
];

export const KIDS_WORK_TYPES = [
  { id: 'art', label: 'Art', description: 'Drawing, painting, digital art' },
  { id: 'craft', label: 'Craft', description: 'Handmade models, collage, DIY' },
  { id: 'poem', label: 'Poem', description: 'Short poetry in English or Malayalam' },
  { id: 'story', label: 'Story', description: 'Short fiction or personal essay' },
  { id: 'recitation', label: 'Recitation', description: 'Video of poem or speech' },
  { id: 'project', label: 'Project', description: 'Science fair, school project, invention' },
];

const ageBandIds = KIDS_AGE_BANDS.map(b => b.id);
const workTypeIds = KIDS_WORK_TYPES.map(t => t.id);

const phonePattern = /(\+?\d[\d\s-]{7,}\d)/;
const emailPattern = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;

function stripUnsafePublicText(value, maxLen) {
  const text = String(value || '').trim().slice(0, maxLen);
  if (phonePattern.test(text)) return { error: 'Remove phone numbers from the public text.' };
  if (emailPattern.test(text)) return { error: 'Remove email addresses from the public text.' };
  return { value: text };
}

export const kidsSubmissionSchema = z.object({
  childFirstName: z.string().trim().min(1).max(32).regex(/^[A-Za-z\u0D00-\u0D7F][A-Za-z\u0D00-\u0D7F\s.'-]{0,31}$/, 'Use first name only.'),
  ageBand: z.enum(ageBandIds),
  workType: z.enum(workTypeIds),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().default(''),
  body: z.string().trim().max(8000).optional().default(''),
  imageUrl: z.string().trim().optional().default(''),
  videoUrl: z.string().trim().optional().default(''),
  language: z.enum(['en', 'ml']),
  parentConsent: z.literal(true, { errorMap: () => ({ message: 'Parent or guardian consent is required.' }) }),
});

export function validateKidsSubmission(input) {
  const parsed = kidsSubmissionSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.errors[0];
    return { error: first?.message || 'Invalid submission.' };
  }
  const data = parsed.data;

  const titleCheck = stripUnsafePublicText(data.title, 120);
  if (titleCheck.error) return titleCheck;
  const descCheck = stripUnsafePublicText(data.description || '', 500);
  if (descCheck.error) return descCheck;
  const bodyCheck = stripUnsafePublicText(data.body || '', 8000);
  if (bodyCheck.error) return bodyCheck;
  const nameCheck = stripUnsafePublicText(data.childFirstName, 32);
  if (nameCheck.error) return nameCheck;

  const imageUrl = data.imageUrl?.trim() || '';
  const videoUrl = data.videoUrl?.trim() || '';
  if (imageUrl && !isHttpUrl(imageUrl)) return { error: 'Image must be a valid https URL.' };
  if (videoUrl && !isHttpUrl(videoUrl)) return { error: 'Video link must start with http:// or https://.' };

  if (data.workType === 'recitation' && !videoUrl) {
    return { error: 'Add a video link for recitation submissions.' };
  }
  if (!imageUrl && !videoUrl && !(bodyCheck.value || '').trim()) {
    return { error: 'Add an image, video link, or written content.' };
  }

  return {
    value: {
      childFirstName: nameCheck.value,
      ageBand: data.ageBand,
      workType: data.workType,
      title: titleCheck.value,
      description: descCheck.value,
      body: bodyCheck.value,
      imageUrl,
      videoUrl,
      language: data.language,
    },
  };
}

export function kidsPublicPath(slug) {
  if (!slug) return '/kids';
  return `/kids/${encodeURIComponent(slug)}`;
}

export function kidsAgeBandLabel(id) {
  return KIDS_AGE_BANDS.find(b => b.id === id)?.label || id;
}

export function kidsWorkTypeLabel(id) {
  return KIDS_WORK_TYPES.find(t => t.id === id)?.label || id;
}