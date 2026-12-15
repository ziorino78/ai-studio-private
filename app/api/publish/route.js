import { createHash, timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
export const maxDuration = 30;

function sameSecret(a, b) {
  const left = createHash("sha256").update(String(a || "")).digest();
  const right = createHash("sha256").update(String(b || "")).digest();
  return timingSafeEqual(left, right);
}

export async function POST(request) {
  try {
    const expectedPassword = process.env.PUBLISH_PASSWORD;
    const token = process.env.GITHUB_TOKEN;
    if (!expectedPassword || !token) {
      return Response.json({ error: "Pubblicazione non configurata. Aggiungi GITHUB_TOKEN e PUBLISH_PASSWORD nelle variabili Vercel." }, { status: 503 });
    }
    const suppliedPassword = request.headers.get("x-publish-password") || "";
    if (!sameSecret(suppliedPassword, expectedPassword)) {
      return Response.json({ error: "Password di pubblicazione non corretta." }, { status: 401 });
    }

    const body = await request.json();
    const html = typeof body.html === "string" ? body.html : "";
    const projectName = typeof body.projectName === "string" ? body.projectName.slice(0, 80) : "Sito";
    if (!html.trim() || !/<html[\s>]/i.test(html)) {
      return Response.json({ error: "Non trovo un documento HTML valido da pubblicare." }, { status: 400 });
    }
    if (Buffer.byteLength(html, "utf8") > 1_500_000) {
      return Response.json({ error: "Il sito supera il limite di 1,5 MB per questa pubblicazione." }, { status: 413 });
    }

    const slugBase = projectName.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 36) || "sito";
    const slug = slugBase + "-" + Date.now().toString(36);
    const path = "public/sites/" + slug + "/index.html";
    const response = await fetch("https://api.github.com/repos/ziorino78/ai-studio-private/contents/" + path, {
      method: "PUT",
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: "Publish website: " + projectName.replace(/[\r\n]/g, " "),
        content: Buffer.from(html, "utf8").toString("base64"),
        branch: "main"
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const reason = result?.message || "GitHub non ha accettato il file.";
      return Response.json({ error: reason }, { status: response.status === 401 || response.status === 403 ? 502 : 500 });
    }

    const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://ai-studio-private.vercel.app").replace(/\/$/, "");
    return Response.json({
      ok: true,
      slug,
      url: baseUrl + "/sites/" + slug + "/",
      commit: result.commit?.sha || null,
      message: "Sito inviato a GitHub. Vercel avvierà automaticamente la pubblicazione."
    });
  } catch (error) {
    return Response.json({ error: error?.message || "Errore durante la pubblicazione." }, { status: 500 });
  }
}
