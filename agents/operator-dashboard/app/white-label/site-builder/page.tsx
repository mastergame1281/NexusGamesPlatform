'use client';

import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useState } from 'react';
import { Page, PageComponent, ComponentTemplate } from '@/types/site-builder';

const componentTemplates: ComponentTemplate[] = [
  {
    type: 'hero',
    name: 'Hero Section',
    description: 'Large header with CTA',
    icon: '🎯',
    defaultProps: { title: 'Welcome', subtitle: 'Get started today', ctaText: 'Sign Up' },
  },
  {
    type: 'features',
    name: 'Features Grid',
    description: '3-column feature showcase',
    icon: '⭐',
    defaultProps: { features: [] },
  },
  {
    type: 'games',
    name: 'Game Carousel',
    description: 'Scrollable game display',
    icon: '🎮',
    defaultProps: { gameCount: 10 },
  },
  {
    type: 'promotions',
    name: 'Promotions Banner',
    description: 'Featured promotions',
    icon: '🎁',
    defaultProps: { promotions: [] },
  },
  {
    type: 'testimonials',
    name: 'Testimonials',
    description: 'Customer reviews',
    icon: '💬',
    defaultProps: { testimonials: [] },
  },
  {
    type: 'cta',
    name: 'Call to Action',
    description: 'Conversion section',
    icon: '📢',
    defaultProps: { text: 'Join Now' },
  },
  {
    type: 'footer',
    name: 'Footer',
    description: 'Site footer with links',
    icon: '📄',
    defaultProps: { links: [] },
  },
];

const mockPages: Page[] = [
  {
    id: '1',
    name: 'Home Page',
    slug: '/',
    title: 'Welcome to Casino',
    description: 'Main landing page',
    components: [],
    published: true,
    lastModified: new Date('2025-01-15'),
  },
  {
    id: '2',
    name: 'Promotions',
    slug: '/promotions',
    title: 'Current Promotions',
    description: 'All active promotions',
    components: [],
    published: true,
    lastModified: new Date('2025-01-10'),
  },
];

