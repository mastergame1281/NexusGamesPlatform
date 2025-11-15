export interface PageComponent {
  id: string;
  type: 'hero' | 'features' | 'games' | 'promotions' | 'testimonials' | 'footer' | 'header' | 'cta';
  name: string;
  props: Record<string, any>;
  order: number;
}

export interface Page {
  id: string;
  name: string;
  slug: string;
  title: string;
  description: string;
  components: PageComponent[];
  published: boolean;
  lastModified: Date;
}

export interface ComponentTemplate {
  type: PageComponent['type'];
  name: string;
  description: string;
  icon: string;
  defaultProps: Record<string, any>;
}
