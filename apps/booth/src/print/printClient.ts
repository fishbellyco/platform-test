// Sends the flattened card to the configured printer. Success is only reported when
// the printing integration confirms it: the local print service (CUPS job completed)
// or a person confirming that the card came out (system-dialog and export fallbacks).

import type { Settings } from "../config/settings";
import type { ExportResult } from "../studio/exportCard";
import { downloadBlob } from "../studio/exportCard";

export type PrintOutcome = "printed" | "needs-confirmation" | "simulated";

export interface PrintRequest {
  printer: Settings["printer"];
  card: { widthMm: number; heightMm: number; bleedMm: number };
  jobKey: string;
  attempt: number;
  image: ExportResult;
  simulate?: "fail" | "succeed" | null;
  onStatus: (s: "submitting" | "printing", jobId?: string) => void;
  signal?: AbortSignal;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class PrintError extends Error {}

export async function runPrint(req: PrintRequest): Promise<PrintOutcome> {
  const { printer } = req;
  if (req.simulate === "fail") {
    req.onStatus("submitting");
    await sleep(1200);
    throw new PrintError("Simulated printer failure (development mode)");
  }
  if (req.simulate === "succeed") {
    req.onStatus("printing", "SIMULATED");
    await sleep(2500);
    return "simulated";
  }
  if (printer.mode === "service") return printViaService(req);
  if (printer.mode === "browser") return printViaDialog(req);
  downloadBlob(req.image.blob, `${req.jobKey}.${req.image.mime === "image/png" ? "png" : "jpg"}`);
  return "needs-confirmation";
}

async function printViaService(req: PrintRequest): Promise<PrintOutcome> {
  const base = req.printer.serviceUrl.replace(/\/$/, "");
  req.onStatus("submitting");
  let res: Response;
  try {
    res = await fetch(`${base}/api/print`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: req.signal,
      body: JSON.stringify({
        jobKey: req.jobKey,
        attempt: req.attempt,
        image: req.image.dataUrl,
        printer: req.printer.printerName || undefined,
        media: req.printer.media || undefined,
        widthMm: req.card.widthMm + req.card.bleedMm * 2,
        heightMm: req.card.heightMm + req.card.bleedMm * 2,
      }),
    });
  } catch {
    throw new PrintError("The print service isn't answering");
  }
  const body = (await res.json().catch(() => ({}))) as { jobId?: string; error?: string; status?: string };
  if (res.status === 409 && body.status === "completed") return "printed"; // already printed: never print twice
  if (!res.ok && res.status !== 409) throw new PrintError(body.error ?? `Print service error ${res.status}`);
  const jobId = body.jobId!;
  req.onStatus("printing", jobId);
  const deadline = Date.now() + req.printer.jobTimeoutSec * 1000;
  while (Date.now() < deadline) {
    await sleep(1500);
    if (req.signal?.aborted) throw new PrintError("Cancelled");
    const r = await fetch(`${base}/api/jobs/${encodeURIComponent(jobId)}`).catch(() => null);
    if (!r) continue;
    const j = (await r.json().catch(() => ({}))) as { status?: string; error?: string };
    if (j.status === "completed") return "printed";
    if (j.status === "failed") throw new PrintError(j.error ?? "The printer reported a problem");
  }
  throw new PrintError("The printer didn't confirm the job in time");
}

/** System print dialog fallback. The browser can't tell us whether paper came out, so a person confirms. */
async function printViaDialog(req: PrintRequest): Promise<PrintOutcome> {
  req.onStatus("submitting");
  const w = req.card.widthMm + req.card.bleedMm * 2;
  const h = req.card.heightMm + req.card.bleedMm * 2;
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(`<!doctype html><html><head><style>
    @page { size: ${w}mm ${h}mm; margin: 0 }
    html,body { margin:0; padding:0 }
    img { width:${w}mm; height:${h}mm; display:block }
  </style></head><body><img src="${req.image.dataUrl}"></body></html>`);
  doc.close();
  await new Promise<void>((res) => {
    const img = doc.querySelector("img")!;
    if (img.complete) res();
    else img.onload = () => res();
  });
  req.onStatus("printing");
  await new Promise<void>((res) => {
    const win = frame.contentWindow!;
    win.addEventListener("afterprint", () => res(), { once: true });
    win.focus();
    win.print();
    setTimeout(res, 60_000);
  });
  frame.remove();
  return "needs-confirmation";
}

export async function fetchPrinters(serviceUrl: string): Promise<{ printers: string[]; default?: string }> {
  const r = await fetch(`${serviceUrl.replace(/\/$/, "")}/api/printers`);
  if (!r.ok) throw new Error(`Print service error ${r.status}`);
  return r.json();
}
