import { describe, expect, it } from 'vitest';
import {
  accountPage,
  connectionsPage,
  graphicsPage,
  healthPage,
  loginPage,
  logsPage,
  newsPage,
  overviewPage,
  placeholderPage,
  playersPage,
  settingsPage,
} from '../src/ui/pages';
import { THEME_JS } from '../src/ui/script';

const EMAIL = 'admin@example.com';
const HOSTILE = '<img src=x onerror=alert(1)>';

describe('UI rendering', () => {
  const pages: [string, string][] = [
    ['login', loginPage('Invalid email or password.')],
    ['overview', overviewPage({
      monitoringEnabled: true, publishingEnabled: false, killSwitch: false,
      lastCheckAt: Date.now(), lastCheckStatus: 'OK', nextCheckAt: Date.now() + 300000,
      newsToday: 3, importantNews: 1, graphicsGenerated: 2, tweetsPublished: 0,
      failedJobs: 0, pendingJobs: 4,
      connections: [{ provider: 'x', status: 'MOCK', lastError: null }],
      newsByDay: Array.from({ length: 7 }, (_, i) => ({ label: `D${i}`, count: i })),
    }, EMAIL)],
    ['settings', settingsPage({
      monitoringEnabled: true, publishingEnabled: false, killSwitch: true,
      dailyPublishLimit: 3, aiConfidenceThreshold: 0.9, maxRetryAttempts: 5,
    }, EMAIL, 'Settings saved.')],
    ['logs', logsPage([{ createdAt: Date.now(), level: 'ERROR', event: 'x', message: HOSTILE, entityId: null }], EMAIL)],
    ['account', accountPage(EMAIL, 'owner', null)],
    ['health', healthPage([{ name: 'db', ok: true, detail: 'ok' }], EMAIL)],
    ['news', newsPage([{
      id: 'n1', xPostId: '1', text: HOSTILE, sourceUrl: 'https://x.com/a/status/1', postedAt: Date.now(),
      mediaJson: '[]', status: 'NEW', category: null, importanceScore: null, aiSummary: null, errorMessage: null,
    }], EMAIL, { lastStatus: null, cursor: null })],
    ['connections', connectionsPage([], { email: EMAIL, mode: 'mock', monitoredIdConfigured: false, message: 'Rejected: nope' })],
    ['players', playersPage([{
      id: 'p1', fullName: HOSTILE, position: 'GK', shirtNumber: 1, isActive: 1, source: 'manual',
      photoR2Key: null, photoRightsAttested: 0, updatedAt: 0,
    }], EMAIL, 'Player added.')],
    ['graphics', graphicsPage([{
      id: 'g1', category: 'MATCHDAY', template: 'MATCHDAY', status: 'RENDERED', imageR2Key: 'graphics/g1.png',
      errorMessage: null, headline: HOSTILE, renderedAt: Date.now(),
    }], EMAIL)],
    ['placeholder', placeholderPage('Published Posts', 5, '/published', EMAIL)],
  ];

  it.each(pages)('%s page has no inline script and loads the theme script', (_name, html) => {
    expect(html).toMatch(/<!doctype html>/i);
    expect(html).toContain('<script src="/static/theme.js"></script>');
    expect(html).not.toMatch(/<script(?![^>]*\ssrc=)/i);
  });

  it.each(pages)('%s page does not contain unescaped attacker markup', (_name, html) => {
    expect(html).not.toContain('<img src=x');
  });

  it('keeps the form field names and routes the server reads', () => {
    const settings = pages.find(([n]) => n === 'settings')![1];
    for (const name of ['monitoring_enabled', 'publishing_enabled', 'kill_switch', 'daily_publish_limit', 'ai_confidence_threshold', 'max_retry_attempts']) {
      expect(settings).toContain(`name="${name}"`);
    }
    const players = pages.find(([n]) => n === 'players')![1];
    for (const name of ['fullName', 'position', 'shirtNumber', 'source']) expect(players).toContain(`name="${name}"`);
    expect(players).toContain('action="/players"');
    expect(players).toContain('action="/players/p1/photo"');
    expect(players).toContain('name="photo"');
    expect(players).toContain('name="rights"');
    const login = pages.find(([n]) => n === 'login')![1];
    expect(login).toContain('name="email"');
    expect(login).toContain('name="password"');
    expect(pages.find(([n]) => n === 'news')![1]).toContain('action="/news/n1/graphic"');
    expect(pages.find(([n]) => n === 'graphics')![1]).toContain('action="/graphics/g1/render"');
    expect(pages.find(([n]) => n === 'connections')![1]).toContain('action="/connections/x/verify"');
  });

  it('marks refusal messages as errors and other messages as info', () => {
    const settings = pages.find(([n]) => n === 'settings')![1];
    expect(settings).toContain('class="alert info"');
    const connections = pages.find(([n]) => n === 'connections')![1];
    expect(connections).toContain('class="alert bad"');
  });

  it('theme script is same-origin, side-effect free until clicked, and handles storage errors', () => {
    expect(THEME_JS).toContain('data-theme-toggle');
    expect(THEME_JS).toContain('try');
    expect(THEME_JS).not.toMatch(/https?:\/\//);
  });

  it('overview chart is an inline SVG with an accessible label', () => {
    const overview = pages.find(([n]) => n === 'overview')![1];
    expect(overview).toContain('<svg class="chart"');
    expect(overview).toContain('aria-label=');
  });
});
