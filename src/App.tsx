import { useEffect, useMemo, useRef, useState } from "react";
import { RingInspector } from "./components/RingInspector";
import { RingLibrary } from "./components/RingLibrary";
import { SetupGuide } from "./components/SetupGuide";
import {
  PREVIEW_SEQUENCE,
  SOUND_IDS,
  SOUND_META,
  formatBytes,
  formatDuration,
  type Manifest,
  type Pack,
  type SoundId,
} from "./data/sounds";
import { convertToPackWav, playBytes, playSequence, playUrl, stopPlayback } from "./lib/audio";
import { downloadBlob, readSoundpack, slugName, writeSoundpack } from "./lib/pack";
import { clearRemix, peekRemix, setRemix } from "./lib/remix";
import { consumeLegacyHash, navigate, NAV, pathFor, routeFromLocation, type Route } from "./lib/routes";

type Slot = {
  id: SoundId;
  source: string;
  bytes: Uint8Array | null;
  duration: number | null;
  note: string;
};

const ASSIST_URL = "https://github.com/Gamer92000/echo-dot-assist";

function AssistLink({ className, children }: { className?: string; children: string }) {
  return (
    <a className={className} href={ASSIST_URL} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function emptySlots(): Slot[] {
  return SOUND_IDS.map((id) => ({ id, source: "Empty", bytes: null, duration: null, note: "" }));
}

function tagLabel(tag: string): string {
  if (tag === "all") return "All";
  return tag
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function TrustNote() {
  return (
    <p className="trust-note" role="note">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path
          d="M7 11V8a5 5 0 0 1 10 0v3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <rect x="5" y="11" width="14" height="10" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="12" cy="16" r="1.2" fill="currentColor" />
      </svg>
      Processed locally in your browser — nothing is uploaded to a server.
    </p>
  );
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => {
    const legacy = consumeLegacyHash();
    if (legacy) window.history.replaceState(null, "", legacy);
    return routeFromLocation();
  });
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [error, setError] = useState("");

  const scrollGuideSection = () => {
    const hash = window.location.hash.replace("#", "");
    if (!hash.startsWith("setup-")) return;
    requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ block: "start" }));
  };

  useEffect(() => {
    const sync = () => {
      const legacy = consumeLegacyHash();
      if (legacy) {
        window.history.replaceState(null, "", legacy);
      }
      setRoute(routeFromLocation());
      scrollGuideSection();
    };
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    sync();
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, []);

  useEffect(() => {
    if (route === "guide") scrollGuideSection();
  }, [route]);

  useEffect(() => {
    fetch("/packs.json")
      .then((r) => {
        if (!r.ok) throw new Error("Could not load the pack library");
        return r.json();
      })
      .then(setManifest)
      .catch((e: Error) => setError(e.message));
  }, []);

  const go = (next: Route) => {
    navigate(pathFor(next));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      <header className="top">
        <div className="wrap top-inner">
          <a
            className="brand"
            href="/"
            onClick={(e) => {
              e.preventDefault();
              go("home");
            }}
          >
            <img src="/logo.svg" alt="" />
            <div>
              <strong>Echo Packs</strong>
              <span>Sound packs and light rings</span>
            </div>
          </a>
          <nav className="nav" aria-label="Primary">
            {NAV.map((item) => (
              <a
                key={item.id}
                href={item.path}
                className={route === item.id || (item.id === "sounds" && route === "contribute") ? "active" : ""}
                onClick={(e) => {
                  e.preventDefault();
                  go(item.id);
                }}
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
        <div className="assist-bar">
          <div className="wrap assist-bar-inner">
            <span>Built for echo-dot-assist — convert a supported Echo into a local Home Assistant satellite.</span>
            <a
              className="assist-bar-link"
              href="/guide"
              onClick={(e) => {
                e.preventDefault();
                go("guide");
              }}
            >
              How to convert your Echo Dot →
            </a>
          </div>
        </div>
      </header>

      <main>
        {error ? (
          <div className="wrap section">
            <p className="bad">{error}</p>
          </div>
        ) : null}
        {route === "home" ? <Home onGo={go} /> : null}
        {route === "sounds" ? <Library packs={manifest?.packs ?? []} onGo={go} /> : null}
        {route === "rings" ? <RingLibrary /> : null}
        {route === "builder" ? (
          <>
            <Builder packs={manifest?.packs ?? []} />
            <Inspector onRemix={() => go("builder")} />
            <RingInspector />
          </>
        ) : null}
        {route === "guide" ? <SetupGuide /> : null}
        {route === "contribute" ? <Contribute /> : null}
      </main>

      <footer className="footer">
        <div className="wrap footer-inner">
          <div>
            Sound packs and light ring designs for{" "}
            <AssistLink>echo-dot-assist</AssistLink>
            {" · "}
            Library on <a href="https://github.com/goznayr/echo-soundpacks">GitHub</a>
          </div>
          <div>Open source starter packs. Built for Home Assistant Echo satellites.</div>
        </div>
      </footer>
    </>
  );
}

function Home({ onGo }: { onGo: (route: Route) => void }) {
  return (
    <>
      <section className="wrap hero">
        <div>
          <div className="kicker">echo-dot-assist · .soundpack · .ringpack</div>
          <h1>Give every Echo its own sounds and light.</h1>
          <p className="lede">
            A community library for replaceable UI sounds and 12-LED light ring designs on rooted Amazon Echo Home
            Assistant satellites. Preview a pack, mix your own sounds, recolour a ring pack, and import it on the Echo
            in three steps.
          </p>
          <div className="hero-actions">
            <a
              className="btn primary"
              href="/sounds"
              onClick={(e) => {
                e.preventDefault();
                onGo("sounds");
              }}
            >
              Browse sound packs
            </a>
            <a
              className="btn"
              href="/rings"
              onClick={(e) => {
                e.preventDefault();
                onGo("rings");
              }}
            >
              Browse light rings
            </a>
            <a
              className="btn"
              href="/builder"
              onClick={(e) => {
                e.preventDefault();
                onGo("builder");
              }}
            >
              Open the builder
            </a>
            <a
              className="btn assist-cta"
              href="/guide"
              onClick={(e) => {
                e.preventDefault();
                onGo("guide");
              }}
            >
              How to convert your Echo Dot →
            </a>
          </div>
        </div>
        <div className="hero-card">
          <div className="ring-visual" aria-hidden="true">
            <svg viewBox="0 0 64 64">
              <path
                d="M10 32c4-12 8-12 12 0s8 12 12 0 8-12 12 0 8 12 12 0"
                fill="none"
                stroke="#3fd6ef"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <p className="help" style={{ textAlign: "center", margin: 0 }}>
            Sound packs are USTAR archives. Light rings are .ringpack text files with 12-LED frames the Echo can
            import under Lights › Designs.
          </p>
        </div>
      </section>

      <section className="wrap">
        <div className="nav-cards">
          <a
            className="nav-card"
            href="/sounds"
            onClick={(e) => {
              e.preventDefault();
              onGo("sounds");
            }}
          >
            <b>Sound Packs</b>
            <p>Browse all 12 original .soundpack libraries, preview the cues, and download a pack.</p>
          </a>
          <a
            className="nav-card"
            href="/rings"
            onClick={(e) => {
              e.preventDefault();
              onGo("rings");
            }}
          >
            <b>Light Rings</b>
            <p>Preview 20 twelve-LED designs, including the Countries flag collection, then download a .ringpack.</p>
          </a>
          <a
            className="nav-card"
            href="/builder"
            onClick={(e) => {
              e.preventDefault();
              onGo("builder");
            }}
          >
            <b>Builder &amp; Inspector</b>
            <p>Mix a custom .soundpack or inspect a .soundpack or .ringpack in the browser, including Not in use standby colours. Nothing is uploaded.</p>
          </a>
          <a
            className="nav-card"
            href="/guide"
            onClick={(e) => {
              e.preventDefault();
              onGo("guide");
            }}
          >
            <b>Setup Guide</b>
            <p>See how to convert a supported Echo with echo-dot-assist, then add it to Home Assistant.</p>
          </a>
        </div>
        <div className="steps">
          <div className="step">
            <b>01 · Download</b>
            <p>Pick a sound pack, a light ring pack, or export a custom .soundpack from the builder.</p>
          </div>
          <div className="step">
            <b>02 · Open the Echo</b>
            <p>
              Sound packs: Voice › Sound packs › Import. Light rings: Lights › Designs › Import.
            </p>
          </div>
          <div className="step">
            <b>03 · Use it</b>
            <p>Apply a sound pack, or open a ring pack and press Use. Missing sounds fall back to stock cues.</p>
          </div>
        </div>
      </section>
    </>
  );
}

function Library({
  packs,
  compact = false,
  onGo,
}: {
  packs: Pack[];
  compact?: boolean;
  onGo?: (route: Route) => void;
}) {
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("all");
  const tags = useMemo(() => {
    const unique = Array.from(new Set(packs.flatMap((p) => p.tags)));
    unique.sort((a, b) => {
      if (a === "funny") return -1;
      if (b === "funny") return 1;
      return a.localeCompare(b);
    });
    return ["all", ...unique];
  }, [packs]);
  const filtered = packs.filter((pack) => {
    const hay = `${pack.name} ${pack.description} ${pack.tags.join(" ")}`.toLowerCase();
    return hay.includes(query.toLowerCase()) && (tag === "all" || pack.tags.includes(tag));
  });

  return (
    <section className="wrap section" id="library">
      <h2>{compact ? "Sound pack starter library" : "Sound Packs"}</h2>
      <p className="sub">
        {packs.length ? `${packs.length} original packs` : "Original packs"}, each with all 13 echo-dot-assist sound
        IDs. Preview, then download.
      </p>
      {!compact && onGo ? (
        <p className="help" style={{ marginTop: -8, marginBottom: 16 }}>
          <button className="btn ghost" onClick={() => onGo("builder")}>
            Inspect a .soundpack
          </button>{" "}
          <button className="btn ghost" onClick={() => onGo("contribute")}>
            Contribute a pack
          </button>
        </p>
      ) : null}
      <div className="toolbar">
        <input
          className="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search packs, tags, or wake-word hints"
          aria-label="Search packs"
        />
      </div>
      <div className="tags" style={{ marginBottom: 16 }}>
        {tags.map((item) => (
          <button key={item} className={`tag ${tag === item ? "on" : ""}`} onClick={() => setTag(item)}>
            {tagLabel(item)}
          </button>
        ))}
      </div>
      <div className="grid">
        {filtered.map((pack) => (
          <PackCard key={pack.id} pack={pack} />
        ))}
      </div>
      {!filtered.length ? <p className="help">No packs match that filter.</p> : null}
    </section>
  );
}

function PackCard({ pack }: { pack: Pack }) {
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  const [level, setLevel] = useState(0);

  const playOne = async (id: SoundId, url: string) => {
    if (playing === id) {
      stopPlayback();
      setPlaying(null);
      setLevel(0);
      return;
    }
    setPlaying(id);
    try {
      await playUrl(url, setLevel);
    } finally {
      setPlaying((current) => (current === id ? null : current));
      setLevel(0);
    }
  };

  const playPreview = async () => {
    if (playing === "preview") {
      stopPlayback();
      setPlaying(null);
      setLevel(0);
      return;
    }
    setPlaying("preview");
    try {
      const urls = PREVIEW_SEQUENCE.map((id) => pack.sounds.find((s) => s.id === id)?.url).filter(Boolean) as string[];
      await playSequence(urls, setLevel);
    } finally {
      setPlaying((current) => (current === "preview" ? null : current));
      setLevel(0);
    }
  };

  return (
    <article className="card">
      <div className="card-top" style={{ background: pack.accent }} />
      <div className="card-body">
        <h3>{pack.name}</h3>
        <p>{pack.description}</p>
        <div className="meta">
          <span>{pack.soundCount} sounds</span>
          <span>{formatBytes(pack.bytes)}</span>
          {pack.wakeHint ? <span>wake word · {pack.wakeHint}</span> : null}
        </div>
        <div className="tags">
          {pack.tags.map((item) => (
            <span className="chip" key={item}>
              {tagLabel(item)}
            </span>
          ))}
        </div>
        <div className="card-actions">
          <button className="btn primary" onClick={playPreview}>
            {playing === "preview" ? "Stop preview" : "Play Preview"}
          </button>
          <button className="btn" onClick={() => setOpen((v) => !v)}>
            {open ? "Hide sounds" : "All sounds"}
          </button>
          <a className="btn" href={pack.download} download>
            Download .soundpack
          </a>
        </div>
        <div className="meter" aria-hidden="true">
          <i style={{ width: `${Math.round(level * 100)}%` }} />
        </div>
      </div>
      {open ? (
        <div className="sounds">
          {pack.sounds.map((sound) => (
            <div className="sound-row" key={sound.id}>
              <div>
                <strong>{SOUND_META[sound.id].label}</strong>
                <small>
                  {sound.id} · {formatDuration(sound.duration)}
                </small>
              </div>
              <div className="meter" aria-hidden="true">
                <i style={{ width: playing === sound.id ? `${Math.round(level * 100)}%` : "0%" }} />
              </div>
              <button className="btn" onClick={() => playOne(sound.id, sound.url)}>
                {playing === sound.id ? "Stop" : "Play"}
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </article>
  );
}

function Builder({ packs }: { packs: Pack[] }) {
  const [name, setName] = useState("My Echo Pack");
  const [slots, setSlots] = useState<Slot[]>(emptySlots);
  const [loudness, setLoudness] = useState(true);
  const [status, setStatus] = useState("");
  const [level, setLevel] = useState(0);
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    const remix = peekRemix();
    if (!remix) return;
    const next = emptySlots();
    for (const sound of remix.sounds) {
      const slot = next.find((item) => item.id === sound.id);
      if (slot) {
        slot.bytes = sound.bytes;
        slot.duration = Math.max(0, (sound.bytes.length - 44) / 2 / 48000);
        slot.source = "Inspector";
      }
    }
    setSlots(next);
    setName(remix.name);
  }, []);

  const filled = slots.filter((slot) => slot.bytes).length;

  const loadPack = async (packId: string) => {
    const pack = packs.find((item) => item.id === packId);
    if (!pack) {
      setSlots(emptySlots());
      setName("My Echo Pack");
      return;
    }
    setStatus(`Loading ${pack.name}…`);
    const next = emptySlots();
    for (const sound of pack.sounds) {
      const bytes = new Uint8Array(await (await fetch(sound.url)).arrayBuffer());
      const slot = next.find((item) => item.id === sound.id);
      if (slot) {
        slot.bytes = bytes;
        slot.duration = sound.duration;
        slot.source = pack.name;
      }
    }
    setSlots(next);
    setName(pack.name);
    setStatus("");
  };

  const assignFile = async (id: SoundId, file: File) => {
    setStatus(`Converting ${file.name}…`);
    try {
      const result = await convertToPackWav(await file.arrayBuffer(), id, loudness);
      setSlots((prev) =>
        prev.map((slot) =>
          slot.id === id
            ? {
                ...slot,
                bytes: result.bytes,
                duration: result.duration,
                source: file.name,
                note: result.cut ? `Trimmed to ${SOUND_META[id].maxSecs}s` : `${result.rmsDb.toFixed(1)} dBFS RMS`,
              }
            : slot,
        ),
      );
      setStatus("");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not decode that file");
    }
  };

  const pickFromLibrary = async (id: SoundId, packId: string) => {
    const pack = packs.find((item) => item.id === packId);
    const sound = pack?.sounds.find((item) => item.id === id);
    if (!pack || !sound) return;
    const bytes = new Uint8Array(await (await fetch(sound.url)).arrayBuffer());
    setSlots((prev) =>
      prev.map((slot) =>
        slot.id === id ? { ...slot, bytes, duration: sound.duration, source: pack.name, note: "" } : slot,
      ),
    );
  };

  const exportPack = () => {
    const files = slots.filter((slot) => slot.bytes).map((slot) => ({ id: slot.id, bytes: slot.bytes! }));
    if (!files.length) {
      setStatus("Add at least one sound before exporting.");
      return;
    }
    const pack = writeSoundpack(name.trim() || "Custom Pack", files);
    downloadBlob(pack, `${slugName(name)}.soundpack`, "application/x-tar");
    setStatus(`Exported ${files.length} sound${files.length === 1 ? "" : "s"}.`);
  };

  return (
    <section className="wrap section">
      <h2>Sound Pack Builder</h2>
      <p className="sub">
        Name a pack, start from the library or a blank slate, then drop MP3, WAV, OGG, or M4A onto any slot.
        The browser resamples to 48 kHz mono 16-bit PCM and writes a valid USTAR .soundpack.
      </p>
      <TrustNote />
      <div className="builder-grid">
        <aside className="panel">
          <label className="help" htmlFor="pack-name">
            Pack name
          </label>
          <input id="pack-name" className="field" style={{ width: "100%", margin: "6px 0 12px" }} value={name} onChange={(e) => setName(e.target.value)} maxLength={63} />
          <label className="help" htmlFor="start-from">
            Start from
          </label>
          <select
            id="start-from"
            className="select"
            style={{ width: "100%", margin: "6px 0 12px" }}
            defaultValue=""
            onChange={(e) => {
              clearRemix();
              void loadPack(e.target.value);
            }}
          >
            <option value="">Blank pack</option>
            {packs.map((pack) => (
              <option key={pack.id} value={pack.id}>
                {pack.name}
              </option>
            ))}
          </select>
          <label className="help" style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="checkbox" checked={loudness} onChange={(e) => setLoudness(e.target.checked)} />
            Loudness-normalise uploads
          </label>
          <p className="help">{filled} of 13 slots filled</p>
          <div className="meter" style={{ width: "100%", marginBottom: 12 }}>
            <i style={{ width: `${Math.round(level * 100)}%` }} />
          </div>
          <button className="btn primary" style={{ width: "100%" }} onClick={exportPack}>
            Download .soundpack
          </button>
          {status ? <p className="help">{status}</p> : null}
        </aside>
        <div className="slots">
          {slots.map((slot) => (
            <div
              key={slot.id}
              className="slot"
              onDragOver={(e) => {
                e.preventDefault();
                e.currentTarget.classList.add("drag");
              }}
              onDragLeave={(e) => e.currentTarget.classList.remove("drag")}
              onDrop={(e) => {
                e.preventDefault();
                e.currentTarget.classList.remove("drag");
                const file = e.dataTransfer.files[0];
                if (file) void assignFile(slot.id, file);
              }}
            >
              <div className="slot-head">
                <strong>{SOUND_META[slot.id].label}</strong>
                <span>
                  {slot.id} · max {SOUND_META[slot.id].maxSecs}s
                </span>
              </div>
              <div className="help">{SOUND_META[slot.id].hint}</div>
              <div className="help">
                {slot.bytes ? `${slot.source} · ${formatDuration(slot.duration ?? 0)}` : "Drop an audio file here"}
                {slot.note ? ` · ${slot.note}` : ""}
              </div>
              <div className="slot-actions">
                <select className="select" defaultValue="" onChange={(e) => e.target.value && pickFromLibrary(slot.id, e.target.value)}>
                  <option value="">Use library sound…</option>
                  {packs.map((pack) => (
                    <option key={pack.id} value={pack.id}>
                      {pack.name}
                    </option>
                  ))}
                </select>
                <button className="btn" onClick={() => fileRefs.current[slot.id]?.click()}>
                  Upload
                </button>
                <button
                  className="btn"
                  disabled={!slot.bytes}
                  onClick={() => slot.bytes && playBytes(slot.bytes, setLevel)}
                >
                  Play
                </button>
                <button
                  className="btn ghost"
                  disabled={!slot.bytes}
                  onClick={() =>
                    setSlots((prev) =>
                      prev.map((item) => (item.id === slot.id ? { ...item, bytes: null, duration: null, source: "Empty", note: "" } : item)),
                    )
                  }
                >
                  Clear
                </button>
                <input
                  ref={(el) => {
                    fileRefs.current[slot.id] = el;
                  }}
                  className="sr"
                  type="file"
                  accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void assignFile(slot.id, file);
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Inspector({ onRemix }: { onRemix: () => void }) {
  const [over, setOver] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof readSoundpack> | null>(null);
  const [error, setError] = useState("");
  const [level, setLevel] = useState(0);

  const inspect = async (file: File) => {
    setError("");
    setResult(null);
    try {
      const parsed = readSoundpack(new Uint8Array(await file.arrayBuffer()));
      setResult(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that file");
    }
  };

  return (
    <section className="wrap section">
      <h2>.soundpack Inspector</h2>
      <p className="sub">Drop an existing pack to check the archive, play each sound, then send it to the builder to remix.</p>
      <TrustNote />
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
        Drop a .soundpack or .tar file, or click to choose one
        <input
          className="sr"
          type="file"
          accept=".soundpack,.tar,application/x-tar"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void inspect(file);
          }}
        />
      </label>
      {error ? <p className="bad">{error}</p> : null}
      {result ? (
        <div className="panel" style={{ marginTop: 16 }}>
          <h3 style={{ marginTop: 0 }}>{result.name}</h3>
          <p className={result.issues.length ? "help" : "ok"}>
            {result.issues.length ? "Readable pack with notes" : "Looks like a valid sound pack"}
          </p>
          {result.issues.length ? (
            <ul className="issues">
              {result.issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          ) : null}
          <div className="meter" style={{ width: 120, margin: "12px 0" }}>
            <i style={{ width: `${Math.round(level * 100)}%` }} />
          </div>
          <div className="sounds" style={{ border: 0, padding: 0 }}>
            {result.sounds.map((sound) => (
              <div className="sound-row" key={sound.id}>
                <div>
                  <strong>{SOUND_META[sound.id].label}</strong>
                  <small>
                    {sound.id} · {formatDuration(sound.duration)} · {sound.rate} Hz
                  </small>
                </div>
                <span />
                <button className="btn" onClick={() => playBytes(sound.bytes, setLevel)}>
                  Play
                </button>
              </div>
            ))}
          </div>
          <div className="hero-actions">
            <button
              className="btn primary"
              onClick={() => {
                const bytes = writeSoundpack(
                  result.name,
                  result.sounds.map((sound) => ({ id: sound.id, bytes: sound.bytes })),
                );
                downloadBlob(bytes, `${slugName(result.name)}.soundpack`, "application/x-tar");
              }}
            >
              Re-export .soundpack
            </button>
            <button
              className="btn"
              onClick={() => {
                setRemix({
                  name: result.name,
                  sounds: result.sounds.map((sound) => ({ id: sound.id, bytes: sound.bytes })),
                });
                onRemix();
              }}
            >
              Remix in builder
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function Contribute() {
  return (
    <section className="wrap section">
      <h2>Contribute a pack</h2>
      <p className="sub">
        New packs land through a GitHub pull request to{" "}
        <a href="https://github.com/goznayr/echo-soundpacks">goznayr/echo-soundpacks</a>.
      </p>
      <div className="panel">
        <ol>
          <li>Make 48 kHz mono 16-bit PCM WAVs for any of the 13 IDs, or generate a full pack with the builder.</li>
          <li>
            Keep durations inside the firmware limits: 2 s for wake, touch, volume, drop-in, and call connected; 5 s
            for the other chimes; 30 s for ringtones. Minimum length is 0.1 s.
          </li>
          <li>
            Pack as uncompressed USTAR with <span className="mono">pack.json</span> first:{" "}
            <span className="mono">{`{"hassmic_sounds":1,"name":"Pack Name"}`}</span>
          </li>
          <li>
            Add preview WAVs under <span className="mono">public/packs/&lt;id&gt;/</span>, the .soundpack file, and an
            entry in <span className="mono">public/packs.json</span>. Light ring packs go in{" "}
            <span className="mono">public/ringpacks/</span> with an entry in{" "}
            <span className="mono">public/ringpacks.json</span>.
          </li>
          <li>
            Run <span className="mono">python3 scripts/validate_packs.py</span> and{" "}
            <span className="mono">python3 scripts/validate_ringpacks.py</span>, then open a pull request.
          </li>
        </ol>
        <p className="help">
          Only submit audio you have the right to share. The starter library was synthesized for this project and is
          released under the MIT license with the rest of the repository.
        </p>
      </div>
    </section>
  );
}
