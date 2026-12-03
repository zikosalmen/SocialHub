import { Router } from 'express';

const router = Router();

const DEMO_PAGE_ID = 'page-demo-001';
const DEMO_PAGE_TOKEN = 'demo-page-access-token-local';
const DEMO_USER_TOKEN = 'demo-user-access-token-local';

router.get('/dialog/oauth', (req, res) => {
  const { redirect_uri, state } = req.query;
  if (!redirect_uri) return res.status(400).json({ error: 'redirect_uri manquant' });
  const url = new URL(redirect_uri);
  url.searchParams.set('code', 'demo-auth-code-local-dev');
  url.searchParams.set('state', state ?? '');
  res.redirect(url.toString());
});

router.get('/oauth/authorize', (req, res) => {
  const { redirect_uri, state } = req.query;
  if (!redirect_uri) return res.status(400).json({ error: 'redirect_uri manquant' });
  const url = new URL(redirect_uri);
  url.searchParams.set('code', 'demo-auth-code-local-dev');
  url.searchParams.set('state', state ?? '');
  res.redirect(url.toString());
});

router.get('/:version/oauth/access_token', (req, res) => {
  res.json({ access_token: DEMO_USER_TOKEN, token_type: 'bearer', expires_in: 5183944 });
});

router.post('/:version/oauth/access_token', (req, res) => {
  res.json({ access_token: DEMO_USER_TOKEN, token_type: 'bearer', expires_in: 5183944 });
});

router.get('/:version/me/accounts', (req, res) => {
  res.json({
    data: [{
      id: DEMO_PAGE_ID,
      name: 'PagePilot Demo Store',
      access_token: DEMO_PAGE_TOKEN,
      category: 'Shopping & Retail',
    }],
    paging: {},
  });
});

router.get('/__mock__/health', (req, res) => {
  res.json({ status: 'ok', service: 'mock-meta', port: 8090 });
});

router.post('/__mock__/send-test-event', async (req, res) => {
  try {
    const { default: axios } = await import('axios');
    const payload = {
      object: 'page',
      entry: [{
        id: DEMO_PAGE_ID,
        time: Date.now(),
        messaging: [{
          sender: { id: 'demo-user-123' },
          recipient: { id: DEMO_PAGE_ID },
          timestamp: Date.now(),
          message: { mid: `m_test_${Date.now()}`, text: req.body?.text ?? 'Bonjour, avez-vous des produits en promotion ?' },
        }],
      }],
    };
    await axios.post('http://localhost:8080/api/meta/webhooks', payload, {
      headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': 'sha256=bypass-dev' },
    });
    res.json({ success: true, payload });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:version/:pageId', (req, res) => {
  res.json({
    id: req.params.pageId,
    name: 'PagePilot Demo Store',
    category: 'Shopping & Retail',
  });
});

export default router;