export default function SiteBuilderPage() {
  const [pages, setPages] = useState<Page[]>(mockPages);
  const [selectedPage, setSelectedPage] = useState<Page | null>(pages[0]);
  const [components, setComponents] = useState<PageComponent[]>([
    {
      id: '1',
      type: 'hero',
      name: 'Hero Section',
      props: { title: 'Welcome to Our Casino', subtitle: 'Play the best games' },
      order: 0,
    },
    {
      id: '2',
      type: 'games',
      name: 'Featured Games',
      props: { gameCount: 8 },
      order: 1,
    },
  ]);
  const [showPageSettings, setShowPageSettings] = useState(false);

  const addComponent = (template: ComponentTemplate) => {
    const newComponent: PageComponent = {
      id: Date.now().toString(),
      type: template.type,
      name: template.name,
      props: template.defaultProps,
      order: components.length,
    };
    setComponents([...components, newComponent]);
  };

  const removeComponent = (id: string) => {
    setComponents(components.filter((c) => c.id !== id));
  };

  const moveComponent = (id: string, direction: 'up' | 'down') => {
    const index = components.findIndex((c) => c.id === id);
    if (index === -1) return;

    const newComponents = [...components];
    const newIndex = direction === 'up' ? index - 1 : index + 1;

    if (newIndex < 0 || newIndex >= newComponents.length) return;

    [newComponents[index], newComponents[newIndex]] = [
      newComponents[newIndex],
      newComponents[index],
    ];

    newComponents.forEach((c, i) => (c.order = i));
    setComponents(newComponents);
  };

  return (
    <DashboardLayout>
      <div className="h-[calc(100vh-theme(spacing.24))] flex gap-6">
        {/* Left Sidebar - Pages & Components */}
        <div className="w-80 bg-card border border-border rounded-lg overflow-hidden flex flex-col">
          <div className="p-4 border-b border-border">
            <h2 className="font-semibold mb-4">Pages</h2>
            <div className="space-y-2">
              {pages.map((page) => (
                <button
                  key={page.id}
                  onClick={() => setSelectedPage(page)}
                  className={`w-full text-left p-3 rounded-lg transition-colors ${
                    selectedPage?.id === page.id
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-accent'
                  }`}
                >
                  <div className="font-medium">{page.name}</div>
                  <div className="text-xs opacity-80">{page.slug}</div>
                </button>
              ))}
              <button className="w-full p-3 border-2 border-dashed border-border rounded-lg hover:border-primary hover:bg-accent transition-colors text-sm">
                + New Page
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            <h2 className="font-semibold mb-4">Components</h2>
            <div className="space-y-2">
              {componentTemplates.map((template) => (
                <button
                  key={template.type}
                  onClick={() => addComponent(template)}
                  className="w-full p-3 bg-muted rounded-lg hover:bg-accent transition-colors text-left"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{template.icon}</span>
                    <div className="flex-1">
                      <div className="font-medium text-sm">{template.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {template.description}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Center - Canvas */}
        <div className="flex-1 bg-card border border-border rounded-lg overflow-hidden flex flex-col">
          <div className="p-4 border-b border-border flex justify-between items-center">
            <div>
              <h2 className="font-semibold">{selectedPage?.name}</h2>
              <p className="text-sm text-muted-foreground">{selectedPage?.slug}</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setShowPageSettings(true)}
                className="px-4 py-2 border border-border rounded-lg hover:bg-accent"
              >
                Settings
              </button>
              <button className="px-4 py-2 border border-border rounded-lg hover:bg-accent">
                Preview
              </button>
              <button className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90">
                Publish
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6 bg-muted/30">
            <div className="max-w-5xl mx-auto space-y-4">
              {components.length === 0 ? (
                <div className="border-2 border-dashed border-border rounded-lg p-12 text-center">
                  <p className="text-muted-foreground mb-2">
                    No components added yet
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Drag components from the left sidebar to get started
                  </p>
                </div>
              ) : (
                components.map((component) => (
                  <ComponentPreview
                    key={component.id}
                    component={component}
                    onRemove={() => removeComponent(component.id)}
                    onMoveUp={() => moveComponent(component.id, 'up')}
                    onMoveDown={() => moveComponent(component.id, 'down')}
                    isFirst={component.order === 0}
                    isLast={component.order === components.length - 1}
                  />
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right Sidebar - Properties */}
        <div className="w-80 bg-card border border-border rounded-lg p-4">
          <h2 className="font-semibold mb-4">Properties</h2>
          {components.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Select a component to edit properties
            </p>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">
                  Page Width
                </label>
                <select className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm">
                  <option>Full Width</option>
                  <option>Boxed</option>
                  <option>Wide</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">
                  Background Color
                </label>
                <input
                  type="color"
                  className="w-full h-10 rounded-lg cursor-pointer border border-border"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">
                  Spacing
                </label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">
                  Mobile Responsive
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" defaultChecked className="rounded" />
                  <span className="text-sm">Enable responsive design</span>
                </label>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Page Settings Modal */}
      {showPageSettings && (
        <PageSettingsModal
          page={selectedPage}
          onClose={() => setShowPageSettings(false)}
        />
      )}
    </DashboardLayout>
  );
}

function ComponentPreview({
  component,
  onRemove,
  onMoveUp,
  onMoveDown,
  isFirst,
  isLast,
}: {
  component: PageComponent;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  isFirst: boolean;
  isLast: boolean;
}) {
  const getPreview = () => {
    switch (component.type) {
      case 'hero':
        return (
          <div className="bg-gradient-to-r from-primary to-primary/60 text-primary-foreground p-12 rounded-lg text-center">
            <h1 className="text-4xl font-bold mb-4">
              {component.props.title || 'Hero Title'}
            </h1>
            <p className="text-xl mb-6 opacity-90">
              {component.props.subtitle || 'Subtitle goes here'}
            </p>
            <button className="px-6 py-3 bg-white text-primary rounded-lg font-semibold">
              {component.props.ctaText || 'Call to Action'}
            </button>
          </div>
        );
      case 'features':
        return (
          <div className="grid grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-background p-6 rounded-lg text-center">
                <div className="text-4xl mb-3">⭐</div>
                <h3 className="font-semibold mb-2">Feature {i}</h3>
                <p className="text-sm text-muted-foreground">
                  Feature description
                </p>
              </div>
            ))}
          </div>
        );
      case 'games':
        return (
          <div className="bg-background p-6 rounded-lg">
            <h2 className="text-2xl font-bold mb-4">Featured Games</h2>
            <div className="grid grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="aspect-square bg-muted rounded-lg flex items-center justify-center text-4xl"
                >
                  🎰
                </div>
              ))}
            </div>
          </div>
        );
      case 'promotions':
        return (
          <div className="bg-gradient-to-r from-warning/20 to-warning/10 p-8 rounded-lg">
            <h2 className="text-2xl font-bold mb-2">Special Offer!</h2>
            <p className="text-lg mb-4">Get 100% bonus on your first deposit</p>
            <button className="px-6 py-2 bg-warning text-white rounded-lg">
              Claim Now
            </button>
          </div>
        );
      case 'cta':
        return (
          <div className="bg-primary text-primary-foreground p-12 rounded-lg text-center">
            <h2 className="text-3xl font-bold mb-4">Ready to get started?</h2>
            <button className="px-8 py-3 bg-white text-primary rounded-lg font-semibold">
              {component.props.text || 'Join Now'}
            </button>
          </div>
        );
      default:
        return (
          <div className="bg-background p-6 rounded-lg text-center text-muted-foreground">
            {component.name}
          </div>
        );
    }
  };

  return (
    <div className="group relative">
      {getPreview()}
      <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-2">
        <button
          onClick={onMoveUp}
          disabled={isFirst}
          className="p-2 bg-background border border-border rounded hover:bg-accent disabled:opacity-50"
        >
          ↑
        </button>
        <button
          onClick={onMoveDown}
          disabled={isLast}
          className="p-2 bg-background border border-border rounded hover:bg-accent disabled:opacity-50"
        >
          ↓
        </button>
        <button
          onClick={onRemove}
          className="p-2 bg-background border border-border rounded hover:bg-error hover:text-error-foreground"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

function PageSettingsModal({
  page,
  onClose,
}: {
  page: Page | null;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-lg w-full max-w-md">
        <div className="p-6 border-b border-border">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-bold">Page Settings</h2>
            <button
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2">Page Name</label>
            <input
              type="text"
              defaultValue={page?.name}
              className="w-full px-4 py-2 bg-background border border-border rounded-lg"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">Slug</label>
            <input
              type="text"
              defaultValue={page?.slug}
              className="w-full px-4 py-2 bg-background border border-border rounded-lg"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">Page Title (SEO)</label>
            <input
              type="text"
              defaultValue={page?.title}
              className="w-full px-4 py-2 bg-background border border-border rounded-lg"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">
              Meta Description
            </label>
            <textarea
              defaultValue={page?.description}
              rows={3}
              className="w-full px-4 py-2 bg-background border border-border rounded-lg"
            />
          </div>
        </div>

        <div className="p-6 border-t border-border flex justify-end gap-2">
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
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}
