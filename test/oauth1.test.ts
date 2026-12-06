import { describe, expect, it } from 'vitest';
import { buildSignatureBase, oauth1Authorization, percentEncode } from '../src/x/oauth1';

// Reference vector from X/Twitter's OAuth 1.0a signing documentation.
const REF = {
  consumerKey: 'xvz1evFS4wEEPTGEFPHBog',
  consumerSecret: 'kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE2Z7kKZ4MrTOvtDtzSHwD5oFoAgDQ',
  token: '370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb',
  tokenSecret: 'LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE',
  nonce: 'kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg',
  timestamp: '1318622958',
};

describe('OAuth 1.0a signing', () => {
  it('percent-encodes per RFC 3986', () => {
    expect(percentEncode("Ladies + Gentlemen !'()*")).toBe('Ladies%20%2B%20Gentlemen%20%21%27%28%29%2A');
  });

  it('builds the reference signature base string', () => {
    const base = buildSignatureBase({
      method: 'POST',
      url: 'https://api.twitter.com/1.1/statuses/update.json',
      body: { status: 'Hello Ladies + Gentlemen, a signed OAuth request!', include_entities: 'true' },
      oauthParams: {
        oauth_consumer_key: REF.consumerKey,
        oauth_nonce: REF.nonce,
        oauth_signature_method: 'HMAC-SHA1',
        oauth_timestamp: REF.timestamp,
        oauth_token: REF.token,
        oauth_version: '1.0',
      },
    });
    expect(base.startsWith('POST&https%3A%2F%2Fapi.twitter.com%2F1.1%2Fstatuses%2Fupdate.json&')).toBe(true);
  });

  it('signature equals an independent HMAC-SHA1 over the same base string and key', async () => {
    // Cross-check WebCrypto against node:crypto. This validates the HMAC step.
    // It does NOT validate against X's published vector: the vector's secrets are not verified here.
    const { createHmac } = await import('node:crypto');
    const header = await oauth1Authorization({
      ...REF,
      method: 'POST',
      url: 'https://api.twitter.com/1.1/statuses/update.json',
      body: { status: 'Hello Ladies + Gentlemen, a signed OAuth request!', include_entities: 'true' },
      nonce: REF.nonce,
      timestamp: REF.timestamp,
    });
    const base = buildSignatureBase({
      method: 'POST',
      url: 'https://api.twitter.com/1.1/statuses/update.json',
      body: { status: 'Hello Ladies + Gentlemen, a signed OAuth request!', include_entities: 'true' },
      oauthParams: {
        oauth_consumer_key: REF.consumerKey,
        oauth_nonce: REF.nonce,
        oauth_signature_method: 'HMAC-SHA1',
        oauth_timestamp: REF.timestamp,
        oauth_token: REF.token,
        oauth_version: '1.0',
      },
    });
    const key = `${percentEncode(REF.consumerSecret)}&${percentEncode(REF.tokenSecret)}`;
    const expected = createHmac('sha1', key).update(base).digest('base64');
    expect(header).toContain(`oauth_signature="${percentEncode(expected)}"`);
  });

  it('includes every required oauth_ parameter in the header', async () => {
    const header = await oauth1Authorization({ ...REF, method: 'GET', url: 'https://api.x.com/2/users/me' });
    for (const key of ['oauth_consumer_key', 'oauth_nonce', 'oauth_signature', 'oauth_signature_method', 'oauth_timestamp', 'oauth_token', 'oauth_version']) {
      expect(header).toContain(`${key}="`);
    }
    expect(header.startsWith('OAuth ')).toBe(true);
  });
});
