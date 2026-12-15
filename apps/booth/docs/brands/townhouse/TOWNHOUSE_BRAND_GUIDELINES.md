# Townhouse × Fishbelly
## Digital brand guidelines — nail photo booth
**Version 1.0 · 15 December 2026 · Proposed partner concept, not official Townhouse guidelines**

### 1. Purpose and evidence
This document is the offline design source of truth for rebranding the existing Fishbelly nail photo booth. Claude Code must not need internet access. Preserve the working application; change the theme, visual assets and customer-facing copy only.

Public source: https://townhouse.co.uk/ (UK homepage, reviewed 15 December 2026). Townhouse describes its offering as luxury nail care, emphasising treatment quality, hygiene, considered design and attentive service. Its public copy uses short, confident editorial headings such as “Performance, perfected.” and “Founded to raise the standard.” It uses the Townhouse wordmark. The website's exact CSS colours, font files and visual layout could not be verified from the accessible text. All numeric design tokens and frame concepts below are proposed implementation defaults, not extracted or approved brand specifications.

### 2. Brand hierarchy
Townhouse is the customer-facing brand. Fishbelly is the technology partner. Proposed activation title: **The Finishing Touch**. Use “Powered by Fishbelly” in small type on welcome and completion screens only. Remove legacy FISHBELLY ★ NAIL CLUB branding from customer screens and print templates, but preserve internal application identifiers.

Use the approved Townhouse wordmark, not a recreation in a similar font. The public homepage links to a light logo asset at https://townhouse.co.uk/cdn/shop/files/light-logo.png?v=1790677050&width=500 ; its image could not be retrieved or inspected. Obtain approved dark and light SVG/PNG assets and place them locally at `public/brands/townhouse/logo-dark.svg` and `logo-light.svg` (or configure the actual filenames). Until supplied, show a plain text placeholder labelled as such in development; never claim the placeholder is the official logo. Do not ship public branded output without approved assets and partner permission.

### 3. Proposed colour tokens
| Token | HEX | Usage |
|---|---|---|
| background | #F7F4EF | Main warm ivory canvas |
| surface | #FFFFFF | Panels and photo mats |
| ink | #242321 | Primary text and buttons |
| muted | #625D56 | Secondary text |
| line | #D8D0C6 | Borders and separators |
| sand | #E8DED2 | Secondary surfaces |
| accent | #742C3B | Burgundy accent, selected states |
| blush | #E8C9C8 | Optional frame colour |
| olive | #59654D | Positive capture feedback |
| error | #A32938 | Errors and urgent warnings |

Use ink on ivory and white on ink for primary actions. Keep decorative colours in the artwork, not across the navigation. Verify WCAG AA contrast for actual text/background combinations (4.5:1 normal text, 3:1 large text); do not rely on colour alone for feedback.

### 4. Typography and layout
Proposed offline fallbacks: Georgia, 'Times New Roman', serif for editorial headlines; Arial, Helvetica, sans-serif for UI and body. Replace with licensed official fonts if supplied. Do not download fonts at runtime. Headings 48–64px desktop kiosk, subheadings 24–32px, body 18–22px, labels 16–18px. Sentence case, normal weight, restrained tracking. Buttons 18px medium weight. User text editor offers exactly two font families, serif and sans-serif, with existing 15-character limit per text element.

Use an 8px spacing system; 48px outer padding on a 1280×800 reference screen, 24px gutters, 8px panel radius, minimal shadows. Primary buttons dark with white text, secondary buttons outlined. Minimum touch target 48×48px; visible keyboard focus. Use a consistent header with logo, back action where appropriate and progress cue. No scrolling on pose selection; scale grid for actual kiosk resolution. Respect reduced-motion settings. Keep photography dominant; avoid excessive gradients, confetti, pill-shaped cards and generic dashboard chrome.

### 5. Photography and pose references
Use the existing eight reference images and matching calibrated overlays. Crop out legacy branding and captions only if this does not alter the camera alignment; keep the capture coordinate system unchanged. Prefer clean studio photography, natural skin texture, varied skin tones, neutral backgrounds and visible nail surfaces. Do not replace calibrated assets with AI-generated hand images without retesting.

One hand: The Main Character; Close Up; Show Off; Soft Launch.
Two hands: Cross My Heart; Double Take; Better Together; Hold Me.
Display exactly four options in a 2×2 grid per mode. Keep existing detection, pose matching, mirroring and manual fallback.

### 6. Screen-by-screen copy and art direction
| Screen | Heading | Action / treatment |
|---|---|---|
| Welcome | The Finishing Touch | Your manicure. Your moment. / Capture your set; logo, editorial card examples |
| Hand mode | One hand or two? | Two large photographic choices |
| Pose | What's your angle? | Four images with names below |
| Camera | Match your hands to the outline. | Large preview, dotted overlay, clear positioning status, 3-second countdown |
| Review | Picture perfect? | Love it / Take another |
| Last retake | One last shot. Make it yours. | Preserve existing warning and limit |
| Editor | Make it yours. | Frames / Stickers / Text; large live card, Finish design |
| 30-second warning | Time for the finishing touches. | Visible timer and nonblocking warning |
| Preview | A moment worth keeping. | Print my card; back to editor only if time remains |
| Printing | Making your moment permanent. | Quiet animation; real printer status |
| Completion | Until your next set. | One manicure. One memory. Yours to keep. |

