'use client';

import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useState } from 'react';
import { ContentItem } from '@/types/cms';

const mockContent: ContentItem[] = [
  {
    id: '1',
    title: 'Top 10 Slots to Play This Month',
    slug: 'top-10-slots-this-month',
    type: 'blog',
    status: 'published',
    author: 'Content Team',
    content: 'Lorem ipsum...',
    excerpt: 'Discover the most popular slot games this month',
    tags: ['slots', 'featured', 'guide'],
    category: 'Game Guides',
    publishedAt: new Date('2025-01-15'),
    createdAt: new Date('2025-01-14'),
    updatedAt: new Date('2025-01-15'),
    views: 1234,
  },
  {
    id: '2',
    title: 'New Year Promotion Extended',
    slug: 'new-year-promotion-extended',
    type: 'news',
    status: 'published',
    author: 'Marketing Team',
    content: 'Lorem ipsum...',
    excerpt: 'Get an extra week to claim your bonus',
    tags: ['promotions', 'news'],
    category: 'News',
    publishedAt: new Date('2025-01-10'),
    createdAt: new Date('2025-01-09'),
    updatedAt: new Date('2025-01-10'),
    views: 2345,
  },
  {
    id: '3',
    title: 'Terms and Conditions',
    slug: 'terms-and-conditions',
    type: 'terms',
    status: 'published',
    author: 'Legal Team',
    content: 'Terms...',
    tags: ['legal'],
    publishedAt: new Date('2025-01-01'),
    createdAt: new Date('2024-12-01'),
    updatedAt: new Date('2025-01-01'),
    views: 5678,
  },
];

