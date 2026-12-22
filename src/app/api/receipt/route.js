import { NextResponse } from 'next/server';

function parseTextoComprovante(texto) {
  const clean = String(texto || '').trim();
  const hojeISO = new Date().toISOString().split('T')[0];

  const mVal =
    clean.match(/R\$\s*([0-9.]+,[0-9]{2}|[0-9]+\.[0-9]{2}|[0-9]+)/i) ||
    clean.match(/(?:valor|total|pago|quantia)\s*[:\-]?\s*([0-9]{1,3}(?:\.[0-9]{3})*,[0-9]{2})/i) ||
    clean.match(/\b([0-9]{1,3}(?:\.[0-9]{3})*,[0-9]{2})\b/);

  let valor = 0;
  if (mVal) {
    let s = mVal[1];
    if (s.includes('.') && s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (s.includes(',')) s = s.replace(',', '.');
    valor = parseFloat(s) || 0;
  }

  let dataISO = hojeISO;
  const mData = clean.match(/\b(\d{2})\/(\d{2})\/(\d{2,4})\b/);
  if (mData) {
    const ano = mData[3].length === 2 ? `20${mData[3]}` : mData[3];
    dataISO = `${ano}-${mData[2]}-${mData[1]}`;
  }

  let descricao = '';
  const mEstab = clean.match(
    /(?:recebedor|benefici[aá]rio|favorecido|nome|estabelecimento|destino|para)\s*[:\-]?\s*([A-Za-z0-9À-ÿ\s.&*\-\/]{3,48})/i
  );
  if (mEstab && mEstab[1]) {
    descricao = mEstab[1].split(/\n|CPF|CNPJ|R\$|Banco|Institui|Chave|Ag[êe]ncia/i)[0].trim();
  }
  if (!descricao) {
    const linhaUtil = clean
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length >= 4 && !/^(comprovante|transfer|pix|r\$|\d{2}\/)/i.test(l));
    descricao = (linhaUtil || 'Comprovante Pix/Boleto').slice(0, 48);
  }

  const norm = clean.toLowerCase();
  const isCartao = /cr[eé]dito|mastercard|visa|elo|fatura|compra aprovada/.test(norm);
  const isBoleto = /boleto|c[oó]digo de barras|linha digit[aá]vel|vencimento/.test(norm);
  const isObra = /juros de obra|evolu[çc][aã]o de obra/.test(norm);
  const isImovel = /pafil|construtora|apartamento|parcela im[oó]vel/.test(norm);

  let banco = 'Pix / Conta';
  if (norm.includes('nubank') || norm.includes('nu pagamentos')) banco = 'Nubank';
  else if (norm.includes('itaú') || norm.includes('itau')) banco = 'Itau';
  else if (norm.includes('c6')) banco = 'C6Bank';
  else if (norm.includes('inter')) banco = 'Inter';
  else if (norm.includes('caixa')) banco = 'Caixa';
  else if (norm.includes('mercado pago')) banco = 'Mercado Pago';

  return {
    descricao,
    valor,
    dataISO,
    tipo: isObra
      ? 'Juros de Obra'
      : isImovel
        ? 'Parcela Imóvel'
        : isCartao
          ? 'Avulso'
          : isBoleto
            ? 'Conta Fixa'
            : 'Pix / Débito',
    categoria: isObra || isImovel ? 'Imóvel / Obra' : 'Geral',
    banco,
    status: isCartao ? 'Pendente' : 'Pago'
  };
}

function extrairTextoSimplesPDF(base64) {
  try {
    const raw = Buffer.from(base64, 'base64').toString('latin1');
    const matches = raw.match(/\(([^()]{2,120})\)/g) || [];
    return matches
      .map((m) => m.slice(1, -1).replace(/\\([()\\])/g, '$1'))
      .filter((t) => /[A-Za-z0-9]/.test(t))
      .join('\n')
      .slice(0, 8000);
  } catch (_) {
    return '';
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { base64, mimeType, fileName, textoExtra } = body || {};

    // 1. Se houver GEMINI_API_KEY configurada no Cloudflare Workers, usa Gemini 2.5 Flash Multimodal
    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey && (base64 || textoExtra)) {
      const parts = [
        {
          text:
            'Extraia os dados financeiros deste comprovante/fatura brasileiro (Pix, Boleto ou Cartão). ' +
            'Responda APENAS um JSON válido sem markdown no formato: ' +
            '{"descricao":"Nome ou Razão Social do recebedor/estabelecimento","valor":123.45,"dataISO":"YYYY-MM-DD","tipo":"Pix / Débito|Avulso|Conta Fixa|Parcela Imóvel|Juros de Obra","categoria":"Fastfood|Alimentação|Transporte|Supermercado|Imóvel / Obra|Saúde|Assinaturas|Compras & Lazer|Geral","banco":"Nubank|Itau|Inter|C6Bank|Caixa|Mercado Pago|Pix / Conta","status":"Pago|Pendente"}.'
        }
      ];
      if (textoExtra) parts.push({ text: String(textoExtra) });
      if (base64 && mimeType) {
        parts.push({ inline_data: { mime_type: mimeType, data: base64 } });
      }

      const gRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts }] })
        }
      );

      if (gRes.ok) {
        const gJson = await gRes.json();
        const rawOut = gJson?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const cleaned = rawOut.replace(/```json|```/gi, '').trim();
        const parsed = JSON.parse(cleaned);
        if (parsed && typeof parsed === 'object') {
          return NextResponse.json({ success: true, motor: 'gemini', dados: parsed });
        }
      }
    }

    // 2. Se for imagem e sem Gemini Key, tenta OCR.space (API pública para leitura de prints)
    if (base64 && mimeType && mimeType.startsWith('image/')) {
      try {
        const form = new URLSearchParams();
        form.append('base64Image', `data:${mimeType};base64,${base64}`);
        form.append('language', 'por');
        form.append('isOverlayRequired', 'false');
        form.append('OCREngine', '2');

        const ocrRes = await fetch('https://api.ocr.space/parse/image', {
          method: 'POST',
          headers: {
            apikey: process.env.OCR_SPACE_API_KEY || 'helloworld',
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: form.toString()
        });

        if (ocrRes.ok) {
          const ocrJson = await ocrRes.json();
          const textoOcr = (ocrJson?.ParsedResults || [])
            .map((r) => r.ParsedText || '')
            .join('\n')
            .trim();
          if (textoOcr) {
            const dados = parseTextoComprovante(`${textoOcr}\n${textoExtra || ''}`);
            return NextResponse.json({
              success: true,
              motor: 'ocr',
              textoExtraido: textoOcr,
              dados
            });
          }
        }
      } catch (_) {}
    }

    // 3. Se for PDF ou texto colado
    let textoFinal = String(textoExtra || '');
    if (base64 && (mimeType === 'application/pdf' || String(fileName || '').toLowerCase().endsWith('.pdf'))) {
      textoFinal = `${extrairTextoSimplesPDF(base64)}\n${textoFinal}`.trim();
    }

    if (textoFinal) {
      const dados = parseTextoComprovante(textoFinal);
      return NextResponse.json({ success: true, motor: 'parser_local', textoExtraido: textoFinal, dados });
    }

    return NextResponse.json({
      success: false,
      message: 'Não foi possível ler o arquivo automaticamente. Cole o texto do comprovante ou ajuste os campos manualmente.'
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: 'Erro ao processar comprovante.', details: error.message },
      { status: 500 }
    );
  }
}
