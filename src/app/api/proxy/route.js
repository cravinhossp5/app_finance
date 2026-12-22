import { NextResponse } from 'next/server';

const DEFAULT_SUPABASE_FN_URL =
  'https://sbdbxozlftcabamkwlgd.supabase.co/functions/v1/appfinance-api';

async function encaminharParaSupabase(payload) {
  const targetUrl = process.env.SUPABASE_FUNCTION_URL || DEFAULT_SUPABASE_FN_URL;
  const apiToken = process.env.API_TOKEN || process.env.NEXT_PUBLIC_API_TOKEN || 'Mu#22042002';

  // Permite acionar sob demanda o sincronizador de e-mails do Gmail (Google Apps Script)
  if (payload?.action === 'sync_gmail_now') {
    const gmailUrl = process.env.GMAIL_SYNC_URL || process.env.API_URL || process.env.NEXT_PUBLIC_API_URL;
    if (!gmailUrl) {
      return NextResponse.json({
        success: false,
        message: 'Sincronizador de e-mails do Gmail ainda não vinculado.'
      });
    }
    const gRes = await fetch(gmailUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'sync_gmail_now', token: apiToken })
    });
    const gData = await gRes.json().catch(() => ({ success: false }));
    return NextResponse.json(gData);
  }

  const response = await fetch(targetUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-token': apiToken
    },
    body: JSON.stringify({
      ...payload,
      token: apiToken
    }),
    cache: 'no-store'
  });

  const data = await response.json().catch(() => ({
    success: false,
    error: `Resposta inválida do servidor (${response.status})`
  }));

  if (typeof data?.texto_puro === 'string') {
    return new Response(data.texto_puro, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }

  return NextResponse.json(data, { status: response.ok ? 200 : response.status });
}

export async function POST(request) {
  try {
    const body = await request.json();
    return await encaminharParaSupabase(body);
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Falha na ponte (Proxy POST)', details: error.message },
      { status: 500 }
    );
  }
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const payload = {};
    searchParams.forEach((value, key) => {
      payload[key] = value;
    });
    if (!payload.action) payload.action = 'macro_resumo';
    return await encaminharParaSupabase(payload);
  } catch (error) {
    return new Response('ERRO_PROXY', { status: 500 });
  }
}
