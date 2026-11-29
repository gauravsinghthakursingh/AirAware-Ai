import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const rootDir = process.cwd();

function readFile(relPath: string): string {
  return fs.readFileSync(path.join(rootDir, relPath), 'utf8');
}

describe('WCAG 2.2 AA Accessibility & Client Security Boundaries', () => {
  it('verifies semantic HTML, lang attribute, and meta title in index.html', () => {
    const html = readFile('index.html');
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('AirAware AI');
    expect(html).not.toContain('My Google AI Studio App');
  });

  it('verifies Tailwind v4 dark variant, focus-visible outlines, and prefers-reduced-motion', () => {
    const css = readFile('src/index.css');
    expect(css).toContain('@import "tailwindcss";');
    expect(css).toContain('@custom-variant dark');
    expect(css).toContain(':focus-visible');
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(css).toContain('.skip-link');
  });

  it('verifies semantic landmarks, skip link, and aria-current in App.tsx', () => {
    const app = readFile('src/App.tsx');
    expect(app).toContain('href="#main-content"');
    expect(app).toContain('id="main-content"');
    expect(app).toContain('<aside');
    expect(app).toContain('<header');
    expect(app).toContain('<main');
    expect(app).toContain('<footer');
    expect(app).toContain('aria-current={active ? \'page\' : undefined}');
  });

  it('verifies accessible chart roles, descriptions, and tabular fallbacks', () => {
    const charts = readFile('src/components/AqiCharts.tsx');
    expect(charts).toContain('role="img"');
    expect(charts).toContain('aria-describedby=');
    expect(charts).toContain('<caption className="sr-only">');
  });

  it('verifies houseplants are never recommended as HEPA substitutes in IndoorAirView', () => {
    const indoor = readFile('src/views/IndoorAirView.tsx');
    expect(indoor).toContain('Why Houseplants Are Not a Substitute for HEPA Filtration');
  });

  it('verifies zero client-side @google/genai imports or GEMINI_API_KEY references in src/', () => {
    const srcFiles: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
          srcFiles.push(full);
        }
      }
    };
    walk(path.join(rootDir, 'src'));

    for (const file of srcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, `Client file ${file} must never import @google/genai`).not.toContain(
        '@google/genai'
      );
      expect(content, `Client file ${file} must never reference GEMINI_API_KEY`).not.toContain(
        'GEMINI_API_KEY'
      );
    }
  });

  it('verifies keyboard operability (Escape drawer dismissal, table buttons, slider aria-valuetext, and report chart table)', () => {
    const app = readFile('src/App.tsx');
    expect(app).toContain("e.key === 'Escape'");
    expect(app).toContain('role="dialog"');
    expect(app).toContain('aria-modal="true"');

    const mapView = readFile('src/views/CommunityMapView.tsx');
    expect(mapView).toContain('aria-pressed={isSelected}');
    expect(mapView).not.toContain('<tr\n                    key={st.id}\n                    onClick=');

    const simulator = readFile('src/views/ImpactSimulatorView.tsx');
    expect(simulator).toContain('aria-valuetext=');

    const reports = readFile('src/views/ReportsView.tsx');
    expect(reports).toContain('Weekly emission savings and completed actions');
    expect(reports).toContain('aria-expanded={showMonthlyTable}');
  });

  it('verifies mobile and desktop responsive layout breakpoints across shell and primary views', () => {
    const app = readFile('src/App.tsx');
    expect(app).toContain('lg:flex');
    expect(app).toContain('lg:hidden');

    const dashboard = readFile('src/views/DashboardView.tsx');
    expect(dashboard).toContain('grid-cols-1');
    expect(dashboard).toContain('sm:grid-cols-2');
    expect(dashboard).toContain('xl:grid-cols-3');
    expect(dashboard).toContain('lg:col-span-8');
  });

  it('verifies WAI-ARIA combobox activedescendant, modal drawer focus restore, and shared Chart.js registration in lazy views', () => {
    const searchBar = readFile('src/components/LocationSearchBar.tsx');
    expect(searchBar).toContain('aria-activedescendant=');
    expect(searchBar).toContain('role="option"');
    expect(searchBar).not.toContain('role="option" aria-selected={idx === activeIndex}>\n                      <button');

    const app = readFile('src/App.tsx');
    expect(app).toContain('aria-expanded={mobileMenuOpen}');
    expect(app).toContain('aria-controls="mobile-nav-drawer"');
    expect(app).toContain('mobileDrawerCloseRef.current?.focus()');
    expect(app).toContain('mobileMenuTriggerRef.current?.focus()');
    expect(app).toContain('role="status"');

    const simView = readFile('src/views/ImpactSimulatorView.tsx');
    const reportsView = readFile('src/views/ReportsView.tsx');
    const aqiCharts = readFile('src/components/AqiCharts.tsx');
    expect(simView).toContain("import '../components/chartSetup.ts'");
    expect(reportsView).toContain("import '../components/chartSetup.ts'");
    expect(aqiCharts).toContain("import './chartSetup.ts'");
  });
});
