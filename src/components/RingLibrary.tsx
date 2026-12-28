import { useEffect, useMemo, useState } from "react";
import { isCountryPack } from "../data/countries";
import { CARD_STATES, RING_SLOT_META, type RingManifest, type RingPackCard, type RingSlot } from "../data/rings";
import { formatBytes } from "../data/sounds";
import { idleDownloadName, layoutForPack, withIdleColours } from "../lib/idle";
import { designForSlot, downloadText, formatRingPack, parseRingPack, type RingPack } from "../lib/ringpack";
import { IdleSwitch } from "./IdleSwitch";
import { RingPreview } from "./RingPreview";

type Loaded = RingPackCard & { pack: RingPack | null; error: string };

function tagLabel(tag: string): string {
  if (tag === "all") return "All";
  return tag
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function RingLibrary({ compact = false }: { compact?: boolean }) {
  const [manifest, setManifest] = useState<RingManifest | null>(null);
  const [loaded, setLoaded] = useState<Loaded[]>([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("all");
  const [countryIdle, setCountryIdle] = useState(false);

  useEffect(() => {
    fetch("/ringpacks.json")
      .then((r) => {
        if (!r.ok) throw new Error("Could not load the light ring library");
        return r.json();
      })
      .then(async (data: RingManifest) => {
        setManifest(data);
        const next: Loaded[] = [];
        for (const card of data.packs) {
          try {
            const text = await (await fetch(card.download)).text();
            next.push({ ...card, pack: parseRingPack(text), error: "" });
          } catch (err) {
            next.push({ ...card, pack: null, error: err instanceof Error ? err.message : "Could not read pack" });
          }
        }
        setLoaded(next);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const packs = loaded.length ? loaded : (manifest?.packs ?? []).map((card) => ({ ...card, pack: null, error: "" }));
  const tags = useMemo(() => {
    const unique = Array.from(new Set(packs.flatMap((p) => p.tags)));
    unique.sort((a, b) => {
      if (a === "countries") return -1;
      if (b === "countries") return 1;
      return a.localeCompare(b);
    });
    return ["all", ...unique];
  }, [packs]);
  const filtered = packs.filter((pack) => {
    const hay = `${pack.name} ${pack.country ?? ""} ${pack.description} ${pack.tags.join(" ")}`.toLowerCase();
    return hay.includes(query.toLowerCase()) && (tag === "all" || pack.tags.includes(tag));
  });
  const showCountryIdle = filtered.some((pack) => isCountryPack(pack.id, pack.tags));

  return (
    <section className="wrap section" id="rings">
      <h2>{compact ? "Light ring starter library" : "Light Ring Designs"}</h2>
      <p className="sub">
        {packs.length ? `${packs.length} original` : "Original"} .ringpack theme packs for echo-dot-assist, including a
        Countries collection of flag designs. Preview each state on a 12-LED Echo Dot ring or an Echo Show band, then
        download and import.
      </p>
      {error ? <p className="bad">{error}</p> : null}
      <div className="toolbar">
        <input
          className="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search light rings, tags, or vibes"
          aria-label="Search light ring packs"
        />
      </div>
      <div className="tags" style={{ marginBottom: 16 }}>
        {tags.map((item) => (
          <button key={item} className={`tag ${tag === item ? "on" : ""}`} onClick={() => setTag(item)}>
            {tagLabel(item)}
          </button>
        ))}
      </div>
      {showCountryIdle ? (
        <IdleSwitch
          id="country-idle-all"
          checked={countryIdle}
          onChange={setCountryIdle}
          hint="Turns flag standby colours on or off for every country pack. The same pack downloads either way."
        />
      ) : null}
      <div className="grid">
        {filtered.map((pack) => (
          <RingCard key={pack.id} pack={pack} idleOn={isCountryPack(pack.id, pack.tags) ? countryIdle : false} />
        ))}
      </div>
      {!filtered.length ? <p className="help">No light rings match that filter.</p> : null}

      {!compact ? (
        <>
          <div className="steps" style={{ marginTop: 28 }}>
            <div className="step">
              <b>01 · Download</b>
              <p>Pick a library pack. You get a .ringpack file with every design inside.</p>
            </div>
            <div className="step">
              <b>02 · Import</b>
              <p>
                On the Echo web UI go to <strong>Lights › Designs › Import</strong> and choose the file.
              </p>
            </div>
            <div className="step">
              <b>03 · Use</b>
              <p>
                Open the pack and press <strong>Use</strong>. Then Apply if the ring asks for it.
              </p>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}

function RingCard({ pack, idleOn }: { pack: Loaded; idleOn: boolean }) {
  const [slot, setSlot] = useState<RingSlot>("listen");
  const [view, setView] = useState<"ring" | "band">("ring");
  const [open, setOpen] = useState(false);
  const [cardIdle, setCardIdle] = useState(idleOn);
  const country = isCountryPack(pack.id, pack.tags);

  useEffect(() => {
    setCardIdle(idleOn);
  }, [idleOn]);

  const live = useMemo(() => {
    if (!pack.pack) return null;
    if (!country) return pack.pack;
    return withIdleColours(pack.pack, cardIdle, layoutForPack(pack.pack, pack.id));
  }, [pack.pack, pack.id, country, cardIdle]);

  const design = live ? designForSlot(live, slot) : null;
  const uses = live?.uses ?? pack.pack?.uses ?? [];

  const setIdle = (next: boolean) => {
    setCardIdle(next);
    if (next) setSlot("idle");
  };

  const downloadPack = () => {
    if (!live) return;
    if (!country || !cardIdle) return;
    downloadText(formatRingPack(live), idleDownloadName(pack.id));
  };

  return (
    <article className="card">
      <div className="card-top" style={{ background: pack.accent }} />
      <div className="ring-card-stage">
        <RingPreview
          design={design}
          view={view}
          size={176}
          talker={slot === "listen" || slot === "end"}
          label={`${pack.name} ${RING_SLOT_META[slot].label}`}
        />
        <div className="seg" role="group" aria-label="Preview device">
          <button className={view === "ring" ? "on" : ""} onClick={() => setView("ring")}>
            Ring
          </button>
          <button className={view === "band" ? "on" : ""} onClick={() => setView("band")}>
            Echo Show Band
          </button>
        </div>
      </div>
      <div className="card-body">
        <h3>
          {pack.flag ? (
            <span className="flag-badge" title={pack.country ?? pack.name} aria-hidden="true">
              {pack.flag}
            </span>
          ) : null}
          {pack.name}
        </h3>
        <p>{pack.description}</p>
        <div className="meta">
          <span>{live ? `${live.designs.length} designs` : "loading"}</span>
          <span>{formatBytes(pack.bytes)}</span>
          <span>shot · {pack.shot}</span>
        </div>
        <div className="tags">
          {pack.tags.map((item) => (
            <span className="chip" key={item}>
              {item}
            </span>
          ))}
        </div>
        {country ? (
          <IdleSwitch
            id={`idle-${pack.id}`}
            checked={cardIdle}
            onChange={setIdle}
            hint="Flag colours while the Echo is idle. Off keeps the ring dark."
          />
        ) : null}
        <div className="slot-pills" role="group" aria-label="Animation state">
          {CARD_STATES.map((item) => (
            <button key={item.id} className={`tag ${slot === item.id ? "on" : ""}`} onClick={() => setSlot(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        {pack.error ? <p className="bad">{pack.error}</p> : null}
        <div className="card-actions">
          {country && cardIdle ? (
            <button className="btn primary" onClick={downloadPack} disabled={!live}>
              Download .ringpack
            </button>
          ) : (
            <a className="btn primary" href={pack.download} download>
              Download .ringpack
            </a>
          )}
          <button className="btn" onClick={() => setOpen((v) => !v)}>
            {open ? "Hide states" : "All states"}
          </button>
        </div>
      </div>
      {open && live ? (
        <div className="sounds">
          {uses.map((use) => {
            const meta = RING_SLOT_META[use.slot as RingSlot];
            const d = use.index ? live.designs[use.index - 1] : null;
            return (
              <div className="sound-row ring-state-row" key={use.slot}>
                <div>
                  <strong>{meta?.label ?? use.slot}</strong>
                  <small>
                    {use.slot} · {d ? d.name : "stock"}
                  </small>
                </div>
                <button className="btn" onClick={() => setSlot(use.slot as RingSlot)}>
                  {slot === use.slot ? "Showing" : "Preview"}
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </article>
  );
}
