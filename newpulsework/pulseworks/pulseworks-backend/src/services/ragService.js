const httpError = require('../utils/httpError');
const { getConfig } = require('./geminiService');

const chunkText = (text, chunkSize = 1200, overlap = 150) => {
  const normalized = String(text || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  const chunks = [];
  let start = 0;
  while (start < normalized.length) {
    const end = Math.min(normalized.length, start + chunkSize);
    chunks.push(normalized.slice(start, end).trim());
    if (end === normalized.length) break;
    start = end - overlap;
  }
  return chunks.filter(Boolean);
};

const getPineconeConfig = () => {
  const apiKey = process.env.PINECONE_API_KEY?.trim();
  const host = (process.env.PINECONE_INDEX_HOST || process.env.PINECONE_INDEX_URL || '').trim();
  if (!apiKey || !host) throw httpError(503, 'Pinecone RAG is not configured');
  return { apiKey, host: host.replace(/\/$/, '') };
};

const embedText = async (text) => {
  const { apiKey } = getConfig();
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: { parts: [{ text }] } }),
    }
  );
  if (!response.ok) throw httpError(502, 'Gemini embedding request failed');
  const body = await response.json();
  const values = body?.embedding?.values;
  if (!Array.isArray(values) || values.length === 0) throw httpError(502, 'Gemini returned no embedding');
  return values;
};

const pineconeRequest = async (path, body) => {
  const { apiKey, host } = getPineconeConfig();
  const response = await fetch(`${host}${path}`, {
    method: 'POST',
    headers: { 'Api-Key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const text = await response.text();
    throw httpError(502, `Pinecone request failed: ${text || response.status}`);
  }
  return response.status === 204 ? null : response.json();
};

const upsertDocumentChunks = async ({ documentId, tenantId, filename, chunks }) => {
  const vectors = [];
  for (let index = 0; index < chunks.length; index += 1) {
    vectors.push({
      id: `${documentId}:chunk:${index}`,
      values: await embedText(chunks[index]),
      metadata: { documentId: String(documentId), tenantId: String(tenantId), filename, chunkIndex: index, text: chunks[index].slice(0, 3500) },
    });
  }
  if (vectors.length) await pineconeRequest('/vectors/upsert', { vectors });
};

const queryDocumentChunks = async ({ tenantId, documentId, question, topK = 5 }) => {
  const filter = { tenantId: { '$eq': String(tenantId) } };
  if (documentId) filter.documentId = { '$eq': String(documentId) };
  const values = await embedText(question);
  const result = await pineconeRequest('/query', { vector: values, topK, includeMetadata: true, filter });
  return (result?.matches || []).map((match) => ({
    score: match.score,
    text: match.metadata?.text || '',
    filename: match.metadata?.filename || '',
    documentId: match.metadata?.documentId || '',
  })).filter((match) => match.text);
};

const deleteDocumentVectors = async ({ documentId, tenantId }) => {
  await pineconeRequest('/vectors/delete', {
    deleteAll: false,
    filter: { tenantId: { '$eq': String(tenantId) }, documentId: { '$eq': String(documentId) } },
  });
};

module.exports = { chunkText, upsertDocumentChunks, queryDocumentChunks, deleteDocumentVectors };