export default function CMSPage() {
  const [content, setContent] = useState<ContentItem[]>(mockContent);
  const [filter, setFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [showEditor, setShowEditor] = useState(false);

  const filteredContent = content.filter((item) => {
    const matchesSearch =
      item.title.toLowerCase().includes(search.toLowerCase()) ||
      item.tags.some((tag) => tag.toLowerCase().includes(search.toLowerCase()));
    const matchesFilter = filter === 'all' || item.type === filter || item.status === filter;
    return matchesSearch && matchesFilter;
  });

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Content Management</h1>
            <p className="text-muted-foreground">
              Manage blog posts, news, and pages
            </p>
          </div>
          <button
            onClick={() => setShowEditor(true)}
            className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90"
          >
            + New Content
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <StatCard title="Total Posts" value="124" />
          <StatCard title="Published" value="98" />
          <StatCard title="Drafts" value="26" />
          <StatCard title="Total Views" value="45.2K" />
        </div>

        {/* Filters */}
        <div className="bg-card border border-border rounded-lg p-4">
          <div className="flex flex-col md:flex-row gap-4">
            <input
              type="search"
              placeholder="Search content..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1 px-4 py-2 bg-background border border-border rounded-lg"
            />
            <div className="flex gap-2 flex-wrap">
              <FilterButton active={filter === 'all'} onClick={() => setFilter('all')}>
                All
              </FilterButton>
              <FilterButton active={filter === 'blog'} onClick={() => setFilter('blog')}>
                Blog
              </FilterButton>
              <FilterButton active={filter === 'news'} onClick={() => setFilter('news')}>
                News
              </FilterButton>
              <FilterButton active={filter === 'page'} onClick={() => setFilter('page')}>
                Pages
              </FilterButton>
              <FilterButton
                active={filter === 'published'}
                onClick={() => setFilter('published')}
              >
                Published
              </FilterButton>
              <FilterButton active={filter === 'draft'} onClick={() => setFilter('draft')}>
                Drafts
              </FilterButton>
            </div>
          </div>
        </div>

        {/* Content List */}
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-6 py-3 text-left text-sm font-semibold">Title</th>
                <th className="px-6 py-3 text-left text-sm font-semibold">Type</th>
                <th className="px-6 py-3 text-left text-sm font-semibold">Status</th>
                <th className="px-6 py-3 text-left text-sm font-semibold">Author</th>
                <th className="px-6 py-3 text-left text-sm font-semibold">Published</th>
                <th className="px-6 py-3 text-left text-sm font-semibold">Views</th>
                <th className="px-6 py-3 text-left text-sm font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredContent.map((item) => (
                <tr key={item.id} className="hover:bg-accent">
                  <td className="px-6 py-4">
                    <div>
                      <div className="font-medium">{item.title}</div>
                      {item.excerpt && (
                        <div className="text-sm text-muted-foreground line-clamp-1">
                          {item.excerpt}
                        </div>
                      )}
                      <div className="flex gap-1 mt-1">
                        {item.tags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 bg-muted rounded text-xs"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <TypeBadge type={item.type} />
                  </td>
                  <td className="px-6 py-4">
                    <StatusBadge status={item.status} />
                  </td>
                  <td className="px-6 py-4 text-sm">{item.author}</td>
                  <td className="px-6 py-4 text-sm text-muted-foreground">
                    {item.publishedAt?.toLocaleDateString() || '-'}
                  </td>
                  <td className="px-6 py-4 font-medium">
                    {item.views.toLocaleString()}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex gap-2">
                      <button className="text-primary hover:underline text-sm">
                        Edit
                      </button>
                      <button className="text-muted-foreground hover:underline text-sm">
                        View
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Categories */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-card border border-border rounded-lg p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold">Categories</h2>
              <button className="text-sm text-primary hover:underline">
                + Add Category
              </button>
            </div>
            <div className="space-y-2">
              {[
                { name: 'Game Guides', count: 34 },
                { name: 'News', count: 28 },
                { name: 'Promotions', count: 45 },
                { name: 'Tips & Tricks', count: 17 },
              ].map((category) => (
                <div
                  key={category.name}
                  className="flex justify-between items-center p-3 bg-muted rounded-lg hover:bg-accent transition-colors cursor-pointer"
                >
                  <span className="font-medium">{category.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {category.count} posts
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4">Quick Actions</h2>
            <div className="space-y-3">
              <button className="w-full p-4 bg-muted rounded-lg hover:bg-accent transition-colors text-left">
                <div className="font-semibold mb-1">📝 Create Blog Post</div>
                <div className="text-sm text-muted-foreground">
                  Write a new article
                </div>
              </button>
              <button className="w-full p-4 bg-muted rounded-lg hover:bg-accent transition-colors text-left">
                <div className="font-semibold mb-1">📰 Publish News</div>
                <div className="text-sm text-muted-foreground">
                  Share latest updates
                </div>
              </button>
              <button className="w-full p-4 bg-muted rounded-lg hover:bg-accent transition-colors text-left">
                <div className="font-semibold mb-1">📄 Update Terms</div>
                <div className="text-sm text-muted-foreground">
                  Modify legal documents
                </div>
              </button>
              <button className="w-full p-4 bg-muted rounded-lg hover:bg-accent transition-colors text-left">
                <div className="font-semibold mb-1">❓ Add Help Article</div>
                <div className="text-sm text-muted-foreground">
                  Expand knowledge base
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Content Editor Modal */}
      {showEditor && <ContentEditor onClose={() => setShowEditor(false)} />}
    </DashboardLayout>
  );
}

function StatCard({ title, value }: { title: string; value: string }) {
  return (
    <div className="bg-card border border-border rounded-lg p-6">
      <p className="text-sm text-muted-foreground mb-1">{title}</p>
      <p className="text-3xl font-bold">{value}</p>
    </div>
  );
}

function FilterButton({
  children,
  active,
  onClick,
}: {
  children: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
        active ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-accent'
      }`}
    >
      {children}
    </button>
  );
}

function TypeBadge({ type }: { type: ContentItem['type'] }) {
  const colors = {
    blog: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
    news: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
    terms: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
    privacy: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
    help: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
    page: 'bg-slate-100 text-slate-700 dark:bg-slate-900/30 dark:text-slate-400',
  };

  return (
    <span
      className={`px-2 py-1 rounded text-sm capitalize ${colors[type]}`}
    >
      {type}
    </span>
  );
}

function StatusBadge({ status }: { status: ContentItem['status'] }) {
  const colors = {
    draft: 'bg-muted text-muted-foreground',
    published: 'bg-success/10 text-success',
    scheduled: 'bg-info/10 text-info',
  };

  return (
    <span className={`px-2 py-1 rounded text-sm capitalize ${colors[status]}`}>
      {status}
    </span>
  );
}

function ContentEditor({ onClose }: { onClose: () => void }) {
  const [contentType, setContentType] = useState<ContentItem['type']>('blog');

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-border sticky top-0 bg-card">
          <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold">Create Content</h2>
            <button
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-2">Content Type</label>
              <select
                value={contentType}
                onChange={(e) => setContentType(e.target.value as ContentItem['type'])}
                className="w-full px-4 py-2 bg-background border border-border rounded-lg"
              >
                <option value="blog">Blog Post</option>
                <option value="news">News</option>
                <option value="page">Page</option>
                <option value="help">Help Article</option>
                <option value="terms">Terms & Conditions</option>
                <option value="privacy">Privacy Policy</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Status</label>
              <select className="w-full px-4 py-2 bg-background border border-border rounded-lg">
                <option>Draft</option>
                <option>Published</option>
                <option>Scheduled</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Title</label>
            <input
              type="text"
              placeholder="Enter title..."
              className="w-full px-4 py-2 bg-background border border-border rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Slug</label>
            <input
              type="text"
              placeholder="url-friendly-slug"
              className="w-full px-4 py-2 bg-background border border-border rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Excerpt</label>
            <textarea
              rows={2}
              placeholder="Brief summary..."
              className="w-full px-4 py-2 bg-background border border-border rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Content</label>
            <textarea
              rows={12}
              placeholder="Write your content here..."
              className="w-full px-4 py-2 bg-background border border-border rounded-lg font-mono text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-2">Category</label>
              <select className="w-full px-4 py-2 bg-background border border-border rounded-lg">
                <option>Game Guides</option>
                <option>News</option>
                <option>Promotions</option>
                <option>Tips & Tricks</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Tags</label>
              <input
                type="text"
                placeholder="slots, featured, guide"
                className="w-full px-4 py-2 bg-background border border-border rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Featured Image</label>
            <div className="border-2 border-dashed border-border rounded-lg p-8 text-center hover:border-primary transition-colors cursor-pointer">
              <p className="text-muted-foreground">
                Click to upload or drag and drop
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                PNG, JPG or WebP (max. 5MB)
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 border-t border-border flex justify-between">
          <button className="px-6 py-2 border border-border rounded-lg hover:bg-accent">
            Save as Draft
          </button>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-6 py-2 border border-border rounded-lg"
            >
              Cancel
            </button>
            <button
              onClick={onClose}
              className="px-6 py-2 bg-primary text-primary-foreground rounded-lg"
            >
              Publish
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
