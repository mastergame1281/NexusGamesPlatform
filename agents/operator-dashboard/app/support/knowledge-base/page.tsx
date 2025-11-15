'use client';

import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useState } from 'react';
import { KnowledgeArticle } from '@/types/support';

const mockArticles: KnowledgeArticle[] = [
  {
    id: '1',
    title: 'How to Make a Deposit',
    slug: 'how-to-make-deposit',
    content: 'Step-by-step guide on making your first deposit...',
    category: 'Getting Started',
    tags: ['deposit', 'payment', 'beginner'],
    views: 1234,
    helpful: 98,
    notHelpful: 5,
    status: 'published',
    createdAt: new Date('2025-01-01'),
    updatedAt: new Date('2025-01-10'),
  },
  {
    id: '2',
    title: 'Verification Process Explained',
    slug: 'verification-process',
    content: 'Learn about our KYC verification requirements...',
    category: 'Account',
    tags: ['kyc', 'verification', 'security'],
    views: 2345,
    helpful: 187,
    notHelpful: 12,
    status: 'published',
    createdAt: new Date('2025-01-02'),
    updatedAt: new Date('2025-01-12'),
  },
  {
    id: '3',
    title: 'Understanding Bonus Terms',
    slug: 'bonus-terms',
    content: 'Complete guide to bonus wagering requirements...',
    category: 'Bonuses',
    tags: ['bonus', 'wagering', 'terms'],
    views: 3456,
    helpful: 234,
    notHelpful: 45,
    status: 'published',
    createdAt: new Date('2025-01-03'),
    updatedAt: new Date('2025-01-13'),
  },
  {
    id: '4',
    title: 'Withdrawal Processing Times',
    slug: 'withdrawal-times',
    content: 'How long does it take to process withdrawals...',
    category: 'Payments',
    tags: ['withdrawal', 'payment', 'processing'],
    views: 4567,
    helpful: 345,
    notHelpful: 23,
    status: 'published',
    createdAt: new Date('2025-01-04'),
    updatedAt: new Date('2025-01-14'),
  },
];

const categories = [
  { name: 'Getting Started', count: 12, icon: '🚀' },
  { name: 'Account', count: 18, icon: '👤' },
  { name: 'Payments', count: 15, icon: '💳' },
  { name: 'Bonuses', count: 22, icon: '🎁' },
  { name: 'Games', count: 28, icon: '🎮' },
  { name: 'Technical', count: 14, icon: '⚙️' },
];

