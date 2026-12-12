// Vercel Serverless Function — proxy dla Gemini API
// Klucze API są TYLKO tutaj na serwerze, niewidoczne dla przeglądarki

const GEMINI_MODEL = "gemini-2.5-flash";

// Zwiększ limit body do 50MB dla obsługi wideo
export const config = {
  api: {
    bodyParser: {
      sizeLimit: "50mb",
    },
  },
};

// Pobierz klucz na podstawie indeksu z requestu
// W serverless każde wywołanie to nowa instancja — globalny licznik nie działa
// Frontend wysyła kluczIdx żeby rotacja była deterministyczna
function pobierzKlucz(kluczIdx = 0) {
  const klucze = [
    process.env.REACT_APP_GEMINI_API_KEY,
    process.env.REACT_APP_GEMINI_API_KEY_2,
    process.env.REACT_APP_GEMINI_API_KEY_3,
    process.env.REACT_APP_GEMINI_API_KEY_4,
    process.env.REACT_APP_GEMINI_API_KEY_5,
  ].filter(Boolean);

  if (klucze.length === 0) return null;
  return klucze[kluczIdx % klucze.length];
}

export default async function handler(req, res) {
  // CORS — tylko nasza domena
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { prompt, base64, mimeType, fileUri, kluczIdx = 0, tryb } = req.body;

    if (!prompt) {
      return res.status(400).json({ error: "Brak wymaganych pól: prompt" });
    }

    // Tryb tekstowy — bez obrazka/wideo (np. generator ogłoszeń)
    const trybTekstowy = !base64 && !fileUri;

    const klucz = pobierzKlucz(kluczIdx);
    if (!klucz) {
      return res.status(500).json({ error: "🔑 Brak klucza API na serwerze" });
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${klucz}`;

    // Buduj parts — sam tekst lub tekst + media
    const parts = trybTekstowy
      ? [{ text: prompt }]
      : [
          { text: prompt },
          fileUri
            ? { file_data: { mime_type: mimeType || "video/mp4", file_uri: fileUri } }
            : { inline_data: { mime_type: mimeType, data: base64 } }
        ];

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts
        }],
        generationConfig: tryb==="war-roast" && trybTekstowy
          ? { temperature: 0.9, maxOutputTokens: 2048, thinkingConfig: { thinkingBudget: 0 } }
          : { temperature: 0, maxOutputTokens: 8192 }
      })
    });

    if (!response.ok) {
      const err = await response.text();
      // Do not log prompts, images, nicknames, API keys or upstream response bodies.
      if(tryb==="gangi-ocr")console.warn("GANGI OCR upstream HTTP "+response.status);
      // Przekaż status błędu żeby frontend mógł obsłużyć rate limit
      return res.status(response.status).json({ error: err, ...(tryb==="gangi-ocr"?{source:"gemini"}:{}) });
    }

    const data = await response.json();
    return res.status(200).json(data);

  } catch (e) {
    if(req.body?.tryb==="gangi-ocr"){
      console.warn("GANGI OCR proxy exception");
      return res.status(500).json({error:"Błąd komunikacji OCR",source:"proxy"});
    }
    return res.status(500).json({ error: e.message });
  }
}
