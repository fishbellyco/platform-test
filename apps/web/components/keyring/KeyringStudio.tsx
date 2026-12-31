"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { CHARMS, enforceConstraints, FLAVOUR_BY_ID, FLAVOURS, getTemplate, type DesignVersion } from "@fishbelly/core";
import { postJson } from "@/lib/api";
import { announceApproval, type StudioProps } from "../studioProps";
import type { KeyringChoice, KeyringScene } from "./scene";
import styles from "./keyring.module.css";

/** Pick a can, add a name, add a charm. The keyring builds up in 3D as you go. */
export function KeyringStudio({ templateId, brandId, parentOrigin }: StudioProps) {
  const template = getTemplate(templateId)!;
  const textRule = template.options?.text;
  const maxLength = textRule?.kind === "text" ? textRule.maxLength : 0;

  const [flavour, setFlavour] = useState("");
  const [typed, setTyped] = useState("");
  const [charm, setCharm] = useState("");
  const [dropped, setDropped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [designId, setDesignId] = useState<string | null>(null);

  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<KeyringScene | null>(null);
  const [no3d, setNo3d] = useState(false);

  // The same rules the server applies, so the preview never shows something we'd refuse to print.
  const choice = useMemo<KeyringChoice>(() => {
    const options = enforceConstraints({ options: { flavour, text: typed, charm } }, template).spec.options ?? {};
    return { flavour: options.flavour ?? "", text: options.text ?? "", charm: options.charm ?? "" };
  }, [flavour, typed, charm, template]);
  const latest = useRef(choice);

  useEffect(() => {
    let gone = false;
    import("./scene")
      .then(({ KeyringScene }) => {
        if (gone || !stage.current) return;
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        scene.current = new KeyringScene(stage.current, calm, setError);
        scene.current.update(latest.current);
      })
      .catch(() => setNo3d(true));
    return () => {
      gone = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    latest.current = choice;
    scene.current?.update(choice);
  }, [choice]);

  function onType(raw: string) {
    if (textRule?.kind !== "text") return;
    const cased = [...raw.toUpperCase().normalize("NFC")];
    const usable = cased.filter(textRule.allows);
    setDropped(usable.length < cased.length);
    setTyped([...usable.join("").replace(/ {2,}/g, " ").trimStart()].slice(0, maxLength).join(""));
    scene.current?.look("side");
  }

  async function onApprove() {
    if (!choice.flavour || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { session } = await postJson<{ session: { id: string } }>("/api/sessions", { templateId, brandId: brandId ?? null });
      const { version } = await postJson<{ version: DesignVersion }>(`/api/sessions/${session.id}/options`, { options: choice });
      const approved = await postJson<{ designId: string }>(`/api/sessions/${session.id}/approve`, { versionId: version.id });
      setDesignId(approved.designId);
      scene.current?.look("front");
      announceApproval(parentOrigin, approved.designId, version.previewUrl);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const picked = FLAVOUR_BY_ID.get(choice.flavour);
  const charmName = CHARMS.find((c) => c.id === choice.charm)?.name;
  const locked = busy || designId !== null;

  return (
    <div className={styles.studio} style={{ "--flavour": picked?.accent ?? "#a4a7ac" } as CSSProperties}>
      <div className={styles.stage}>
        <div ref={stage} className={styles.canvas} />
        {no3d ? (
          <p className={styles.hint}>This browser can&rsquo;t show the 3D preview. You can still make your keyring.</p>
        ) : (
          <p className={styles.hint}>{picked ? "Drag to turn it round" : "Pick a can to start"}</p>
        )}
      </div>

      <div className={styles.label}>
        <div className={styles.stripe} aria-hidden="true" />
        <div className={styles.panel}>
          {designId ? (
            <section className={styles.done} aria-live="polite">
              <h1>
                Yours:
                <br />
                {picked?.name}
              </h1>
              <p>{[choice.text && `“${choice.text}”`, charmName ?? "No charm"].filter(Boolean).join(", ")}</p>
              <p>Your design is saved. We check every keyring before it&rsquo;s printed.</p>
              <p className={styles.reference}>{designId}</p>
              <button type="button" className={styles.secondary} onClick={() => setDesignId(null)}>
                Make another
              </button>
            </section>
          ) : (
            <>
              <h1>Make your keyring</h1>
              <p className={styles.intro}>A tiny MOTH can that opens the big ones.</p>

              <fieldset disabled={locked} className={styles.flavours}>
                <legend>Can</legend>
                {FLAVOURS.map((f) => (
                  <label key={f.id} style={{ "--swatch": f.accent } as CSSProperties}>
                    <input
                      type="radio"
                      name="flavour"
                      checked={flavour === f.id}
                      onChange={() => {
                        setFlavour(f.id);
                        scene.current?.look("front");
                      }}
                    />
                    <span>{f.name}</span>
                  </label>
                ))}
              </fieldset>

              <fieldset disabled={locked} className={styles.text}>
                <legend>
                  <label htmlFor="keyring-text">Text on the side</label>
                </legend>
                <div>
                  <input
                    id="keyring-text"
                    value={typed}
                    onChange={(e) => onType(e.target.value)}
                    onFocus={() => picked && scene.current?.look("side")}
                    placeholder="Your name"
                    autoComplete="off"
                    spellCheck={false}
                    aria-describedby="keyring-text-help"
                  />
                  <output>
                    {[...typed].length}/{maxLength}
                  </output>
                </div>
                <p id="keyring-text-help" role="status">
                  {dropped ? "We can’t print that character. Letters, numbers and & . ’ - ! ? + # work." : ""}
                </p>
              </fieldset>

              <fieldset disabled={locked} className={styles.charms}>
                <legend>Charm</legend>
                <div>
                  {CHARMS.map((c) => (
                    <label key={c.id}>
                      <input
                        type="radio"
                        name="charm"
                        checked={charm === c.id}
                        onChange={() => {
                          setCharm(c.id);
                          scene.current?.look("front");
                        }}
                      />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/keyring/charms/${c.id}.webp`} alt="" width={96} height={96} />
                      <span>{c.name}</span>
                    </label>
                  ))}
                </div>
                <label className={styles.none}>
                  <input type="radio" name="charm" checked={charm === ""} onChange={() => setCharm("")} />
                  <span>No charm</span>
                </label>
              </fieldset>

              <div className={styles.finish}>
                {error && (
                  <p role="alert" className={styles.error}>
                    {error}
                  </p>
                )}
                <button type="button" className={styles.primary} onClick={onApprove} disabled={!choice.flavour || locked}>
                  {busy ? "Saving your design…" : "Make this keyring"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
