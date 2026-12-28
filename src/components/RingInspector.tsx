import { useEffect, useMemo, useState } from "react";
import { COUNTRY_IDLE_PRESETS, countryIdlePreset } from "../data/countries";
import { RING_SLOT_META, RING_SLOTS, type RingManifest, type RingSlot } from "../data/rings";
import {
  DEFAULT_IDLE_BRIGHTNESS,
  cloneLayout,
  hexToRgb,
  layoutForPack,
  packHasIdleColours,
  rgbToCss,
  withIdleColours,
} from "../lib/idle";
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
  type Rgb,
} from "../lib/ringpack";
import { IdleSwitch } from "./IdleSwitch";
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
  const [idleOn, setIdleOn] = useState(false);
  const [idleBrightness, setIdleBrightness] = useState(DEFAULT_IDLE_BRIGHTNESS);
  const [idleLayout, setIdleLayout] = useState<Rgb[] | null>(null);
  const [library, setLibrary] = useState<RingManifest["packs"]>([]);
  const [presetId, setPresetId] = useState("");

  useEffect(() => {
    fetch("/ringpacks.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: RingManifest | null) => {
        if (data?.packs) setLibrary(data.packs);
      })
      .catch(() => undefined);
  }, []);

  const applyLoaded = (next: ParsedRingPack, nextPreset = "") => {
    const idle = packHasIdleColours(next);
    setParsed(next);
    setDraft(clonePack(next));
    setHue(0);
    setBrightness(1);
    setIdleOn(idle);
    setIdleBrightness(DEFAULT_IDLE_BRIGHTNESS);
    setIdleLayout(layoutForPack(next, nextPreset || undefined));
    setPresetId(nextPreset);
    const first = idle ? "idle" : (next.uses.find((u) => u.slot === "listen")?.slot ?? next.uses[0]?.slot ?? "listen");
    if ((RING_SLOTS as readonly string[]).includes(first)) setSlot(first as RingSlot);
  };

  const inspect = async (file: File) => {
    setError("");
    setParsed(null);
    setDraft(null);
    try {
      applyLoaded(parseRingPack(await file.text()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that file");
    }
  };

  const loadLibraryPack = async (id: string) => {
    const card = library.find((item) => item.id === id);
    if (!card) return;
    setError("");
    try {
      const text = await (await fetch(card.download)).text();
      applyLoaded(parseRingPack(text), countryIdlePreset(id) ? id : "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load that pack");
    }
  };

  const working = useMemo(() => {
    if (!draft) return null;
    const layout = idleLayout ?? layoutForPack(draft, presetId || undefined);
    return withIdleColours(draft, idleOn, layout, idleBrightness);
  }, [draft, idleOn, idleLayout, idleBrightness, presetId]);

  const preview = useMemo(() => {
    if (!working) return null;
    return recolourPack(working, hue, brightness);
  }, [working, hue, brightness]);

  const design = preview ? designForSlot(preview, slot) : null;

  const toggleSlot = (id: string, on: boolean) => {
    if (!draft) return;
    if (id === "idle") {
      setIdleOn(on);
      if (on) setSlot("idle");
      return;
    }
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

  const setIdleColour = (index: number, value: string) => {
    setIdleLayout((current) => {
      const next = cloneLayout(current ?? layoutForPack(draft ?? { name: "", author: "", about: "", shot: "halo", designs: [], uses: [] }, presetId || undefined));
      next[index] = hexToRgb(value);
      return next;
    });
    setIdleOn(true);
    setSlot("idle");
  };

  const applyCountryPreset = (id: string) => {
    const preset = countryIdlePreset(id);
    setPresetId(id);
    if (!preset) return;
    setIdleLayout(cloneLayout(preset.layout));
    setIdleOn(true);
    setSlot("idle");
  };

  return (
    <section className="wrap section" id="ring-inspect">
      <h2>.ringpack Inspector</h2>
      <p className="sub">
        Drop any .ringpack to preview every animation, shift hue or brightness, toggle slot assignments, and export a
        valid pack. Use the Not in use switch to add or remove standby colours, including country flag presets.
      </p>
      <p className="trust-note" role="note">
        Processed locally in your browser — nothing is uploaded to a server.
      </p>
      <div className="toolbar" style={{ marginBottom: 16 }}>
        <label className="help" htmlFor="ring-library-pack">
          Start from a library pack
        </label>
        <select
          id="ring-library-pack"
          className="select"
          value=""
          onChange={(e) => {
            if (e.target.value) void loadLibraryPack(e.target.value);
          }}
        >
          <option value="">Choose a pack…</option>
          {library.map((pack) => (
            <option key={pack.id} value={pack.id}>
              {pack.flag ? `${pack.flag} ` : ""}
              {pack.name}
            </option>
          ))}
        </select>
      </div>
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
      {parsed && draft && preview && working ? (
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
            <IdleSwitch
              id="builder-idle-switch"
              checked={idleOn}
              onChange={(next) => {
                setIdleOn(next);
                if (next) setSlot("idle");
              }}
              hint="Adds a dim standby design to this pack. Off leaves Not in use dark, as stock firmware does."
            />
            <label className="help" htmlFor="idle-country-preset">
              Country preset
            </label>
            <select
              id="idle-country-preset"
              className="select"
              style={{ width: "100%", margin: "6px 0 12px" }}
              value={presetId}
              onChange={(e) => applyCountryPreset(e.target.value)}
            >
              <option value="">Keep current colours</option>
              {COUNTRY_IDLE_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.flag} {preset.name}
                </option>
              ))}
            </select>
            <label className="help" htmlFor="idle-bri">
              Not in use brightness ({Math.round(idleBrightness * 100)}%)
            </label>
            <input
              id="idle-bri"
              className="slider"
              type="range"
              min={8}
              max={70}
              value={Math.round(idleBrightness * 100)}
              onChange={(e) => {
                setIdleBrightness(Number(e.target.value) / 100);
                setIdleOn(true);
                setSlot("idle");
              }}
            />
            <div className="led-swatches" role="group" aria-label="Not in use LED colours">
              {(idleLayout ?? layoutForPack(draft, presetId || undefined)).map((colour, index) => (
                <label key={index} className="led-swatch">
                  <span>LED {index + 1}</span>
                  <input
                    type="color"
                    value={rgbToCss(colour)}
                    onChange={(e) => setIdleColour(index, e.target.value)}
                    aria-label={`Not in use colour for LED ${index + 1}`}
                  />
                </label>
              ))}
            </div>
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
              {working.uses.map((use) => {
                const on = use.index > 0;
                return (
                  <label key={use.slot} className="help slot-toggle">
                    <input type="checkbox" checked={on} onChange={(e) => toggleSlot(use.slot, e.target.checked)} />
                    {RING_SLOT_META[use.slot as RingSlot]?.label ?? use.slot}
                    <span>{on ? `design ${use.index}` : "stock"}</span>
                  </label>
                );
              })}
              {!working.uses.some((use) => use.slot === "idle") ? (
                <label className="help slot-toggle">
                  <input type="checkbox" checked={idleOn} onChange={(e) => toggleSlot("idle", e.target.checked)} />
                  {RING_SLOT_META.idle.label}
                  <span>{idleOn ? "standby colours" : "stock"}</span>
                </label>
              ) : null}
            </div>
            <div className="hero-actions">
              <button
                className="btn primary"
                onClick={() => {
                  const exported = recolourPack(working, hue, brightness);
                  downloadText(formatRingPack(exported), `${ringSlug(exported.name)}.ringpack`);
                }}
              >
                Export .ringpack
              </button>
              <button
                className="btn"
                onClick={() => {
                  applyLoaded(parsed, presetId);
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
