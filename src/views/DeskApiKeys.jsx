'use client';

import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import DeskLayout from '../components/DeskLayout';
import { useAuth } from '../context/AuthContext';
import { deskFetch } from '@/lib/desk-client';

const DeskApiKeys = () => {
  const { canManageDeskKeys } = useAuth();
  const [keys, setKeys] = useState([]);
  const [name, setName] = useState('');
  const [createdSecret, setCreatedSecret] = useState('');
  const [envKeyConfigured, setEnvKeyConfigured] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    const data = await deskFetch('/api/desk/keys');
    setKeys(data.keys || []);
    setEnvKeyConfigured(Boolean(data.envKeyConfigured));
  };

  useEffect(() => {
    if (!canManageDeskKeys) return undefined;
    load().catch(err => setError(err.message || 'Could not load keys.'));
    return undefined;
  }, [canManageDeskKeys]);

  const createKey = async (event) => {
    event.preventDefault();
    try {
      const data = await deskFetch('/api/desk/keys', {
        method: 'POST',
        body: JSON.stringify({ name }),
      });
      setCreatedSecret(data.key?.secret || '');
      setName('');
      await load();
    } catch (err) {
      toast.error(err.message || 'Could not create the key.');
    }
  };

  const revoke = async (id) => {
    try {
      await deskFetch(`/api/desk/keys?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      toast.success('Key revoked.');
      await load();
    } catch (err) {
      toast.error(err.message || 'Could not revoke the key.');
    }
  };

  return (
    <DeskLayout title="Desk API" description="Keys for draft ingest, scheduling, publishing, corrections, and unpublishing.">
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">
        Send the key as Authorization Bearer or X-API-Key. Create drafts with POST /api/desk/ingest.
        Schedule, publish, correct, or unpublish with POST /api/desk/ingest/story.
        {envKeyConfigured ? ' The environment ingest key is also accepted.' : ''}
      </p>
      {!canManageDeskKeys && (
        <p className="mb-4 text-sm text-gray-600 dark:text-gray-300">
          An editor can create a revocable key for this desk. Ask the Editor-in-Chief or an admin if you need one.
        </p>
      )}
      {canManageDeskKeys && (
        <form onSubmit={createKey} className="mb-6 flex flex-wrap gap-2">
          <input
            value={name}
            onChange={event => setName(event.target.value)}
            placeholder="Key name"
            className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-dark-surface-1 px-3 py-2 text-sm"
          />
          <button type="submit" className="px-4 py-2 rounded-xl bg-brand-600 text-white text-sm">Create key</button>
        </form>
      )}
      {createdSecret && (
        <p className="mb-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-sm break-all">
          Copy this key now. It will not be shown again: {createdSecret}
        </p>
      )}
      {canManageDeskKeys && (
        <ul className="space-y-3">
          {keys.map(key => (
            <li key={key.id} className="rounded-2xl border border-stone-200 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium">{key.name}</p>
                <p className="text-xs text-gray-500">{key.key_prefix}… {key.revoked_at ? 'Revoked' : 'Active'}</p>
              </div>
              {!key.revoked_at && (
                <button type="button" onClick={() => revoke(key.id)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-white/10 text-sm">
                  Revoke
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </DeskLayout>
  );
};

export default DeskApiKeys;