export default function KnowledgeBasePage() {
  const [articles] = useState<KnowledgeArticle[]>(mockArticles);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<KnowledgeArticle | null>(null);

  const filteredArticles = articles.filter((article) => {
    const matchesSearch =
      article.title.toLowerCase().includes(search.toLowerCase()) ||
      article.tags.some((tag) => tag.toLowerCase().includes(search.toLowerCase()));
    const matchesCategory = !selectedCategory || article.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Knowledge Base</h1>
            <p className="text-muted-foreground">
              Self-service help articles and guides
            </p>
          </div>
          <button className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90">
            + New Article
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <StatCard title="Total Articles" value="109" />
          <StatCard title="Total Views" value="24.5K" />
          <StatCard title="Avg Helpfulness" value="92%" />
          <StatCard title="Categories" value="6" />
        </div>

        {/* Search */}
        <div className="bg-card border border-border rounded-lg p-6">
          <input
            type="search"
            placeholder="Search knowledge base..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full px-4 py-3 bg-background border border-border rounded-lg text-lg"
          />
        </div>

        {selectedArticle ? (
          /* Article View */
          <div className="bg-card border border-border rounded-lg overflow-hidden">
            <div className="p-6 border-b border-border">
              <button
                onClick={() => setSelectedArticle(null)}
                className="text-primary hover:underline mb-4"
              >
                ← Back to articles
              </button>
              <h1 className="text-3xl font-bold mb-2">{selectedArticle.title}</h1>
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <span>{selectedArticle.category}</span>
                <span>•</span>
                <span>{selectedArticle.views.toLocaleString()} views</span>
                <span>•</span>
                <span>Updated {selectedArticle.updatedAt.toLocaleDateString()}</span>
              </div>
              <div className="flex gap-1 mt-3">
                {selectedArticle.tags.map((tag) => (
                  <span key={tag} className="px-2 py-1 bg-muted rounded text-xs">
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="p-6 prose prose-slate dark:prose-invert max-w-none">
              <p>{selectedArticle.content}</p>
              <p className="mt-4">
                Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor
                incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis
                nostrud exercitation ullamco laboris.
              </p>
              <h2>Step 1: Getting Started</h2>
              <p>
                Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu
                fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident.
              </p>
              <h2>Step 2: Complete the Process</h2>
              <p>
                Sunt in culpa qui officia deserunt mollit anim id est laborum. Lorem ipsum dolor
                sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt.
              </p>
            </div>

            <div className="p-6 border-t border-border bg-muted/30">
              <h3 className="font-semibold mb-4">Was this article helpful?</h3>
              <div className="flex gap-3">
                <button className="px-6 py-2 bg-success text-white rounded-lg hover:opacity-90 flex items-center gap-2">
                  👍 Yes ({selectedArticle.helpful})
                </button>
                <button className="px-6 py-2 bg-error text-white rounded-lg hover:opacity-90 flex items-center gap-2">
                  👎 No ({selectedArticle.notHelpful})
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Categories & Articles Grid */
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Categories Sidebar */}
            <div className="space-y-2">
              <button
                onClick={() => setSelectedCategory(null)}
                className={`w-full text-left p-4 rounded-lg transition-colors ${
                  !selectedCategory
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-card border border-border hover:border-primary'
                }`}
              >
                <div className="font-semibold">All Articles</div>
                <div className="text-sm opacity-80">{articles.length} articles</div>
              </button>
              {categories.map((category) => (
                <button
                  key={category.name}
                  onClick={() => setSelectedCategory(category.name)}
                  className={`w-full text-left p-4 rounded-lg transition-colors ${
                    selectedCategory === category.name
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-card border border-border hover:border-primary'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold mb-1">
                    <span className="text-xl">{category.icon}</span>
                    {category.name}
                  </div>
                  <div className="text-sm opacity-80">{category.count} articles</div>
                </button>
              ))}
            </div>

            {/* Articles List */}
            <div className="lg:col-span-3">
              <div className="mb-4 text-sm text-muted-foreground">
                {filteredArticles.length} articles
                {selectedCategory && ` in ${selectedCategory}`}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredArticles.map((article) => (
                  <button
                    key={article.id}
                    onClick={() => setSelectedArticle(article)}
                    className="bg-card border border-border rounded-lg p-6 hover:border-primary transition-colors text-left"
                  >
                    <h3 className="font-semibold mb-2">{article.title}</h3>
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                      {article.content}
                    </p>
                    <div className="flex justify-between items-center text-xs text-muted-foreground">
                      <span>{article.category}</span>
                      <div className="flex items-center gap-3">
                        <span>{article.views.toLocaleString()} views</span>
                        <span className="text-success">
                          {Math.round((article.helpful / (article.helpful + article.notHelpful)) * 100)}% helpful
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {filteredArticles.length === 0 && (
                <div className="text-center py-12 text-muted-foreground">
                  <p className="text-lg mb-2">No articles found</p>
                  <p className="text-sm">Try adjusting your search or filters</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Popular Articles */}
        {!selectedArticle && (
          <div className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4">Most Viewed Articles</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {articles
                .sort((a, b) => b.views - a.views)
                .slice(0, 3)
                .map((article, index) => (
                  <button
                    key={article.id}
                    onClick={() => setSelectedArticle(article)}
                    className="p-4 bg-muted rounded-lg hover:bg-accent transition-colors text-left"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 bg-primary text-primary-foreground rounded-full flex items-center justify-center font-bold flex-shrink-0">
                        {index + 1}
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold mb-1">{article.title}</h3>
                        <p className="text-xs text-muted-foreground">
                          {article.views.toLocaleString()} views
                        </p>
                      </div>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>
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
