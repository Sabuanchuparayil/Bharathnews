'use client';

import React, { Suspense } from 'react';
import Home from '@/views/Home';
import Layout from './Layout';

function HomeFallback() {
  return (
    <Layout showChatbot={false}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="h-72 skeleton rounded-3xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-48 skeleton rounded-2xl" />
          ))}
        </div>
      </div>
    </Layout>
  );
}

export default function HomeClient({ initialFeed = null }) {
  return (
    <Suspense fallback={<HomeFallback />}>
      <Home initialFeed={initialFeed} />
    </Suspense>
  );
}
