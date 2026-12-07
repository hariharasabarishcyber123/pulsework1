const httpError = require('../utils/httpError');

const DEFAULT_MODEL = 'gemini-3.5-flash';
const DEFAULT_FALLBACK_MODEL = 'gemini-3.8-flash';
const PRIMARY_TIMEOUT_MS = 10_000;
const FALLBACK_TIMEOUT_MS = 15_000;

const getConfig = () => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw httpError(503, 'Gemini is not configured');
  return {
    apiKey,
    model: process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL,
    fallbackModel: process.env.GEMINI_FALLBACK_MODEL?.trim() || DEFAULT_FALLBACK_MODEL,
  };
};

const extractText = (body) => {
  const parts = body?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts.map((part) => typeof part?.text === 'string' ? part.text : '').join('').trim();
};

const readProviderError = async (response) => {
  try {
    const body = await response.json();
    return {
      message: body?.error?.message || `Gemini provider error: ${response.status}`,
      status: body?.error?.status,
    };
  } catch (_error) {
    return { message: `Gemini provider error: ${response.status}`, status: undefined };
  }
};

const generateText = async ({ prompt, json = false, temperature = 0.7, maxOutputTokens = 2048, image }) => {
  const { apiKey, model, fallbackModel } = getConfig();
  const models = [...new Set([model, fallbackModel].filter(Boolean))];
  let lastError;
  for (let index = 0; index < models.length; index += 1) {
    const selectedModel = models[index];
    const controller = new AbortController();
    const timeoutMs = index === 0 ? PRIMARY_TIMEOUT_MS : FALLBACK_TIMEOUT_MS;
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(selectedModel)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{
              role: 'user',
              parts: [
                { text: prompt },
                ...(image ? [{
                  inlineData: {
                    mimeType: image.mimeType,
                    data: image.buffer.toString('base64'),
                  },
                }] : []),
              ],
            }],
            generationConfig: {
              temperature,
              maxOutputTokens,
              ...(json ? { responseMimeType: 'application/json' } : {}),
            },
          }),
        }
      );

      if (!response.ok) {
        const providerError = await readProviderError(response);
        const isBusy = [429, 503].includes(response.status) ||
          providerError.status === 'UNAVAILABLE' ||
          /high demand|temporarily unavailable/i.test(providerError.message);
        if (isBusy && index < models.length - 1) continue;
        throw httpError(502, providerError.message);
      }

      const body = await response.json();
      const text = extractText(body);
      if (!text) throw httpError(502, 'Gemini returned no usable content');
      return text;
    } catch (error) {
      if (error?.status) throw error;
      const canTryFallback = index < models.length - 1;
      if (canTryFallback && (error?.name === 'AbortError' || error instanceof TypeError)) {
        lastError = error;
        continue;
      }
      if (error?.name === 'AbortError') throw httpError(504, 'Gemini request timed out. Please try again.');
      throw httpError(502, `Gemini request failed: ${error.message}`);
    } finally {
      clearTimeout(timeout);
    }
  }

  if (lastError?.name === 'AbortError') throw httpError(504, 'Gemini request timed out. Please try again.');
  if (lastError) throw httpError(502, `Gemini request failed: ${lastError.message}`);
  throw httpError(502, 'Gemini models are temporarily unavailable');
};

module.exports = { generateText, getConfig };
