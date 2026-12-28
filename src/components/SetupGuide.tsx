const REPO = "https://github.com/Gamer92000/echo-dot-assist";
const WIKI = `${REPO}/wiki`;
const RAW = "https://github.com/Gamer92000/echo-dot-assist/blob/main";

function Ext({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

const MODELS: { status: string; name: string; model: string; way: string; page: string }[] = [
  { status: "Works", name: "Echo Dot 3rd gen (2018)", model: "D9N29T", way: "Open the case, wires on test pads", page: `${RAW}/devices/donut/README.md` },
  { status: "Works", name: "Echo Dot 2nd gen (2016)", model: "RS03QR", way: "micro-USB, no soldering", page: `${RAW}/devices/biscuit/README.md` },
  { status: "Works", name: "Echo 2nd gen (2017)", model: "XC56PY", way: "Open the case, solder USB to the amplifier board", page: `${RAW}/devices/radar/README.md` },
  { status: "Works", name: "Echo Show 5 1st gen (2019)", model: "H23K37", way: "micro-USB, no soldering; the ring as a band on screen", page: `${RAW}/devices/checkers/README.md` },
  { status: "Works", name: "Echo Show 8 1st gen (2019)", model: "C7H6N3", way: "micro-USB, no soldering", page: `${RAW}/devices/crown/README.md` },
  { status: "Works", name: "Echo Show 5 2nd gen (2021)", model: "C76N8S", way: "micro-USB, no soldering", page: `${RAW}/devices/cronos/README.md` },
  { status: "Works", name: "Echo Show 8 2nd gen (2021)", model: "A8H3N2", way: "micro-USB, no soldering (a serial-port unlock); the ring as a band on screen", page: `${RAW}/devices/athena/README.md` },
  { status: "Works", name: "Echo Input (2018)", model: "C1125P", way: "micro-USB, no soldering; no speaker (jack or Bluetooth), one LED", page: `${RAW}/devices/cupcake/README.md` },
  { status: "Manual / untried guided setup", name: "Echo Dot 5th gen (2022)", model: "C2N6L4", way: "Open the case, solder USB to test pads", page: `${RAW}/devices/cannoli/README.md` },
  { status: "Works", name: "Echo Dot 4th gen (2020)", model: "B7W64E", way: "Open the case, solder USB to test pads", page: `${RAW}/devices/brownie/README.md` },
  { status: "Manual install only", name: "Echo 4th gen (2020)", model: "L4S3RE", way: "Open the case, solder USB to test pads; no guided setup", page: `${RAW}/devices/laser/README.md` },
];

export function SetupGuide() {
  return (
    <section className="wrap section setup-guide" id="setup">
      <h2>Setup Guide</h2>
      <p className="sub">
        How to convert a supported Amazon Echo into a local Home Assistant Assist satellite with{" "}
        <Ext href={REPO}>echo-dot-assist</Ext>. Every step below follows that project’s README and wiki. This page is a
        map, not a replacement for the official guide.
      </p>

      <nav className="setup-toc" aria-label="Setup Guide sections">
        <a href="#setup-what">What it does</a>
        <a href="#setup-models">Supported models</a>
        <a href="#setup-install">Flashing and install</a>
        <a href="#setup-ha">Home Assistant</a>
        <a href="#setup-ai">AI voice assistant</a>
        <a href="#setup-packs">Sound packs and light rings</a>
        <a href="#setup-credit">Credit</a>
      </nav>

      <article className="panel setup-block" id="setup-what">
        <h3>What echo-dot-assist does</h3>
        <p>
          echo-dot-assist turns a supported Amazon Echo into a Home Assistant voice satellite that never talks to
          Amazon. The Echo keeps Amazon’s microphone processing and wake word engine, so it still hears you across the
          room and over its own music. Alexa is replaced by <span className="mono">hassmic</span>, a small daemon that
          Home Assistant finds as an ESPHome device, with no YAML and no add-on.
        </p>
        <ul>
          <li>Home Assistant Assist answers instead of Alexa.</li>
          <li>
            Wake words can stay as Alexa, Echo, Computer, and the other stock words, or use a microWakeWord or
            openWakeWord model.
          </li>
          <li>Timers, announcements, follow-ups, Drop In on your network, and the light ring stay available.</li>
          <li>You can replace the Echo’s short sounds with your own, or with a <span className="mono">.soundpack</span>.</li>
          <li>
            You can draw 12-LED light ring designs, or import a <span className="mono">.ringpack</span> theme pack, on
            the Echo’s settings page.
          </li>
        </ul>
        <p className="setup-warn" role="note">
          The official README warns that the install unlocks the bootloader and writes the system partition, and that
          it can brick the Echo. The project says the code was written with an AI and tried on one Echo of each model.
          Read what you run. No warranty, no support.
        </p>
        <p className="help">
          Official pages: <Ext href={`${WIKI}/Getting-started`}>Getting started</Ext>
          {" · "}
          <Ext href={REPO}>README</Ext>
        </p>
      </article>

      <article className="panel setup-block" id="setup-models">
        <h3>Supported Echo models and what you need</h3>
        <p>
          The model number is on the bottom of the Echo. Each model needs exactly the firmware its page names. For the
          Echo Dot 3 (<span className="mono">donut</span>) that is Fire OS 6574.1 only. An Echo Dot 3 from 2019–2020
          (C78MP8) or one with a clock (36EBT3) is another model, and is not supported.
        </p>
        <div className="setup-table-wrap">
          <table className="setup-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Echo</th>
                <th>Model</th>
                <th>Way in</th>
              </tr>
            </thead>
            <tbody>
              {MODELS.map((row) => (
                <tr key={row.model}>
                  <td>{row.status}</td>
                  <td>
                    <Ext href={row.page}>{row.name}</Ext>
                  </td>
                  <td className="mono">{row.model}</td>
                  <td>{row.way}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="help">
          The README marks ✅ as works, tried on one Echo of that model, and 🚧 as works but manual install only, or
          with an untried guided setup. Full model list:{" "}
          <Ext href={`${RAW}/devices/MODELS.md`}>devices/MODELS.md</Ext>.
        </p>
        <h4>What you need</h4>
        <ul>
          <li>A supported Echo, and a USB way into it: a cable, or wires, as that model’s page says.</li>
          <li>
            Never let the Echo update. Do not set it up with the Alexa app, and keep it off Wi-Fi until the install
            puts it there. Older firmware is likelier to unlock; updates close the holes the unlock uses.
          </li>
          <li>
            A Linux PC running Linux on the machine itself, not macOS, not a VM or WSL, because the unlock needs
            direct USB. A live USB stick works. Tools named in the README: <span className="mono">adb</span>,{" "}
            <span className="mono">fastboot</span>, <span className="mono">python3</span>,{" "}
            <span className="mono">make</span>, <span className="mono">unzip</span>,{" "}
            <span className="mono">debugfs</span> (e2fsprogs).
          </li>
          <li>
            Free disk: about 7 GB for an Echo Show, under 1 GB for the others, and more if you build locally instead of
            taking GitHub’s build. The README lists the extra space for Echo Input, Dot 4, Dot 5, and Echo 4.
          </li>
          <li>
            An Echo that is already unlocked by hand can also be set up from Windows with Git Bash,{" "}
            <span className="mono">adb</span>, and <span className="mono">python3</span>. See{" "}
            <Ext href={`${RAW}/docs/WINDOWS.md`}>An Echo from Windows</Ext>.
          </li>
          <li>
            Home Assistant 2026.8 or later, with a working Assist pipeline: speech to text, a conversation agent, and
            text to speech.
          </li>
          <li>Wi-Fi with a WPA2 password or none, that reaches Home Assistant. No captive portal, no enterprise login.</li>
        </ul>
        <p className="help">
          Official pages: <Ext href={`${REPO}#supported-echos`}>Supported Echos</Ext>
          {" · "}
          <Ext href={`${REPO}#requirements`}>Requirements</Ext>
          {" · "}
          <Ext href={`${WIKI}/Install-and-setup`}>Install and setup</Ext>
        </p>
      </article>

      <article className="panel setup-block" id="setup-install">
        <h3>Flashing and installation overview</h3>
        <p>
          One guided run, <span className="mono">scripts/setup.sh</span>, covers every model marked as working in the
          README. The Echo 4 is installed by hand from its page. The Echo Dot 5 guided setup is new and has not run on
          a real Dot yet.
        </p>
        <ol>
          <li>Confirm the model number on the bottom of the Echo, and keep the Echo off Wi-Fi and away from the Alexa app.</li>
          <li>
            On a Linux PC, clone <Ext href={REPO}>Gamer92000/echo-dot-assist</Ext> and run{" "}
            <span className="mono">scripts/setup.sh</span>. The setup wipes the Echo, so it asks for a typed{" "}
            <span className="mono">yes</span> first.
          </li>
          <li>
            The unlock is done by hand, as the model’s XDA thread says. Getting into the Echo is R0rt1z2’s work; the
            setup shows the thread, waits, and checks the Echo afterwards. Echo Dot 5, Dot 4, and Echo 4 are rooted
            with gamer-firebreak instead.
          </li>
          <li>
            When the setup asks, download the exact Amazon firmware file named on the model page. Save it under the
            name it has, do not rename it, and leave it in <span className="mono">~/Downloads</span>.
          </li>
          <li>Plug a cable or solder only when the setup asks, then type the Wi-Fi password when asked.</li>
          <li>
            If the setup stops, run <span className="mono">scripts/setup.sh</span> again. It continues where it left
            off. Ctrl-C is safe.
          </li>
          <li>
            Back up <span className="mono">secrets/update.key</span>. It signs updates pushed from your PC.
          </li>
        </ol>
        <p>
          On a commit GitHub has built, the setup takes that build and does not need the Android NDK. Latest published
          release: <Ext href={`${REPO}/releases/latest`}>github.com/Gamer92000/echo-dot-assist/releases/latest</Ext>.
        </p>
        <p className="help">
          Official pages: <Ext href={`${REPO}#install`}>README › Install</Ext>
          {" · "}
          <Ext href={`${WIKI}/Install-and-setup`}>Install and setup</Ext>
          {" · "}
          <Ext href={`${WIKI}/Getting-started`}>Getting started</Ext>
          {" · "}
          <Ext href={`${REPO}/releases`}>Releases</Ext>
        </p>
      </article>

      <article className="panel setup-block" id="setup-ha">
        <h3>Connecting to Home Assistant</h3>
        <p>
          Once the Echo is on your network, Home Assistant discovers it as an ESPHome device. The default mode is
          ESPHome on port 26053. Home Assistant 2026.8 or later gives the Echo its encryption key; older versions
          cannot, and then do not set its clock.
        </p>
        <ol>
          <li>
            In Home Assistant, open the discovery notification, or <strong>Settings › Devices &amp; services</strong>,
            “Discovered”, and press <strong>Add</strong>.
          </li>
          <li>Home Assistant gives the Echo an encryption key. Nothing to type.</li>
          <li>Pick the Assist pipeline and wake word the Echo should use.</li>
          <li>
            Rename the Echo. It names itself after its model and the last six characters of its Wi-Fi MAC address, for
            example “Echo Dot 3 5695c4”.
          </li>
        </ol>
        <p>
          If Home Assistant does not find the Echo, add it by hand:{" "}
          <strong>Settings › Devices &amp; services › Add integration › ESPHome</strong>, then the Echo’s IP address
          and port <span className="mono">26053</span>. Home Assistant must reach the Echo on TCP 26053, and the Echo
          must reach Home Assistant on port 8123.
        </p>
        <p>
          Then say “Alexa, what time is it?” in one breath. An orange spinner means the Echo is not set up with Home
          Assistant yet. A red ring means the microphones are off.
        </p>
        <p className="help">
          Official pages: <Ext href={`${WIKI}/Home-Assistant-connection`}>Home Assistant connection</Ext>
          {" · "}
          <Ext href={`${WIKI}/In-Home-Assistant`}>In Home Assistant</Ext>
          {" · "}
          <Ext href={`${WIKI}/Getting-started`}>Getting started</Ext>
        </p>
      </article>

      <article className="panel setup-block" id="setup-ai">
        <h3>Choosing an AI Voice Assistant (Grok, Claude, or ChatGPT)</h3>
        <p>
          After the Echo is added, Home Assistant Assist answers it. An Assist pipeline is called an assistant: it
          has a name, a language, a conversation agent, and usually speech-to-text and text-to-speech. Pick Grok,
          Claude, or ChatGPT as that conversation agent, then assign the assistant to the Echo Dot satellite.
        </p>
        <ol>
          <li>Add the AI integration, then add any speech-to-text or text-to-speech engines the assistant still needs.</li>
          <li>
            Open <strong>Settings › Voice assistants › Assist</strong>, then add or edit an assistant.
          </li>
          <li>
            Set <strong>Conversation agent</strong> to Grok, Claude, or ChatGPT. Set{" "}
            <strong>Speech-to-text</strong> and <strong>Text-to-speech</strong> to matching engines.
          </li>
          <li>
            On the Echo’s device page, set <strong>Assistant</strong> to that pipeline and pick the{" "}
            <strong>Wake word</strong>.
          </li>
        </ol>
        <p>
          The conversation agent answers the request. Speech-to-text and text-to-speech are chosen separately in the
          same assistant. Leave the agent on the Device control tools: a voice satellite is not signed in as an
          administrator, and the Home Assistant administrator tools make every satellite request fail.
        </p>

        <div className="setup-split setup-ai-grid">
          <div>
            <h4>Grok (xAI)</h4>
            <p>
              Use an xAI / Grok integration that adds a Grok conversation agent plus Grok speech-to-text and
              text-to-speech. Home Assistant does not ship that integration in the core list the way it ships
              Anthropic and OpenAI. On Home Assistant 2026.11 or later, install it from{" "}
              <strong>Settings › Marketplace</strong> (search xAI Grok). On older Home Assistant, install it from
              HACS. Restart if the install asks.
            </p>
            <ol>
              <li>
                Create an API key at <Ext href="https://console.x.ai/">console.x.ai</Ext>. Turn on Voice API access
                on that key if you want Grok to hear and speak.
              </li>
              <li>
                Go to <strong>Settings › Devices &amp; services › Add integration</strong>, search for the Grok
                integration you installed (often named xAI Grok Conversation), and paste the API key.
              </li>
              <li>
                In <strong>Settings › Voice assistants › Assist</strong>, set Conversation agent to Grok. Set
                Speech-to-text and Text-to-speech to Grok as well. If those engines are missing, pair Grok with
                Whisper, Piper, or Home Assistant Link.
              </li>
            </ol>
          </div>
          <div>
            <h4>Claude (Anthropic)</h4>
            <p>
              Home Assistant’s built-in <strong>Anthropic</strong> integration adds Claude as a conversation agent.
              It does not add speech-to-text or text-to-speech, so pair it with Whisper, Piper, or Home Assistant
              Link (formerly Home Assistant Cloud).
            </p>
            <ol>
              <li>
                Create an API key at <Ext href="https://console.anthropic.com/">console.anthropic.com</Ext>. Enable
                billing. This is a paid API.
              </li>
              <li>
                Go to <strong>Settings › Devices &amp; services › Add integration › Anthropic</strong> and enter the
                key.
              </li>
              <li>
                In the assistant, set Conversation agent to the Anthropic / Claude agent. Then choose
                speech-to-text and text-to-speech, for example Whisper and Piper.
              </li>
            </ol>
          </div>
          <div>
            <h4>ChatGPT (OpenAI)</h4>
            <p>
              Home Assistant’s built-in <strong>OpenAI Conversation</strong> integration, now labelled{" "}
              <strong>OpenAI</strong> in Add integration, adds a ChatGPT conversation agent plus OpenAI
              speech-to-text and text-to-speech.
            </p>
            <ol>
              <li>
                Create an API key at <Ext href="https://platform.openai.com/">platform.openai.com</Ext>. Enable
                billing and set usage limits.
              </li>
              <li>
                Go to <strong>Settings › Devices &amp; services › Add integration › OpenAI Conversation</strong> and
                enter the key. If your Home Assistant lists it as OpenAI, choose that name.
              </li>
              <li>
                In the assistant, set Conversation agent to the OpenAI / ChatGPT agent. For speech, use OpenAI
                speech-to-text and text-to-speech, or pair ChatGPT with Whisper and local Piper.
              </li>
            </ol>
          </div>
        </div>

        <p className="setup-tip" role="note">
          Tip: turn on <strong>Prefer handling commands locally</strong> in the assistant. It is on by default. The
          built-in Home Assistant conversation agent then tries each command first, so lights, switches, timers, and
          other built-in sentences stay fast and free on your Home Assistant. General questions, and commands it does
          not understand, go to Grok, Claude, or ChatGPT.
        </p>
        <p>
          For a second language, create a second assistant with that language, its own conversation agent, and
          matching speech engines. On the Echo, set <strong>Wake word 2</strong> and <strong>Assistant 2</strong>.
          echo-dot-assist listens for both words; each word starts its own assistant. Leave Wake word 2 at “No wake
          word” if you only need one language. A second Amazon wake word can be downloaded from Amazon on the Echo’s
          settings page.
        </p>
        <p className="help">
          Official pages: <Ext href="https://www.home-assistant.io/voice_control/">Assist</Ext>
          {" · "}
          <Ext href="https://www.home-assistant.io/integrations/anthropic/">Anthropic</Ext>
          {" · "}
          <Ext href="https://www.home-assistant.io/integrations/openai_conversation/">OpenAI</Ext>
          {" · "}
          <Ext href="https://www.home-assistant.io/docs/ai/">AI in Home Assistant</Ext>
          {" · "}
          <Ext href={`${WIKI}/Wake-words`}>Wake words</Ext>
        </p>
      </article>

      <article className="panel setup-block" id="setup-packs">
        <h3>Installing sound packs and light ring designs</h3>
        <p>
          Most settings live on the Echo’s own page: <span className="mono">http://&lt;the Echo’s address&gt;:28931/</span>
          , or <strong>Visit</strong> on the Echo’s device page in Home Assistant. The first time, press the action
          button (the one with the dot) to let this browser in.
        </p>
        <div className="setup-split">
          <div>
            <h4>Sound packs (.soundpack)</h4>
            <ol>
              <li>
                Open the settings page and go to <strong>Voice › Sound packs</strong>.
              </li>
              <li>
                Press <strong>Import</strong> and choose a <span className="mono">.soundpack</span> file.
              </li>
              <li>
                Press <strong>Use</strong> to put the pack in use. It replaces your sounds; those it has none of go
                back to Alexa’s.
              </li>
            </ol>
          </div>
          <div>
            <h4>Light ring designs (.ringpack)</h4>
            <ol>
              <li>
                Open the settings page and go to <strong>Lights › Designs</strong>.
              </li>
              <li>
                Press <strong>Import</strong> and choose a <span className="mono">.ringpack</span> file.
              </li>
              <li>
                Open the pack and press <strong>Use</strong>. On the Dots, nothing changes on the ring until you press{" "}
                <strong>Apply</strong>. A pack’s <strong>Use</strong> puts its animations on the ring, then applies.
              </li>
            </ol>
          </div>
        </div>
        <p className="setup-tip" role="note">
          Tip: keep Alexa’s built-in defaults. On <strong>Voice › Sounds</strong>, the bin on a tile deletes your
          sound and Alexa’s plays again. A sound pack’s <strong>Use</strong> sends any sound the pack does not include
          back to Alexa’s. On the light ring, you can pick Amazon’s animation for any light, and a pack’s{" "}
          <strong>Use</strong> can put the rest back to Amazon’s.
        </p>
        <p className="help">
          Official pages: <Ext href={`${WIKI}/Sounds`}>Sounds</Ext>
          {" · "}
          <Ext href={`${WIKI}/Light-ring-designs`}>Light ring designs</Ext>
          {" · "}
          <Ext href={`${WIKI}/Settings-page`}>Settings page</Ext>
        </p>
      </article>

      <article className="panel setup-block" id="setup-credit">
        <h3>Credit and upstream links</h3>
        <p>
          echo-dot-assist is written by Gamer92000. This site is a community library of sound packs and light ring
          designs for that firmware. It is not affiliated with Amazon, Home Assistant, or Music Assistant.
        </p>
        <ul>
          <li>
            Repository: <Ext href={REPO}>github.com/Gamer92000/echo-dot-assist</Ext>
          </li>
          <li>
            Wiki: <Ext href={WIKI}>github.com/Gamer92000/echo-dot-assist/wiki</Ext>
          </li>
          <li>
            Latest release: <Ext href={`${REPO}/releases/latest`}>releases/latest</Ext>
          </li>
          <li>
            Unlock and boot-root for most models: R0rt1z2’s work, linked from each model page.
          </li>
        </ul>
      </article>
    </section>
  );
}
