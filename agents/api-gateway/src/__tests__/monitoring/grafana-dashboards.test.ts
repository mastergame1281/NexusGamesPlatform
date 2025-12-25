import * as fs from 'fs';
import * as path from 'path';

const DASHBOARDS_DIR = path.join(__dirname, '../../../../infrastructure/monitoring/grafana/dashboards');

describe('Grafana Dashboards', () => {
  let dashboardFiles: string[];
  let dashboards: any[];

  beforeAll(() => {
    dashboardFiles = fs.readdirSync(DASHBOARDS_DIR).filter((file) => file.endsWith('.json'));
    dashboards = dashboardFiles.map((file) => {
      const filePath = path.join(DASHBOARDS_DIR, file);
      const content = fs.readFileSync(filePath, 'utf-8');
      return { filename: file, data: JSON.parse(content) };
    });
  });

  describe('Dashboard Files', () => {
    it('should have dashboard files', () => {
      expect(dashboardFiles.length).toBeGreaterThan(0);
    });

    it('should have valid JSON format', () => {
      dashboards.forEach((dashboard) => {
        expect(dashboard.data).toBeDefined();
        expect(typeof dashboard.data).toBe('object');
      });
    });
  });

  describe('Dashboard Structure', () => {
    it('should have dashboard root object', () => {
      dashboards.forEach((dashboard) => {
        expect(dashboard.data.dashboard).toBeDefined();
      });
    });

    it('should have required properties', () => {
      dashboards.forEach((dashboard) => {
        const dash = dashboard.data.dashboard;
        expect(dash.title).toBeDefined();
        expect(dash.uid).toBeDefined();
        expect(dash.tags).toBeDefined();
        expect(Array.isArray(dash.tags)).toBe(true);
        expect(dash.panels).toBeDefined();
        expect(Array.isArray(dash.panels)).toBe(true);
      });
    });
  });

  describe('Dashboard Panels', () => {
    it('should have panels with Prometheus queries', () => {
      dashboards.forEach((dashboard) => {
        const panels = dashboard.data.dashboard.panels;
        panels.forEach((panel: any) => {
          expect(panel.targets).toBeDefined();
          panel.targets.forEach((target: any) => {
            expect(target.expr).toBeDefined();
            expect(typeof target.expr).toBe('string');
          });
        });
      });
    });
  });
});