Use concise, warm, confident copy. Avoid excessive exclamation marks, slang or claims about printing before confirmation. Error example: “We couldn't print your card. Your design is safe. Please ask a member of the team.”

### 7. Printable frame collection
Create 12 original frames. All must embed the official Townhouse logo in the actual exported artwork, not just in the surrounding UI. Each frame uses a locked logo layer, with approved light/dark variant, no distortion and adequate clear space. Reserve a protected logo zone so stickers and text cannot cover it. Default logo width 24–32% of card width and 4% card-width clear space as provisional design rules; official rules override these. Keep at least 2mm safety margin from trim, subject to printer calibration. Date and existing unique identifier may appear in the footer.

| Frame | Palette / composition |
|---|---|
| The Signature | Ivory, ink; simple photo mat, centred wordmark below |
| The Editorial | White, ink; asymmetric magazine-like margins |
| After Hours | Burgundy, ivory; dark border, light wordmark |
| The French | Cream, sand; thin contrasting border |
| On Film | Ink, ivory; restrained film edge markings |
| The Postcard | Sand, ink; generous lower caption area |
| Colour Theory | Blush, burgundy; editable colour blocks, fixed logo contrast |
| The Lookbook | White, ink; large image with narrow side margin |
| Cherry on Top | Burgundy, blush; small original cherry motifs |
| In Bloom | Ivory, olive; fine-line botanical corners |
| Liquid Chrome | Cool grey #D5D8DB, ink; metallic-inspired graphic, no foil promise |
| Collectors Edition | Ivory, burgundy; numbered footer, thin keyline |

Keep the existing card dimensions and printer configuration. Default only if none exists: portrait 54 × 85.6 mm, 638 × 1011 px at approximately 300 dpi; printer-specific bleed and trim take precedence. Use identical composition logic for preview and export. Use vector assets or high-resolution transparent PNGs. Frame switching must preserve customer stickers and text. No logo clipping, stretching or overlap. Keep the nail photo as the dominant element.

### 8. Creative studio assets
Use original or licensed stickers: fine-line stars, hearts, bows, cherries, botanical drawings, chrome-inspired shapes, abstract doodles, jewellery motifs and brush strokes. Provide a mixture of monochrome and colourful assets. Preserve free placement, rotation, resizing, deletion, duplication, layering and undo/redo. Customer expression should remain playful even though the surrounding interface is restrained. Keep the five-minute deadline and 30-second warning. Do not reset the deadline on navigation.

### 9. Implementation contract
Create a central partner theme module (adapt paths to existing architecture): `src/brands/townhouse.ts`, `public/brands/townhouse/frames/`, `public/brands/townhouse/stickers/`. Define logo paths, CSS tokens, fonts, copy, frame metadata, sticker assets and print branding. Use local assets only. Keep Fishbelly's existing theme available for future partners. Do not rewrite camera, detection, timers, editor, export, printer or privacy logic. Preserve existing four-retake limit (warning after three), three-second capture, session cleanup and printer error handling. No new external dependencies unless essential.

### 10. Acceptance checklist
- Every customer screen, modal, loading state and error uses the Townhouse theme.
- Exactly eight existing poses remain available across the two modes; overlays still align.
- Touch controls and all editing features work as before.
- Five-minute deadline and 30-second warning remain accurate.
- All 12 frames include the locked, correctly contrasted logo in preview AND exported image.
- Export matches preview, with no editor controls or crop errors.
- No legacy Fishbelly branding on printed cards; discreet attribution on welcome/completion.
- Camera, retakes, print failures and session reset pass regression tests.
- Application works without accessing the Townhouse website.
- Missing approved assets are reported explicitly; no invented official logo or font.

### 11. Outstanding approvals
Official logo variants, font names/licences, exact palette, clear-space rules and partner approval are outstanding. This is a proposed digital activation style guide, not a substitute for Townhouse's official brand manual. Obtain these before commercial deployment and replace provisional tokens centrally.


## Updated frame art direction (supersedes previous frame visuals)
Use FRAME_OVERVIEW.jpg or FRAME_REFERENCE_HORIZONTAL.png as the primary visual reference for the 12 new horizontal editorial frame concepts. Follow the reference's layout, paper textures, graphic typography and colour combinations. Recreate each as a separate transparent photo overlay; the pale photo openings in the reference are placeholders, not printable artwork. Preserve the existing card dimensions unless landscape output is explicitly enabled and supported by the printer. Use the approved Townhouse logo, not the illustrative wordmarks in the reference. Existing SVG frames and theme metadata are legacy implementation assets, not the new visual designs; update them to match the reference before release.


## Updated sticker collection — supersedes all previous sticker instructions
Use the 49 individual PNG assets in public/brands/townhouse/stickers and the updated theme.json. The old 36 SVG stickers have been removed. sticker-manifest.json provides categories: chic, playful and life-moments. Source sheets are retained in STICKER_REFERENCES for visual reference only; do not import them as stickers. Repeated logo, martini, sparkle, dog, Fresh Set, 10/10 and disco ball motifs have been consolidated. Distinct heart designs, flowers and star balloon remain intentional variants. The Townhouse wordmark is illustrative and must be replaced with approved artwork before launch. PNGs are extracted from the supplied raster sheets; inspect edges on dark and light backgrounds, especially the life-moments sheet which already contains imperfect alpha edges. Preserve existing frames, pose assets and all functionality.
