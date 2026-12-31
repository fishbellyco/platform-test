export interface StudioProps {
  templateId: string;
  productName: string;
  /** Set when running inside a brand's iframe. */
  brandId?: string;
  parentOrigin?: string;
}

/** Tells the brand's page which design was approved, when we are inside its iframe. */
export function announceApproval(parentOrigin: string | undefined, designId: string, previewUrl: string): void {
  if (!parentOrigin || window.parent === window) return;
  window.parent.postMessage({ type: "fishbelly:design-approved", designId, previewUrl }, parentOrigin);
}
