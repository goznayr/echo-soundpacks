import { useMemo, useState } from "react";
import { RING_SLOT_META, RING_SLOTS, type RingSlot } from "../data/rings";
import {
  clonePack,
  designForSlot,
  downloadText,
  formatRingPack,
  parseRingPack,
  recolourPack,
  ringSlug,
  type ParsedRingPack,
  type RingPack,
} from "../lib/ringpack";
import { RingPreview } from "./RingPreview";

export function RingInspector() {
  const [over, setOver] = useState(false);
  const [parsed, setParsed] = useState<ParsedRingPack | null>(null);
  const [draft, setDraft] = useState<RingPack | null>(null);
  const [error, setError] = useState("");
  const [hue, setHue] = useState(0);
  const [brightness, setBrightness] = useState(1);
  const [slot, setSlot] = useState<RingSlot>("listen");
  const [view, setView] = useState<"ring" | "band">("ring");

  const inspect = async (file: File) => {
    setError("");
    setParsed(null);
    setDraft(null);
    setHue(0);
    setBrightness(1);
    try {
      const next = parseRingPack(await file.text());
      setParsed(next);
      setDraft(clonePack(next));
      const first = next.uses.find((u) => u.slot === "listen")?.slot ?? next.uses[0]?.slot ?? "listen";
      if ((RING_SLOTS as readonly string[]).includes(first)) setSlot(first as RingSlot);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that file");
    }
  };

  const preview = useMemo(() => {
    if (!draft) return null;
    return recolourPack(draft, hue, brightness);
  }, [draft, hue, brightness]);

  const design = preview ? designForSlot(preview, slot) : null;

  const toggleSlot = (id: string, on: boolean) => {
    if (!draft) return;
    setDraft({
      ...draft,
      uses: draft.uses.map((use) => {
        if (use.slot !== id) return use;
        if (!on) return { ...use, index: 0 };
        const original = parsed?.uses.find((item) => item.slot === id)?.index || 1;
        return { ...use, index: original };
      }),
    });
  };

  return (
    <section className="wrap section" id="ring-inspect">
      <h2>.ringpack Inspector</h2>
      <p className="sub">
        Drop any .ringpack to preview every animation, shift hue or brightness, toggle slot assignments, and export a
        valid pack.
      </p>
      <p className="trust-note" role="note">
        Processed locally in your browser — nothing is uploaded to a server.
      </p>
      <label
        className={`drop ${over ? "over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const file = e.dataTransfer.files[0];
          if (file) void inspect(file);
        }}
      >
        Drop a .ringpack file, or click to choose one
        <input
          className="sr"
          type="file"
          accept=".ringpack,.txt,text/plain"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void inspect(file);
          }}
        />
      </label>
      {error ? <p className="bad">{error}</p> : null}
      {parsed && draft && preview ? (
        <div className="inspector-grid">
          <div className="panel ring-inspect-stage">
            <RingPreview
              design={design}
              view={view}
              size={220}
              talker={slot === "listen" || slot === "end"}
              label={`${preview.name} ${RING_SLOT_META[slot].label}`}
            />
            <div className="seg" role="group" aria-label="Preview device">
              <button className={view === "ring" ? "on" : ""} onClick={() => setView("ring")}>
                Ring
              </button>
              <button className={view === "band" ? "on" : ""} onClick={() => setView("band")}>
                Echo Show Band
              </button>
            </div>
            <div className="slot-pills">
              {RING_SLOTS.map((id) => (
                <button key={id} className={`tag ${slot === id ? "on" : ""}`} onClick={() => setSlot(id)}>
                  {RING_SLOT_META[id].label}
                </button>
              ))}
            </div>
          </div>
          <div className="panel">
            <h3 style={{ marginTop: 0 }}>{preview.name}</h3>
            <p className={parsed.issues.length ? "help" : "ok"}>
              {parsed.issues.length ? "Readable pack with notes" : "Looks like a valid ring pack"}
            </p>
            {parsed.issues.length ? (
              <ul className="issues">
                {parsed.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            ) : null}
            <p className="help">
              {preview.designs.length} designs · {preview.uses.length} slot assignments
              {preview.author ? ` · ${preview.author}` : ""}
            </p>
            <label className="help" htmlFor="ring-hue">
              Hue shift ({hue}°)
            </label>
            <input
              id="ring-hue"
              className="slider"
              type="range"
              min={-180}
              max={180}
              value={hue}
              onChange={(e) => setHue(Number(e.target.value))}
            />
            <label className="help" htmlFor="ring-bri">
              Brightness ({Math.round(brightness * 100)}%)
            </label>
            <input
              id="ring-bri"
              className="slider"
              type="range"
              min={20}
              max={140}
              value={Math.round(brightness * 100)}
              onChange={(e) => setBrightness(Number(e.target.value) / 100)}
            />
            <div className="slot-toggles">
              {draft.uses.map((use) => {
                const on = use.index > 0;
                return (
                  <label key={use.slot} className="help slot-toggle">
                    <input type="checkbox" checked={on} onChange={(e) => toggleSlot(use.slot, e.target.checked)} />
                    {RING_SLOT_META[use.slot as RingSlot]?.label ?? use.slot}
                    <span>{on ? `design ${use.index}` : "stock"}</span>
                  </label>
                );
              })}
            </div>
            <div className="hero-actions">
              <button
                className="btn primary"
                onClick={() => {
                  const exported = recolourPack(draft, hue, brightness);
                  downloadText(formatRingPack(exported), `${ringSlug(exported.name)}.ringpack`);
                }}
              >
                Export .ringpack
              </button>
              <button
                className="btn"
                onClick={() => {
                  setHue(0);
                  setBrightness(1);
                  setDraft(clonePack(parsed));
                }}
              >
                Reset edits
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
