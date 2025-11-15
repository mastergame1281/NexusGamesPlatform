export interface ContentItem {
  id: string;
  title: string;
  slug: string;
  type: 'blog' | 'news' | 'terms' | 'privacy' | 'help' | 'page';
  status: 'draft' | 'published' | 'scheduled';
  author: string;
  content: string;
  excerpt?: string;
  featuredImage?: string;
  tags: string[];
  category?: string;
  publishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  views: number;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  itemCount: number;
}
