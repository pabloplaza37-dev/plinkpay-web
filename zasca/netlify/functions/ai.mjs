/**
 * Función de Netlify: chatbot "Pregúntale a ZASCA".
 *
 * Sin configurar nada usa Pollinations (gratis, sin clave) desde el servidor.
 * Para usar tu propia IA, en Netlify → Site configuration → Environment variables:
 *   AI_API_URL  ej. https://api.openai.com/v1/chat/completions
 *               o   https://api.groq.com/openai/v1/chat/completions
 *   AI_API_KEY  tu clave (queda en el servidor, nunca llega al navegador)
 *   AI_MODEL    ej. gpt-4o-mini, llama-3.1-8b-instant
 */
const FREE_URL = 'https://text.pollinations.ai/openai';

export default async (req) => {
  if (req.method !== 'POST') return new Response('Solo POST', { status: 405 });
  const { AI_API_URL, AI_API_KEY, AI_MODEL } = process.env;

  let body;
  try { body = await req.json(); } catch { return new Response('JSON no válido', { status: 400 }); }
  // Limitamos tamaño y número de mensajes para evitar abusos.
  const messages = (Array.isArray(body.messages) ? body.messages : []).slice(-10)
    .map((m) => ({ role: ['system', 'user', 'assistant'].includes(m.role) ? m.role : 'user', content: String(m.content).slice(0, 12000) }));
  if (!messages.length) return new Response('Sin mensajes', { status: 400 });

  const useOwn = AI_API_URL && AI_API_KEY;
  const headers = { 'Content-Type': 'application/json' };
  if (useOwn) headers.Authorization = `Bearer ${AI_API_KEY}`;

  try {
    const res = await fetch(useOwn ? AI_API_URL : FREE_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model: useOwn ? (AI_MODEL || 'gpt-4o-mini') : 'openai', messages, max_tokens: 400, temperature: 0.4 }),
    });
    return new Response(await res.text(), { status: res.status, headers: { 'Content-Type': 'application/json' } });
  } catch {
    return new Response(JSON.stringify({ error: 'La IA no responde' }), { status: 502, headers: { 'Content-Type': 'application/json' } });
  }
};
