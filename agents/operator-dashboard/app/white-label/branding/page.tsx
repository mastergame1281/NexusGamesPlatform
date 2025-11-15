'use client';

import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useState } from 'react';
import { BrandConfig } from '@/types/white-label';

export default function BrandingPage() {
  const [config, setConfig] = useState<BrandConfig>({
    primaryColor: '#6366f1',
    secondaryColor: '#f1f5f9',
    accentColor: '#ec4899',
    fontFamily: 'Inter',
  });

  const [previewMode, setPreviewMode] = useState<'light' | 'dark'>('light');

  const handleSave = () => {
    // TODO: Save to API
    alert('Brand configuration saved!');
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Brand Configuration</h1>
            <p className="text-muted-foreground">
              Customize your white-label platform appearance
            </p>
          </div>
          <button
            onClick={handleSave}
            className="px-6 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90 transition-opacity"
          >
            Save Changes
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Configuration Form */}
          <div className="space-y-6">
            {/* Logo Upload */}
            <div className="bg-card border border-border rounded-lg p-6">
              <h2 className="text-xl font-semibold mb-4">Logo & Assets</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Platform Logo
                  </label>
                  <div className="border-2 border-dashed border-border rounded-lg p-8 text-center hover:border-primary transition-colors cursor-pointer">
                    <p className="text-muted-foreground">
                      Click to upload or drag and drop
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      PNG, JPG or SVG (max. 2MB)
                    </p>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Favicon
                  </label>
                  <div className="border-2 border-dashed border-border rounded-lg p-4 text-center hover:border-primary transition-colors cursor-pointer">
                    <p className="text-sm text-muted-foreground">
                      Upload favicon (32x32)
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Color Scheme */}
            <div className="bg-card border border-border rounded-lg p-6">
              <h2 className="text-xl font-semibold mb-4">Color Scheme</h2>
              <div className="space-y-4">
                <ColorPicker
                  label="Primary Color"
                  value={config.primaryColor}
                  onChange={(color) =>
                    setConfig({ ...config, primaryColor: color })
                  }
                />
                <ColorPicker
                  label="Secondary Color"
                  value={config.secondaryColor}
                  onChange={(color) =>
                    setConfig({ ...config, secondaryColor: color })
                  }
                />
                <ColorPicker
                  label="Accent Color"
                  value={config.accentColor}
                  onChange={(color) =>
                    setConfig({ ...config, accentColor: color })
                  }
                />
              </div>
            </div>

            {/* Typography */}
            <div className="bg-card border border-border rounded-lg p-6">
              <h2 className="text-xl font-semibold mb-4">Typography</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Font Family
                  </label>
                  <select
                    value={config.fontFamily}
                    onChange={(e) =>
                      setConfig({ ...config, fontFamily: e.target.value })
                    }
                    className="w-full px-4 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="Inter">Inter</option>
                    <option value="Roboto">Roboto</option>
                    <option value="Open Sans">Open Sans</option>
                    <option value="Lato">Lato</option>
                    <option value="Poppins">Poppins</option>
                    <option value="Montserrat">Montserrat</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Custom Font URL (Optional)
                  </label>
                  <input
                    type="url"
                    placeholder="https://fonts.googleapis.com/..."
                    className="w-full px-4 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Live Preview */}
          <div className="lg:sticky lg:top-6 h-fit">
            <div className="bg-card border border-border rounded-lg p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-semibold">Live Preview</h2>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPreviewMode('light')}
                    className={`px-3 py-1 rounded-md text-sm ${
                      previewMode === 'light'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted'
                    }`}
                  >
                    Light
                  </button>
                  <button
                    onClick={() => setPreviewMode('dark')}
                    className={`px-3 py-1 rounded-md text-sm ${
                      previewMode === 'dark'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted'
                    }`}
                  >
                    Dark
                  </button>
                </div>
              </div>

              <div
                className={`border border-border rounded-lg p-6 ${
                  previewMode === 'dark' ? 'bg-slate-900' : 'bg-white'
                }`}
                style={{ fontFamily: config.fontFamily }}
              >
                <div className="space-y-4">
                  {/* Preview Header */}
                  <div
                    className="h-12 rounded-lg flex items-center px-4"
                    style={{ backgroundColor: config.primaryColor }}
                  >
                    <div className="text-white font-semibold">
                      Your Platform
                    </div>
                  </div>

                  {/* Preview Button */}
                  <button
                    className="px-6 py-2 rounded-lg text-white font-medium"
                    style={{ backgroundColor: config.primaryColor }}
                  >
                    Primary Button
                  </button>

                  {/* Preview Card */}
                  <div
                    className="p-4 rounded-lg"
                    style={{ backgroundColor: config.secondaryColor }}
                  >
                    <h3 className="font-semibold mb-2">Sample Card</h3>
                    <p className="text-sm text-muted-foreground">
                      This is how your content will appear
                    </p>
                    <div
                      className="mt-2 px-3 py-1 rounded-md inline-block text-white text-sm"
                      style={{ backgroundColor: config.accentColor }}
                    >
                      Accent Badge
                    </div>
                  </div>

                  {/* Preview Text */}
                  <div>
                    <h2 className="text-2xl font-bold mb-2">
                      Heading Sample
                    </h2>
                    <p className={previewMode === 'dark' ? 'text-gray-300' : 'text-gray-600'}>
                      This is how your body text will appear with the selected
                      font family: {config.fontFamily}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

function ColorPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (color: string) => void;
}) {
  return (
    <div>
      <label className="block text-sm font-medium mb-2">{label}</label>
      <div className="flex gap-3">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 w-20 rounded-lg cursor-pointer border border-border"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 px-4 py-2 bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
          placeholder="#000000"
        />
      </div>
    </div>
  );
}
