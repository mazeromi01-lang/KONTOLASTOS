// iOS < 15.4 tidak punya BroadcastChannel (dipakai Controller untuk sinkron cookie antar-tab)
if(typeof BroadcastChannel==='undefined'){window.BroadcastChannel=class{postMessage(){}addEventListener(){}removeEventListener(){}close(){}}}
// iOS < 16 tidak punya AbortSignal.timeout
if(typeof AbortSignal!=='undefined'&&!AbortSignal.timeout){AbortSignal.timeout=ms=>{const c=new AbortController();setTimeout(()=>c.abort(),ms);return c.signal}}
/* Roti Manis static Scramjet bootstrap: Netlify assets + public Wisp relays. */
(function () {
  // Anura's public static Scramjet project documents this exact Wisp URL.
  // The other entries are community-listed candidates; every endpoint is probed
  // before being selected and failures are reported to the embedding Roti page.
  const WISP_ENDPOINTS = [
    "wss://anura.pro/wisp/",
    "wss://wisp.xutilities.dev/",
    "wss://webmc.xyz/api/wisp/",
    "wss://holyunblocker.org/wisp/",
    "wss://fern.best/wisp/",
    "wss://eu-central.wisp.q13x.com/",
    "wss://se-asia.wisp.q13x.com/",
    "wss://us-east.wisp.q13x.com/",
    "wss://wisp.webmc.xyz/"
  ];

  function report(stage, extra = {}) {
    window.ROTI_SCRAMJET_STAGE = stage;
    window.dispatchEvent(new CustomEvent("roti-scramjet-stage", { detail: { stage, ...extra } }));
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-scramjet-src="${src}"]`);
      if (existing?.dataset.loaded === "true") return resolve();
      const script = existing || document.createElement("script");
      script.src = src;
      script.async = false;
      script.dataset.scramjetSrc = src;
      script.onload = () => { script.dataset.loaded = "true"; resolve(); };
      script.onerror = () => reject(new Error("Aset Scramjet gagal dimuat: " + src + ". Periksa hasil build Netlify."));
      if (!existing) document.head.appendChild(script);
    });
  }

  async function registerServiceWorker() {
    report("Mendaftarkan Service Worker Scramjet…");
    if (!("serviceWorker" in navigator)) throw new Error("Browser ini tidak mendukung Service Worker. Gunakan HTTPS dan browser terbaru.");
    const registration = await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
      type: "classic",
      updateViaCache: "none"
    });
    await withTimeout(navigator.serviceWorker.ready, 15000, "Aktivasi Service Worker");
    let worker = registration.active || navigator.serviceWorker.controller;
    if (!worker) {
      worker = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Service Worker terdaftar tetapi tidak aktif setelah 15 detik.")), 15000);
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          clearTimeout(timer);
          resolve(navigator.serviceWorker.controller || registration.active);
        }, { once: true });
      });
    }
    if (!worker || worker.state === "redundant") throw new Error("Service Worker Scramjet tidak aktif. Muat ulang situs setelah deploy Netlify selesai.");
    return worker;
  }

  function withTimeout(promise, ms, label) {
    let timer;
    return Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(label + " tidak selesai dalam " + ms / 1000 + " detik")), ms);
    })]).finally(() => clearTimeout(timer));
  }

  // Laporkan crash skrip browser Scramjet langsung ke Roti (tidak diam menunggu).
  window.addEventListener("error", (event) => {
    if (window.parent === window || !String(event.filename).includes("/scramjet/app.js")) return;
    window.parent.postMessage({ channel: "roti-scramjet", type: "error", stage: "memuat app.js", message: event.message }, "*");
  });

  // Satu per satu: alamat relay libcurl bersifat global, uji paralel saling menimpa.
  async function createWorkingTransport() {
    if (!window.LibcurlTransport?.LibcurlClient) throw new Error("Library Libcurl tidak tersedia (/libcurl/index.js).");
    const failures = [];
    const deadline = Date.now() + 50000;
    for (const endpoint of WISP_ENDPOINTS) {
      if (Date.now() > deadline) break;
      report("Menguji relay Wisp publik…", { endpoint });
      try {
        const client = new window.LibcurlTransport.LibcurlClient({ websocket: endpoint });
        await withTimeout(client.init(), 8000, "Inisialisasi relay");
        const probeText = await withTimeout((async () => {
          const response = await client.request(new URL("https://example.com/"), "GET", null, [["accept", "text/html"]], AbortSignal.timeout(5000));
          if (response.status < 200 || response.status >= 400) throw new Error("HTTP " + response.status);
          return new Response(response.body).text();
        })(), 6000, "Uji HTTPS");
        if (probeText.length < 40) throw new Error("uji HTTPS tidak mengembalikan isi halaman");
        window.ROTI_ACTIVE_WISP = endpoint;
        report("Relay Wisp terhubung.", { endpoint });
        return client;
      } catch (error) {
        failures.push(endpoint + " — " + (error?.message || "gagal terhubung"));
      }
    }
    throw new Error("Semua relay Wisp publik gagal diuji. Detail: " + failures.join(" | "));
  }

  window.initBootstrap = async function initBootstrap() {
    report("Memuat file inti Scramjet…");
    await loadScript("/scramjet/scramjet.js");
    await loadScript("/controller/controller.api.js");
    await loadScript("/utils/scramjet-utils.js");
    await loadScript("/libcurl/index.js");

    if (!window.$scramjetController?.Controller || !window.$scramjetUtils?.ManagedPlugin) {
      throw new Error("File Controller/Utils Scramjet termuat tetapi API tidak ditemukan. Versi aset tidak cocok.");
    }

    const serviceworker = await registerServiceWorker();
    const transport = await createWorkingTransport();
    const api = window.$scramjetController;
    api.config.injectPath = "/controller/controller.inject.js";
    api.config.wasmPath = "/scramjet/scramjet.wasm";
    api.config.scramjetPath = "/scramjet/scramjet.js";

    report("Menyalakan Controller Scramjet…");
    const controller = new api.Controller({ serviceworker, transport });
    await withTimeout(controller.wait(), 20000, "Jawaban Service Worker ke Controller");
    report("Controller Scramjet siap.");
    window.setInterval(() => {
      navigator.serviceWorker.controller?.postMessage("keepalive");
    }, 15000);
    return controller;
  };
})();
