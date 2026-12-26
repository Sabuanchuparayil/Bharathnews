'use client';

import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Check, X, Users, FileText, Sparkles } from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import DeskLayout from '../components/DeskLayout';
import { useAuth } from '../context/AuthContext';
import {
  getPendingApplications, reviewRoleApplication,
  getPendingCreatorPosts, moderateCreatorPost,
} from '../services/creator';
import { adminFetch, getModerationQueue, moderateKidsSubmission, unpublishCreatorPost } from '../services/admin';
import { getCategoryLabel } from '../utils/categoryColors';
import { kidsAgeBandLabel, kidsWorkTypeLabel } from '@/lib/kids-fields';

const AdminModeration = ({ workspace = 'admin' }) => {
  const { isAdmin, canModerate } = useAuth();
  const allowed = Boolean(isAdmin || canModerate);
  const Shell = workspace === 'desk' || !isAdmin ? DeskLayout : AdminLayout;
  const [tab, setTab] = useState('posts');
  const [applications, setApplications] = useState([]);
  const [posts, setPosts] = useState([]);
  const [publishedPosts, setPublishedPosts] = useState([]);
  const [kidsSubmissions, setKidsSubmissions] = useState([]);
  const [kidsTakedowns, setKidsTakedowns] = useState([]);
  const [messages, setMessages] = useState([]);
  const [feedback, setFeedback] = useState({});

  const load = async () => {
    const [apps, pendingPosts, queue, inbox] = await Promise.all([
      getPendingApplications(),
      getPendingCreatorPosts(),
      getModerationQueue(),
      isAdmin ? adminFetch('/api/admin/messages').catch(() => ({ messages: [] })) : Promise.resolve({ messages: [] }),
    ]);
    setApplications(apps);
    setPosts(pendingPosts);
    setPublishedPosts(queue.publishedPosts || []);
    setKidsSubmissions(queue.kidsSubmissions || []);
    setKidsTakedowns(queue.kidsTakedowns || []);
    setMessages(inbox.messages || []);
  };

  useEffect(() => {
    if (allowed) load().catch(err => toast.error(err.message || 'Could not load the queue'));
  }, [allowed, isAdmin]);

  const handleAppReview = async (app, approved) => {
    try {
      await reviewRoleApplication(app.id, {
        approved,
        feedback: feedback[`app-${app.id}`] || '',
      });
      toast.success(approved ? 'Application approved' : 'Application rejected');
      load();
    } catch {
      toast.error('Failed to review application');
    }
  };

  const handlePostReview = async (post, approved) => {
    try {
      await moderateCreatorPost(post.id, {
        approved,
        feedback: feedback[`post-${post.id}`] || '',
      });
      toast.success(approved ? 'Post published immediately' : 'Post rejected');
      load();
    } catch {
      toast.error('Failed to moderate post');
    }
  };

  const handlePostUnpublish = async (post) => {
    try {
      await unpublishCreatorPost(post.id, {
        feedback: feedback[`published-${post.id}`] || '',
      });
      toast.success('Post unpublished');
      load();
    } catch {
      toast.error('Failed to unpublish post');
    }
  };

  const handleKidsReview = async (item, approved) => {
    try {
      await moderateKidsSubmission(item.id, {
        approved,
        feedback: feedback[`kids-${item.id}`] || '',
      });
      toast.success(approved ? 'Kids piece published' : 'Kids piece rejected');
      load();
    } catch {
      toast.error('Failed to moderate Kids Corner submission');
    }
  };

  const handleKidsUnpublish = async (item) => {
    try {
      await moderateKidsSubmission(item.id, {
        unpublish: true,
        feedback: feedback[`kids-td-${item.id}`] || 'Parent takedown request',
      });
      toast.success('Piece unpublished');
      load();
    } catch {
      toast.error('Failed to unpublish');
    }
  };

  if (!allowed) {
    return (
      <Shell title="Community moderation" description="Editors and the Editor-in-Chief review community submissions here.">
        <p className="text-sm text-gray-500">Community moderation is limited to editors, the Editor-in-Chief, and admins.</p>
      </Shell>
    );
  }

  return (
    <Shell title="Moderation Queue" description={`${posts.length} posts · ${publishedPosts.length} published · ${kidsSubmissions.length} kids · ${applications.length} applications${isAdmin ? ` · ${messages.length} messages` : ''}. Approving a post publishes it immediately.`}>
      <div className="flex flex-wrap gap-2 mb-6">
        <button
          onClick={() => setTab('posts')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${tab === 'posts' ? 'bg-brand-600 text-white' : 'bg-surface-2 dark:bg-dark-surface-2 hover:bg-surface-3'}`}
        >
          <FileText className="w-4 h-4" /> Posts ({posts.length})
        </button>
        <button
          onClick={() => setTab('published')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${tab === 'published' ? 'bg-brand-600 text-white' : 'bg-surface-2 dark:bg-dark-surface-2 hover:bg-surface-3'}`}
        >
          Published ({publishedPosts.length})
        </button>
        <button
          onClick={() => setTab('kids')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${tab === 'kids' ? 'bg-brand-600 text-white' : 'bg-surface-2 dark:bg-dark-surface-2 hover:bg-surface-3'}`}
        >
          <Sparkles className="w-4 h-4" /> Kids ({kidsSubmissions.length})
        </button>
        <button
          onClick={() => setTab('applications')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${tab === 'applications' ? 'bg-brand-600 text-white' : 'bg-surface-2 dark:bg-dark-surface-2 hover:bg-surface-3'}`}
        >
          <Users className="w-4 h-4" /> Applications ({applications.length})
        </button>
        {isAdmin && (
          <button
            onClick={() => setTab('messages')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${tab === 'messages' ? 'bg-brand-600 text-white' : 'bg-surface-2 dark:bg-dark-surface-2 hover:bg-surface-3'}`}
          >
            Messages ({messages.filter(item => item.status !== 'closed').length})
          </button>
        )}
      </div>

      {tab === 'posts' && (
        <div className="space-y-4">
          {posts.length === 0 && <p className="text-gray-500 py-8 text-center">No pending posts.</p>}
          {posts.map(post => (
            <div key={post.id} className="glass-card-solid rounded-2xl p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-xs font-semibold uppercase text-brand-600">{post.type}</span>
                  <h3 className="font-display font-bold text-lg mt-1">{post.title}</h3>
                  <p className="text-sm text-gray-500 mt-1">by {'@' + post.authorSlug} · {getCategoryLabel(post.category)}</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-3 line-clamp-3">{post.body}</p>
                </div>
              </div>
              <textarea
                value={feedback[`post-${post.id}`] || ''}
                onChange={e => setFeedback(prev => ({ ...prev, [`post-${post.id}`]: e.target.value }))}
                placeholder="Optional feedback..."
                rows={2}
                className="w-full mt-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-dark-surface-1 px-3 py-2 text-sm"
              />
              <div className="flex gap-2 mt-3">
                <button onClick={() => handlePostReview(post, true)} className="flex items-center gap-1 px-4 py-2 bg-green-600 text-white rounded-xl text-sm hover:bg-green-700 transition-colors">
                  <Check className="w-4 h-4" /> Approve
                </button>
                <button onClick={() => handlePostReview(post, false)} className="flex items-center gap-1 px-4 py-2 bg-red-600 text-white rounded-xl text-sm hover:bg-red-700 transition-colors">
                  <X className="w-4 h-4" /> Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'published' && (
        <div className="space-y-4">
          {publishedPosts.length === 0 && <p className="text-gray-500 py-8 text-center">No published community pieces.</p>}
          {publishedPosts.map(post => (
            <div key={post.id} className="glass-card-solid rounded-2xl p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-xs font-semibold uppercase text-brand-600">{post.type}</span>
                  <h3 className="font-display font-bold text-lg mt-1">{post.title}</h3>
                  <p className="text-sm text-gray-500 mt-1">by {'@' + post.authorSlug} · {getCategoryLabel(post.category)}</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-3 line-clamp-3">{post.body}</p>
                </div>
              </div>
              <textarea
                value={feedback[`published-${post.id}`] || ''}
                onChange={e => setFeedback(prev => ({ ...prev, [`published-${post.id}`]: e.target.value }))}
                placeholder="Optional note for the author..."
                rows={2}
                className="w-full mt-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-dark-surface-1 px-3 py-2 text-sm"
              />
              <div className="flex gap-2 mt-3">
                <button type="button" onClick={() => handlePostUnpublish(post)} className="flex items-center gap-1 px-4 py-2 bg-amber-600 text-white rounded-xl text-sm hover:bg-amber-700 transition-colors">
                  Unpublish
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'kids' && (
        <div className="space-y-8">
          <div>
            <h2 className="font-display font-bold text-lg mb-3">Pending Kids Corner submissions</h2>
            {kidsSubmissions.length === 0 && <p className="text-gray-500 py-4 text-center">No pending kids submissions.</p>}
            <div className="space-y-4">
              {kidsSubmissions.map(item => (
                <div key={item.id} className="glass-card-solid rounded-2xl p-6">
                  <span className="text-xs font-semibold uppercase text-brand-600">
                    {kidsWorkTypeLabel(item.workType)} · {kidsAgeBandLabel(item.ageBand)}
                  </span>
                  <h3 className="font-display font-bold text-lg mt-1">{item.title}</h3>
                  <p className="text-sm text-gray-500 mt-1">Child: {item.childFirstName}</p>
                  {item.imageUrl && <img src={item.imageUrl} alt="" className="mt-3 max-h-48 rounded-xl object-cover" />}
                  {item.description && <p className="text-sm text-gray-600 dark:text-gray-400 mt-3">{item.description}</p>}
                  {item.body && <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 line-clamp-4 whitespace-pre-wrap">{item.body}</p>}
                  {item.videoUrl && <p className="text-sm text-brand-600 mt-2 break-all">{item.videoUrl}</p>}
                  <textarea
                    value={feedback[`kids-${item.id}`] || ''}
                    onChange={e => setFeedback(prev => ({ ...prev, [`kids-${item.id}`]: e.target.value }))}
                    placeholder="Optional feedback for parent..."
                    rows={2}
                    className="w-full mt-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-dark-surface-1 px-3 py-2 text-sm"
                  />
                  <div className="flex gap-2 mt-3">
                    <button type="button" onClick={() => handleKidsReview(item, true)} className="flex items-center gap-1 px-4 py-2 bg-green-600 text-white rounded-xl text-sm">
                      <Check className="w-4 h-4" /> Publish
                    </button>
                    <button type="button" onClick={() => handleKidsReview(item, false)} className="flex items-center gap-1 px-4 py-2 bg-red-600 text-white rounded-xl text-sm">
                      <X className="w-4 h-4" /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
          {kidsTakedowns.length > 0 && (
            <div>
              <h2 className="font-display font-bold text-lg mb-3">Takedown requests</h2>
              <div className="space-y-4">
                {kidsTakedowns.map(item => (
                  <div key={item.id} className="glass-card-solid rounded-2xl p-6 border border-amber-200 dark:border-amber-900">
                    <h3 className="font-display font-bold text-lg">{item.title}</h3>
                    <p className="text-sm text-gray-500 mt-1">{item.childFirstName} · requested {item.takedownRequestedAt}</p>
                    <button type="button" onClick={() => handleKidsUnpublish(item)} className="mt-3 px-4 py-2 bg-amber-600 text-white rounded-xl text-sm">
                      Unpublish
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'applications' && (
        <div className="space-y-4">
          {applications.length === 0 && <p className="text-gray-500 py-8 text-center">No pending applications.</p>}
          {applications.map(app => (
            <div key={app.id} className="glass-card-solid rounded-2xl p-6">
              <h3 className="font-display font-bold text-lg">Role: {app.requestedRole}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">{app.bio}</p>
              {app.portfolioUrl && <p className="text-sm text-brand-600 mt-1">{app.portfolioUrl}</p>}
              {app.sampleWork && <p className="text-sm text-gray-500 mt-2 line-clamp-2">{app.sampleWork}</p>}
              <textarea
                value={feedback[`app-${app.id}`] || ''}
                onChange={e => setFeedback(prev => ({ ...prev, [`app-${app.id}`]: e.target.value }))}
                placeholder="Optional feedback..."
                rows={2}
                className="w-full mt-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-dark-surface-1 px-3 py-2 text-sm"
              />
              <div className="flex gap-2 mt-3">
                <button onClick={() => handleAppReview(app, true)} className="flex items-center gap-1 px-4 py-2 bg-green-600 text-white rounded-xl text-sm hover:bg-green-700 transition-colors">
                  <Check className="w-4 h-4" /> Approve
                </button>
                <button onClick={() => handleAppReview(app, false)} className="flex items-center gap-1 px-4 py-2 bg-red-600 text-white rounded-xl text-sm hover:bg-red-700 transition-colors">
                  <X className="w-4 h-4" /> Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'messages' && (
        <div className="space-y-4">
          {messages.length === 0 && <p className="text-gray-500 py-8 text-center">No messages yet.</p>}
          {messages.map(item => (
            <div key={item.id} className="glass-card-solid rounded-2xl p-6">
              <p className="text-xs font-semibold uppercase text-brand-600">{item.topic} · {item.status}</p>
              <h3 className="font-display font-bold text-lg mt-1">{item.subject || 'No subject'}</h3>
              <p className="text-sm text-gray-500 mt-1">{item.name} · {item.email}</p>
              <p className="text-sm text-gray-700 dark:text-gray-300 mt-3 whitespace-pre-wrap">{item.message}</p>
              {item.status !== 'closed' && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await adminFetch('/api/admin/messages', { method: 'PATCH', body: { id: item.id, status: 'closed' } });
                      toast.success('Message closed');
                      load();
                    } catch (err) {
                      toast.error(err.message || 'Could not close the message');
                    }
                  }}
                  className="mt-3 px-4 py-2 rounded-xl text-sm border border-gray-200 dark:border-gray-700"
                >
                  Mark closed
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </Shell>
  );
};

export default AdminModeration;
