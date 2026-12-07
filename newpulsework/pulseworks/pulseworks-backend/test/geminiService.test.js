const test = require('node:test');
const assert = require('node:assert/strict');

test('Gemini configuration reports an explicit missing-key error', () => {
  const previousKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const { getConfig } = require('../src/services/geminiService');
  assert.throws(() => getConfig(), (error) => error.status === 503 && /not configured/.test(error.message));

  if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = previousKey;
});

test('Gemini configuration uses the configured model and default fallback', () => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.GEMINI_MODEL;
  const previousFallbackModel = process.env.GEMINI_FALLBACK_MODEL;
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_MODEL = 'test-model';
  delete process.env.GEMINI_FALLBACK_MODEL;

  try {
    const { getConfig } = require('../src/services/geminiService');
    assert.deepEqual(getConfig(), {
      apiKey: 'test-key',
      model: 'test-model',
      fallbackModel: 'gemini-3.8-flash',
    });
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousModel;
    if (previousFallbackModel === undefined) delete process.env.GEMINI_FALLBACK_MODEL;
    else process.env.GEMINI_FALLBACK_MODEL = previousFallbackModel;
  }
});

test('Gemini requests include uploaded image data as inline image content', async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = global.fetch;
  let requestBody;
  process.env.GEMINI_API_KEY = 'test-key';
  global.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'draft' }] } }] }),
    };
  };

  try {
    const { generateText } = require('../src/services/geminiService');
    const text = await generateText({
      prompt: 'Read this project brief image',
      image: { buffer: Buffer.from('image bytes'), mimeType: 'image/png' },
    });
    assert.equal(text, 'draft');
    assert.deepEqual(requestBody.contents[0].parts[1].inlineData, {
      mimeType: 'image/png',
      data: Buffer.from('image bytes').toString('base64'),
    });
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});

test('Gemini retries with the fallback model when the primary is busy', async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.GEMINI_MODEL;
  const previousFallbackModel = process.env.GEMINI_FALLBACK_MODEL;
  const previousFetch = global.fetch;
  const models = [];
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_MODEL = 'primary-model';
  process.env.GEMINI_FALLBACK_MODEL = 'fallback-model';
  global.fetch = async (url) => {
    models.push(decodeURIComponent(url.match(/models\/([^:]+)/)[1]));
    if (models.length === 1) {
      return {
        ok: false,
        status: 503,
        json: async () => ({ error: { message: 'This model is currently experiencing high demand.' } }),
      };
    }
    return {
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'fallback response' }] } }] }),
    };
  };

  try {
    const { generateText } = require('../src/services/geminiService');
    assert.equal(await generateText({ prompt: 'test' }), 'fallback response');
    assert.deepEqual(models, ['primary-model', 'fallback-model']);
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousModel;
    if (previousFallbackModel === undefined) delete process.env.GEMINI_FALLBACK_MODEL;
    else process.env.GEMINI_FALLBACK_MODEL = previousFallbackModel;
  }
});

test('Gemini tries the fallback model after a network failure', async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.GEMINI_MODEL;
  const previousFallbackModel = process.env.GEMINI_FALLBACK_MODEL;
  const previousFetch = global.fetch;
  let attempts = 0;
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_MODEL = 'primary-model';
  process.env.GEMINI_FALLBACK_MODEL = 'fallback-model';
  global.fetch = async () => {
    attempts += 1;
    if (attempts === 1) throw new TypeError('fetch failed');
    return {
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'fallback response' }] } }] }),
    };
  };

  try {
    const { generateText } = require('../src/services/geminiService');
    assert.equal(await generateText({ prompt: 'test' }), 'fallback response');
    assert.equal(attempts, 2);
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousModel;
    if (previousFallbackModel === undefined) delete process.env.GEMINI_FALLBACK_MODEL;
    else process.env.GEMINI_FALLBACK_MODEL = previousFallbackModel;
  }
});
