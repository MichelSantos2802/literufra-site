import { auth, db } from "./firebase-config.js";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  collection,
  doc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

/* ==========================================================================
   Configurações Institucionais e Fallbacks
   ========================================================================== */

// Link oficial do Google Formulários de inscrição do LiterUFRA
const INSCRICAO_FORM_URL =
  "https://docs.google.com/forms/d/e/1FAIpQLSc8ggStzzzDjPug6HydapNhc9AeryyuFKz6p-TS2cWc6CJXow/viewform?usp=send_form";

// Atualize aqui o e-mail oficial exibido na seção Fale Conosco
const LITERUFRA_EMAIL = "literufra@ufra.edu.br";

const FALLBACK_LEITURA = {
  titulo: "Harry Potter e a Pedra Filosofal",
  autor: "J.K. Rowling",
  mes: "Dezembro",
  capaUrl: "",
  sinopse:
    "Um convite mágico para revisitar ou descobrir a jornada de Harry Potter em Hogwarts. Uma leitura envolvente, cheia de amizade e fantasia para celebrarmos juntos o encerramento do ano no clubinho!"
};

const FALLBACK_EVENTOS = [
  {
    id: "demo-1",
    isDemo: true,
    titulo: "Encontro Mensal - Dezembro",
    categoria: "Encontro Mensal",
    data: "2026-12-18",
    horario: "18:30",
    modalidade: "Presencial no Campus",
    local: "Biblioteca da UFRA • Campus Capitão Poço",
    descricao:
      "Nossa roda de conversa mensal sobre Harry Potter e a Pedra Filosofal. Traga suas anotações e trechos favoritos!"
  },
  {
    id: "demo-2",
    isDemo: true,
    titulo: "Diálogos Literários: Literatura Amazônica & Memórias",
    categoria: "Diálogos Literários",
    data: "2026-12-10",
    horario: "19:00",
    modalidade: "Online",
    local: "Transmissão via Google Meet (link nos grupos do clube)",
    descricao:
      "Conversa afetiva sobre narrativas da Amazônia, oralidade e autorias do Norte que encantam nossas estantes."
  },
  {
    id: "demo-3",
    isDemo: true,
    titulo: "Diálogos Literários: Mediação de Leitura na Universidade",
    categoria: "Diálogos Literários",
    data: "2026-12-14",
    horario: "16:00",
    modalidade: "Presencial no Campus",
    local: "Auditório Central — UFRA Capitão Poço",
    descricao:
      "Bate-papo aberto com convidados sobre formação de leitores, bibliotecas vivas e clubes de leitura comunitários."
  },
  {
    id: "demo-4",
    isDemo: true,
    titulo: "Feira Literária de Capitão Poço — Mesa de Clubes de Leitura",
    categoria: "Participação / Convidado",
    data: "2026-12-20",
    horario: "09:30",
    modalidade: "Presencial no Campus",
    local: "Praça Matriz de Capitão Poço",
    descricao:
      "O LiterUFRA participa como clube convidado compartilhando a trajetória de democratização da leitura desde 2021."
  }
];

const FALLBACK_GALERIA = [
  {
    id: "demo-g1",
    isDemo: true,
    titulo: "Encontro Mensal na Biblioteca do Campus Capitão Poço",
    data: "2026-11-22",
    imagemUrl: ""
  },
  {
    id: "demo-g2",
    isDemo: true,
    titulo: "Roda de Conversa — Diálogos Literários",
    data: "2026-10-18",
    imagemUrl: ""
  },
  {
    id: "demo-g3",
    isDemo: true,
    titulo: "Ação Cultural e Troca de Livros no Campus",
    data: "2026-09-14",
    imagemUrl: ""
  }
];

const FALLBACK_LIVROS = [
  {
    id: "demo-l1",
    isDemo: true,
    titulo: "Torto Arado",
    autor: "Itamar Vieira Junior",
    mesAno: "Novembro / 2024",
    capaUrl: ""
  },
  {
    id: "demo-l2",
    isDemo: true,
    titulo: "A Hora da Estrela",
    autor: "Clarice Lispector",
    mesAno: "Outubro / 2024",
    capaUrl: ""
  },
  {
    id: "demo-l3",
    isDemo: true,
    titulo: "Capitães da Areia",
    autor: "Jorge Amado",
    mesAno: "Setembro / 2024",
    capaUrl: ""
  },
  {
    id: "demo-l4",
    isDemo: true,
    titulo: "Vidas Secas",
    autor: "Graciliano Ramos",
    mesAno: "Agosto / 2024",
    capaUrl: ""
  },
  {
    id: "demo-l5",
    isDemo: true,
    titulo: "Quarto de Despejo",
    autor: "Carolina Maria de Jesus",
    mesAno: "Julho / 2024",
    capaUrl: ""
  }
];

/* ==========================================================================
   Estado da Aplicação
   ========================================================================== */

const state = {
  user: null,
  leituraAtual: { ...FALLBACK_LEITURA },
  eventosFirestore: [],
  livrosFirestore: [],
  galeriaFirestore: [],
  mensagensFirestore: [],
  eventosLoaded: false,
  livrosLoaded: false,
  galeriaLoaded: false,
  mensagensLoaded: false,
  activeFilter: "Todos",
  estanteQuery: "",
  adminPanelVisible: true,
  pendingDeleteAction: null,
  lightboxIndex: -1,
  unsubscribeMensagens: null
};

/* ==========================================================================
   Utilitários Seguros e Formatação
   ========================================================================== */

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sanitizeUrl(url = "") {
  const trimmed = String(url || "").trim();
  if (!trimmed) return "";
  if (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("data:image/")
  ) {
    return trimmed;
  }
  return "";
}

function isHttpUrl(value = "") {
  const trimmed = String(value || "").trim();
  return trimmed.startsWith("https://") || trimmed.startsWith("http://");
}

function createBookFallbackSvg(titulo = "LiterUFRA", autor = "Clube de Leitura", variantIndex = 0) {
  const palettes = [
    { bg: "#1B4329", accent: "#A65B32", border: "#4E8B5E", text: "#F7F6F0" },
    { bg: "#2B563A", accent: "#D9A066", border: "#76A984", text: "#F7F6F0" },
    { bg: "#7C4224", accent: "#E3C9A8", border: "#C4845E", text: "#F7F6F0" },
    { bg: "#243B32", accent: "#4E8B5E", border: "#A65B32", text: "#F7F6F0" },
    { bg: "#3B523F", accent: "#C98558", border: "#8FB89A", text: "#F7F6F0" }
  ];
  const palette = palettes[Math.abs(variantIndex) % palettes.length];
  const cleanTitle = String(titulo || "Leitura LiterUFRA").trim();
  const cleanAuthor = String(autor || "LiterUFRA").trim();

  // Quebra simples do título em até 3 linhas curtas para caber no SVG
  const words = cleanTitle.split(/\s+/);
  const lines = [];
  let currentLine = "";
  for (const word of words) {
    if ((currentLine + " " + word).trim().length <= 16) {
      currentLine = (currentLine + " " + word).trim();
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
      if (lines.length === 2) break;
    }
  }
  if (currentLine && lines.length < 3) lines.push(currentLine);

  const safeLines = lines.map((l) => escapeHtml(l.slice(0, 18)));
  const safeAuthor = escapeHtml(cleanAuthor.slice(0, 22));

  const titleSvg = safeLines
    .map(
      (line, idx) =>
        `<text x="100" y="${128 + idx * 24}" text-anchor="middle" fill="${palette.text}" font-family="Georgia, serif" font-size="17" font-weight="700">${line}</text>`
    )
    .join("");

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300" width="200" height="300">
      <rect width="200" height="300" fill="${palette.bg}" />
      <rect x="12" y="12" width="176" height="276" rx="6" fill="none" stroke="${palette.border}" stroke-width="1.5" opacity="0.7" />
      <rect x="0" y="0" width="14" height="300" fill="#000000" opacity="0.16" />
      <circle cx="100" cy="64" r="18" fill="${palette.accent}" opacity="0.22" />
      <path d="M88 67 C94 62, 100 62, 100 68 C100 62, 106 62, 112 67 M100 54 C104 49, 110 47, 112 43 C106 44, 100 48, 100 54 Z" stroke="${palette.text}" stroke-width="2" fill="none" stroke-linecap="round" />
      <line x1="65" y1="98" x2="135" y2="98" stroke="${palette.accent}" stroke-width="2" />
      ${titleSvg}
      <line x1="78" y1="214" x2="122" y2="214" stroke="${palette.accent}" stroke-width="1.5" opacity="0.8" />
      <text x="100" y="238" text-anchor="middle" fill="${palette.text}" font-family="sans-serif" font-size="11" opacity="0.88">${safeAuthor}</text>
      <text x="100" y="272" text-anchor="middle" fill="${palette.accent}" font-family="sans-serif" font-size="9" letter-spacing="2" font-weight="700">LITERUFRA</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function formatEventDate(dateStr = "") {
  if (!dateStr) return { formatted: "Data a definir", day: "--", monthShort: "MÊS" };
  const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) {
    return { formatted: dateStr, day: "★", monthShort: "EVENTO" };
  }
  const [, year, month, day] = match;
  const dateObj = new Date(Number(year), Number(month) - 1, Number(day));
  const monthsFull = [
    "janeiro", "fevereiro", "março", "abril", "maio", "junho",
    "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"
  ];
  const monthsShort = [
    "JAN", "FEV", "MAR", "ABR", "MAI", "JUN",
    "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"
  ];
  const mIndex = dateObj.getMonth();
  return {
    formatted: `${Number(day)} de ${monthsFull[mIndex]} de ${year}`,
    day: String(day).padStart(2, "0"),
    monthShort: monthsShort[mIndex]
  };
}

function formatTime(timeStr = "") {
  if (!timeStr) return "Horário a definir";
  const match = String(timeStr).match(/^(\d{2}):(\d{2})/);
  if (match) {
    return `${match[1]}h${match[2]}`;
  }
  return timeStr;
}

function createGalleryFallbackSvg(titulo = "Registro LiterUFRA", dataLabel = "", variantIndex = 0) {
  const scenes = [
    { bg: "#EFECE1", hill: "#DCE5D5", accent: "#1B4329", secondary: "#A65B32" },
    { bg: "#E9E5D6", hill: "#D5DFCE", accent: "#4E8B5E", secondary: "#1B4329" },
    { bg: "#F1EEE4", hill: "#E2DCC8", accent: "#7A8B53", secondary: "#A65B32" }
  ];
  const palette = scenes[Math.abs(variantIndex) % scenes.length];
  const safeTitle = escapeHtml(String(titulo || "Memórias do LiterUFRA").slice(0, 38));
  const safeDate = escapeHtml(String(dataLabel || "UFRA Capitão Poço"));

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
      <rect width="640" height="480" fill="${palette.bg}" />
      <path d="M0 360 Q180 300 360 348 T640 326 L640 480 L0 480 Z" fill="${palette.hill}" />
      <rect x="28" y="28" width="584" height="424" rx="18" fill="none" stroke="${palette.accent}" stroke-width="1.5" opacity="0.25" />
      <!-- Ramo superior esquerdo -->
      <path d="M36 42 C82 64, 114 98, 138 142" stroke="#1B4329" stroke-width="2.5" stroke-linecap="round" opacity="0.35"/>
      <path d="M68 64 C96 42, 132 48, 146 72 C118 86, 88 82, 68 64 Z" fill="#4E8B5E" opacity="0.45"/>
      <path d="M98 98 C72 114, 66 146, 90 162 C112 146, 116 118, 98 98 Z" fill="#7A8B53" opacity="0.45"/>
      <!-- Ilustração central: câmera/livro editorial -->
      <circle cx="320" cy="204" r="66" fill="#FFFFFF" opacity="0.88" />
      <path d="M276 220 C294 206, 308 206, 320 220 C332 206, 346 206, 364 220 L360 242 C344 232, 330 232, 320 242 C310 232, 296 232, 280 242 Z" fill="${palette.accent}" opacity="0.92" />
      <path d="M320 198 C326 176, 346 164, 360 156 C340 160, 322 172, 320 198 Z" fill="#4E8B5E" />
      <circle cx="320" cy="184" r="10" fill="${palette.secondary}" opacity="0.9" />
      <!-- Texto -->
      <text x="320" y="316" text-anchor="middle" fill="#1B4329" font-family="Georgia, serif" font-size="22" font-weight="700">${safeTitle}</text>
      <text x="320" y="348" text-anchor="middle" fill="#515D54" font-family="sans-serif" font-size="14" font-weight="600">${safeDate}</text>
      <text x="320" y="408" text-anchor="middle" fill="${palette.secondary}" font-family="sans-serif" font-size="12" letter-spacing="3" font-weight="700">REGISTRO • LITERUFRA</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function formatTimestamp(ts) {
  if (!ts) return "Agora mesmo";
  const dateObj =
    typeof ts.toDate === "function"
      ? ts.toDate()
      : ts.seconds
      ? new Date(ts.seconds * 1000)
      : new Date(ts);
  if (Number.isNaN(dateObj.getTime())) return "Data indisponível";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(dateObj);
}

function normalizeEventCategory(categoria = "") {
  const raw = String(categoria || "").trim();
  if (raw === "Diálogos" || raw === "Diálogos Literários") {
    return "Diálogos Literários";
  }
  if (raw === "Participação / Convidado") {
    return "Participação / Convidado";
  }
  return "Encontro Mensal";
}

function getCategoryClass(categoria = "") {
  const normalized = normalizeEventCategory(categoria);
  switch (normalized) {
    case "Encontro Mensal":
      return "cat-encontro-mensal";
    case "Diálogos Literários":
      return "cat-dialogos-literarios";
    case "Participação / Convidado":
      return "cat-participacao-convidado";
    default:
      return "cat-encontro-mensal";
  }
}

function getFirebaseErrorMessage(error) {
  const code = error?.code || "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "E-mail ou senha incorretos.";
    case "auth/invalid-email":
      return "O formato do e-mail informado não é válido.";
    case "auth/user-disabled":
      return "Esta conta administrativa está desativada.";
    case "auth/too-many-requests":
      return "Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.";
    case "auth/network-request-failed":
      return "Falha de conexão com a internet.";
    case "permission-denied":
      return "Permissão negada no Firestore. Verifique se as regras de segurança permitem escrita para usuárias autenticadas.";
    default:
      console.error("[LiterUFRA Firebase Error]", code || error);
      return "Não foi possível concluir a operação. Tente novamente em instantes.";
  }
}

/* ==========================================================================
   Notificações Toast & Modais
   ========================================================================== */

function showToast(message, type = "success") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  const styles =
    type === "error"
      ? "bg-red-700 text-white border-red-800"
      : type === "info"
      ? "bg-brand-dark text-brand-cream border-brand-leaf/40"
      : "bg-brand-dark text-white border-emerald-400/30";

  const icon =
    type === "error"
      ? `<svg class="w-4 h-4 shrink-0 text-red-200" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`
      : `<svg class="w-4 h-4 shrink-0 text-emerald-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>`;

  toast.className = `toast-animate pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-2xl border shadow-xl text-sm font-medium ${styles}`;
  toast.innerHTML = `${icon}<span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);

  window.setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(8px)";
    toast.style.transition = "all 0.25s ease";
    window.setTimeout(() => toast.remove(), 260);
  }, 3600);
}

function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.classList.add("hidden");
  document.body.style.overflow = "";
}

function openConfirmDelete(message, onConfirm) {
  const msgEl = document.getElementById("confirm-modal-message");
  if (msgEl) msgEl.textContent = message;
  state.pendingDeleteAction = onConfirm;
  openModal("confirm-modal");
}

/* ==========================================================================
   Renderização: Leitura do Mês
   ========================================================================== */

function applyBookImage(imgEl, capaUrl, titulo, autor, variantIndex = 0) {
  if (!imgEl) return;
  const fallbackSrc = createBookFallbackSvg(titulo, autor, variantIndex);
  const safeCapa = sanitizeUrl(capaUrl);

  imgEl.onerror = () => {
    imgEl.onerror = null;
    imgEl.src = fallbackSrc;
  };
  imgEl.src = safeCapa || fallbackSrc;
}

function renderLeituraAtual(data) {
  const leitura = {
    titulo: data?.titulo?.trim() || FALLBACK_LEITURA.titulo,
    autor: data?.autor?.trim() || FALLBACK_LEITURA.autor,
    mes: data?.mes?.trim() || FALLBACK_LEITURA.mes,
    capaUrl: data?.capaUrl?.trim() || "",
    sinopse: data?.sinopse?.trim() || FALLBACK_LEITURA.sinopse
  };

  state.leituraAtual = leitura;

  const tituloEl = document.getElementById("leitura-titulo");
  const autorEl = document.getElementById("leitura-autor");
  const mesBadgeEl = document.getElementById("leitura-mes-badge");
  const sinopseEl = document.getElementById("leitura-sinopse");
  const capaImgEl = document.getElementById("leitura-capa-img");

  if (tituloEl) tituloEl.textContent = leitura.titulo;
  if (autorEl) autorEl.textContent = leitura.autor;
  if (mesBadgeEl) mesBadgeEl.textContent = leitura.mes;
  if (sinopseEl) sinopseEl.textContent = leitura.sinopse;
  if (capaImgEl) {
    capaImgEl.alt = `Capa do livro ${leitura.titulo}`;
    applyBookImage(capaImgEl, leitura.capaUrl, leitura.titulo, leitura.autor, 0);
  }

  // Sincroniza o formulário do painel administrativo se não estiver sendo editado ativamente
  populateLeituraAdminForm(leitura);
}

function populateLeituraAdminForm(leitura) {
  const tituloInput = document.getElementById("leitura-titulo-input");
  const autorInput = document.getElementById("leitura-autor-input");
  const mesInput = document.getElementById("leitura-mes-input");
  const capaInput = document.getElementById("leitura-capa-input");
  const sinopseInput = document.getElementById("leitura-sinopse-input");
  const previewImg = document.getElementById("admin-leitura-preview");

  if (tituloInput) tituloInput.value = leitura.titulo || "";
  if (autorInput) autorInput.value = leitura.autor || "";
  if (mesInput) mesInput.value = leitura.mes || "";
  if (capaInput) capaInput.value = leitura.capaUrl || "";
  if (sinopseInput) sinopseInput.value = leitura.sinopse || "";
  if (previewImg) {
    applyBookImage(previewImg, leitura.capaUrl, leitura.titulo, leitura.autor, 0);
  }
}

/* ==========================================================================
   Renderização: Nossos Encontros & Eventos
   ========================================================================== */

function getEventosParaExibicao() {
  if (state.eventosFirestore.length > 0) {
    return state.eventosFirestore;
  }
  return FALLBACK_EVENTOS;
}

function createEventBotanicalIllustration(categoria = "") {
  const normalized = normalizeEventCategory(categoria);
  const accent =
    normalized === "Diálogos Literários"
      ? "#4E8B5E"
      : normalized === "Participação / Convidado"
      ? "#A65B32"
      : "#1B4329";

  return `
    <div class="event-botanical-header h-36 px-4 pt-3 pb-2 flex items-center justify-center">
      <!-- Folhas botânicas canto superior esquerdo -->
      <svg aria-hidden="true" class="pointer-events-none absolute -top-2 -left-2 w-20 h-20 opacity-50" viewBox="0 0 90 90" fill="none">
        <path d="M4 6 C22 18, 36 32, 48 52" stroke="#1B4329" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M18 18 C30 8, 44 10, 50 22 C38 28, 26 26, 18 18 Z" fill="#4E8B5E"/>
        <path d="M28 32 C16 38, 12 52, 22 60 C32 54, 34 42, 28 32 Z" fill="#7A8B53"/>
        <path d="M36 42 C48 36, 60 40, 64 52 C52 56, 42 52, 36 42 Z" fill="#4E8B5E" opacity="0.75"/>
      </svg>

      <!-- Folhas botânicas canto superior direito -->
      <svg aria-hidden="true" class="pointer-events-none absolute -top-2 -right-2 w-20 h-20 opacity-50" viewBox="0 0 90 90" fill="none">
        <path d="M86 6 C68 18, 54 32, 42 52" stroke="#1B4329" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M72 18 C60 8, 46 10, 40 22 C52 28, 64 26, 72 18 Z" fill="#4E8B5E"/>
        <path d="M62 32 C74 38, 78 52, 68 60 C58 54, 56 42, 62 32 Z" fill="#7A8B53"/>
        <path d="M54 42 C42 36, 30 40, 26 52 C38 56, 48 52, 54 42 Z" fill="#4E8B5E" opacity="0.75"/>
      </svg>

      <!-- Ilustração editorial central: roda de leitura e conversa -->
      <svg aria-hidden="true" class="relative z-10 w-44 h-28" viewBox="0 0 210 125" fill="none">
        <!-- Base suave -->
        <ellipse cx="105" cy="111" rx="76" ry="8" fill="#E2DCC8" />

        <!-- Balão de conversa sutil ao topo -->
        <rect x="78" y="10" width="54" height="22" rx="11" fill="#FFFFFF" stroke="#1B4329" stroke-width="1.5" opacity="0.95"/>
        <path d="M100 32 L105 39 L110 32" fill="#FFFFFF" stroke="#1B4329" stroke-width="1.5" stroke-linejoin="round"/>
        <circle cx="94" cy="21" r="2.2" fill="${accent}"/>
        <circle cx="105" cy="21" r="2.2" fill="#4E8B5E"/>
        <circle cx="116" cy="21" r="2.2" fill="#A65B32"/>

        <!-- Leitor(a) à esquerda -->
        <circle cx="58" cy="54" r="10" fill="#A65B32" opacity="0.9"/>
        <path d="M40 94 C40 76, 48 68, 58 68 C68 68, 76 76, 76 94 Z" fill="#4E8B5E"/>
        <!-- Livro na mão esquerda -->
        <path d="M52 80 L64 77 L74 82 L62 86 Z" fill="#FFFFFF" stroke="#1B4329" stroke-width="1.4" stroke-linejoin="round"/>

        <!-- Leitor(a) à direita -->
        <circle cx="152" cy="54" r="10" fill="#1B4329" opacity="0.9"/>
        <path d="M134 94 C134 76, 142 68, 152 68 C162 68, 170 76, 170 94 Z" fill="#7A8B53"/>
        <!-- Livro na mão direita -->
        <path d="M158 80 L146 77 L136 82 L148 86 Z" fill="#FFFFFF" stroke="#1B4329" stroke-width="1.4" stroke-linejoin="round"/>

        <!-- Leitor(a) central em destaque com livro aberto -->
        <circle cx="105" cy="56" r="11" fill="#1B4329"/>
        <path d="M84 102 C84 82, 93 72, 105 72 C117 72, 126 82, 126 102 Z" fill="${accent}"/>
        <!-- Livro aberto central -->
        <path d="M84 95 C92 90, 99 90, 105 95 C111 90, 118 90, 126 95 L124 106 C117 102, 110 102, 105 106 C100 102, 93 102, 86 106 Z" fill="#FFFFFF" stroke="#1B4329" stroke-width="1.6" stroke-linejoin="round"/>
        <line x1="105" y1="95" x2="105" y2="106" stroke="#1B4329" stroke-width="1.4"/>
      </svg>
    </div>
  `;
}

function renderEventos() {
  const grid = document.getElementById("eventos-grid");
  const convidadosGrid = document.getElementById("eventos-convidados-grid");
  if (!grid) return;

  const allEventos = getEventosParaExibicao();
  const eventosClube = allEventos.filter(
    (ev) => normalizeEventCategory(ev.categoria) !== "Participação / Convidado"
  );
  const eventosConvidados = allEventos.filter(
    (ev) => normalizeEventCategory(ev.categoria) === "Participação / Convidado"
  );

  const filtrados =
    state.activeFilter === "Todos"
      ? eventosClube
      : eventosClube.filter(
          (ev) => normalizeEventCategory(ev.categoria) === state.activeFilter
        );

  if (filtrados.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full bg-white rounded-3xl border border-brand-dark/10 p-10 text-center">
        <p class="font-serif text-xl font-bold text-brand-dark">Nenhum evento nesta categoria no momento</p>
        <p class="text-sm text-brand-muted mt-2">Selecione "Todos" para conferir toda a programação organizada pelo LiterUFRA.</p>
      </div>
    `;
  } else {
    grid.innerHTML = filtrados
      .map((ev) => {
        const categoriaNorm = normalizeEventCategory(ev.categoria);
        const dateInfo = formatEventDate(ev.data);
        const horarioLabel = ev.horario ? String(ev.horario).slice(0, 5) : "A definir";
        const localRaw = ev.local || ev.localOuLink || "";
        const safeLink = isHttpUrl(localRaw) ? sanitizeUrl(localRaw) : "";
        const modalidadeLabel = ev.modalidade || "Presencial no Campus";

        const adminDeleteBtn =
          state.user && !ev.isDemo
            ? `<button type="button" data-delete-evento="${escapeHtml(ev.id)}" data-item-title="${escapeHtml(ev.titulo)}" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-600 text-red-700 hover:text-white text-[11px] font-semibold border border-red-200 transition">
                 Excluir
               </button>`
            : "";

        const linkRow = safeLink
          ? `<a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer" class="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#A65B32] hover:text-[#8C4A26] underline underline-offset-2">Acessar sala ↗</a>`
          : "";

        return `
          <article class="event-editorial-card flex flex-col justify-between">
            <div>
              <!-- Topo ilustrado editorial botânico -->
              ${createEventBotanicalIllustration(categoriaNorm)}

              <!-- Corpo branco do card -->
              <div class="p-5 bg-white">
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border mb-2.5 ${getCategoryClass(categoriaNorm)}">
                  ${escapeHtml(categoriaNorm)}
                </span>
                <h3 class="font-serif text-lg font-bold text-[#1B4329] leading-snug">
                  ${escapeHtml(ev.titulo)}
                </h3>

                <!-- Data e horário com ícone de calendário -->
                <div class="mt-3 flex items-center gap-2 text-xs text-[#515D54] font-medium">
                  <svg class="w-4 h-4 text-[#4E8B5E] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <span>${escapeHtml(dateInfo.formatted)} | ${escapeHtml(horarioLabel)}</span>
                </div>

                ${
                  ev.descricao
                    ? `<p class="mt-2.5 text-xs text-[#515D54] leading-relaxed line-clamp-2">${escapeHtml(ev.descricao)}</p>`
                    : ""
                }
              </div>
            </div>

            <!-- Rodapé do card: pílula bege-clara (#EFECE1) de modalidade + ações -->
            <div class="px-5 pb-5 pt-1 bg-white">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EFECE1] text-[#1B4329] text-xs font-semibold border border-[#1B4329]/10">
                  <svg class="w-3.5 h-3.5 text-[#A65B32] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <span>${escapeHtml(modalidadeLabel)}</span>
                </span>
                ${adminDeleteBtn}
              </div>
              ${linkRow}
            </div>
          </article>
        `;
      })
      .join("");
  }

  // Renderiza área secundária discreta: Participações & Eventos Convidados
  if (!convidadosGrid) return;

  if (eventosConvidados.length === 0) {
    convidadosGrid.innerHTML = `
      <div class="col-span-full rounded-2xl bg-white/80 border border-dashed border-[#1B4329]/15 p-5 text-xs sm:text-sm text-[#515D54]">
        Nenhuma participação como convidado agendada no momento. Acompanhe nossas redes para novas parcerias!
      </div>
    `;
    return;
  }

  convidadosGrid.innerHTML = eventosConvidados
    .map((ev) => {
      const dateInfo = formatEventDate(ev.data);
      const horarioLabel = ev.horario ? String(ev.horario).slice(0, 5) : "A definir";
      const localRaw = ev.local || ev.localOuLink || "";
      const safeLink = isHttpUrl(localRaw) ? sanitizeUrl(localRaw) : "";
      const modalidadeLabel = ev.modalidade || "Presencial no Campus";

      const adminDeleteBtn =
        state.user && !ev.isDemo
          ? `<button type="button" data-delete-evento="${escapeHtml(ev.id)}" data-item-title="${escapeHtml(ev.titulo)}" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-600 text-red-700 hover:text-white text-[11px] font-semibold border border-red-200 transition">
               Excluir
             </button>`
          : "";

      const localText = safeLink
        ? `<a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer" class="text-[#A65B32] hover:underline font-semibold">Acessar link ↗</a>`
        : escapeHtml(localRaw);

      return `
        <article class="guest-event-card p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div>
            <div class="flex items-start justify-between gap-3">
              <h4 class="font-serif text-base font-bold text-[#1B4329] leading-snug">${escapeHtml(ev.titulo)}</h4>
              ${adminDeleteBtn}
            </div>
            <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#515D54]">
              <span class="inline-flex items-center gap-1.5 font-medium">
                <svg class="w-3.5 h-3.5 text-[#4E8B5E]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                ${escapeHtml(dateInfo.formatted)} | ${escapeHtml(horarioLabel)}
              </span>
              <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EFECE1] text-[#1B4329] font-semibold">
                <svg class="w-3 h-3 text-[#A65B32]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                ${escapeHtml(modalidadeLabel)}
              </span>
            </div>
            ${
              ev.descricao
                ? `<p class="mt-2 text-xs text-[#515D54] leading-relaxed line-clamp-2">${escapeHtml(ev.descricao)}</p>`
                : ""
            }
          </div>
          ${localText ? `<p class="text-[11px] text-[#515D54] border-t border-[#1B4329]/8 pt-2">${localText}</p>` : ""}
        </article>
      `;
    })
    .join("");
}

function renderAdminEventosList() {
  const listEl = document.getElementById("admin-eventos-list");
  const countEl = document.getElementById("admin-eventos-count");
  if (!listEl) return;

  const eventos = state.eventosFirestore;
  if (countEl) {
    countEl.textContent = `${eventos.length} ${eventos.length === 1 ? "item" : "itens"}`;
  }

  if (eventos.length === 0) {
    listEl.innerHTML = `
      <div class="rounded-2xl bg-brand-cream border border-dashed border-brand-dark/20 p-5 text-sm text-brand-muted">
        Nenhum evento salvo no Firestore ainda. O site está exibindo exemplos iniciais. Publique o primeiro evento ao lado para substituí-los!
      </div>
    `;
    return;
  }

  listEl.innerHTML = eventos
    .map((ev) => {
      const dateInfo = formatEventDate(ev.data);
      return `
        <div class="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-brand-cream/70 border border-brand-dark/10">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5 mb-1">
              <span class="text-[11px] font-bold px-2 py-0.5 rounded-full border ${getCategoryClass(ev.categoria)}">${escapeHtml(ev.categoria)}</span>
              <span class="text-[11px] text-brand-muted">${escapeHtml(dateInfo.formatted)} • ${escapeHtml(formatTime(ev.horario))}</span>
            </div>
            <p class="text-sm font-bold text-brand-dark truncate">${escapeHtml(ev.titulo)}</p>
            <p class="text-xs text-brand-muted truncate">${escapeHtml(ev.modalidade)} — ${escapeHtml(ev.local || "")}</p>
          </div>
          <button type="button" data-delete-evento="${escapeHtml(ev.id)}" data-item-title="${escapeHtml(ev.titulo)}" class="shrink-0 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-600 text-red-700 hover:text-white text-xs font-semibold border border-red-200 transition">
            Excluir
          </button>
        </div>
      `;
    })
    .join("");
}

/* ==========================================================================
   Renderização: Nossa Estante (acervo_livros)
   ========================================================================== */

function getLivrosParaExibicao() {
  if (state.livrosFirestore.length > 0) {
    return state.livrosFirestore;
  }
  return FALLBACK_LIVROS;
}

function renderEstante() {
  const grid = document.getElementById("estante-grid");
  if (!grid) return;

  const queryText = state.estanteQuery.trim().toLowerCase();
  const allLivros = getLivrosParaExibicao();
  const filtrados = queryText
    ? allLivros.filter(
        (livro) =>
          String(livro.titulo || "").toLowerCase().includes(queryText) ||
          String(livro.autor || "").toLowerCase().includes(queryText) ||
          String(livro.mesAno || "").toLowerCase().includes(queryText)
      )
    : allLivros;

  if (filtrados.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full bg-white rounded-3xl border border-brand-dark/10 p-10 text-center">
        <p class="font-serif text-xl font-bold text-brand-dark">Nenhuma obra encontrada</p>
        <p class="text-sm text-brand-muted mt-1.5">Tente buscar por outro título ou nome de autor(a).</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtrados
    .map((livro, idx) => {
      const fallbackSvg = createBookFallbackSvg(livro.titulo, livro.autor, idx);
      const safeCover = sanitizeUrl(livro.capaUrl) || fallbackSvg;
      const adminDeleteBtn =
        state.user && !livro.isDemo
          ? `<button type="button" data-delete-livro="${escapeHtml(livro.id)}" data-item-title="${escapeHtml(livro.titulo)}" title="Remover livro da estante" class="absolute top-2.5 right-2.5 z-10 p-1.5 rounded-lg bg-red-600/95 hover:bg-red-700 text-white shadow-md transition">
               <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                 <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
               </svg>
             </button>`
          : "";

      return `
        <article class="book-card group flex flex-col">
          <div class="relative aspect-[2/3] book-cover-frame bg-brand-creamAlt mb-3.5">
            ${adminDeleteBtn}
            <img
              src="${escapeHtml(safeCover)}"
              alt="Capa do livro ${escapeHtml(livro.titulo)}"
              loading="lazy"
              data-fallback-title="${escapeHtml(livro.titulo)}"
              data-fallback-author="${escapeHtml(livro.autor)}"
              data-fallback-idx="${idx}"
              class="estante-cover-img w-full h-full object-cover"
            />
          </div>
          <span class="inline-block w-fit text-[11px] font-semibold text-brand-terracotta bg-brand-terracotta/10 px-2.5 py-0.5 rounded-full mb-1.5">
            ${escapeHtml(livro.mesAno || "Acervo LiterUFRA")}
          </span>
          <h3 class="font-serif font-bold text-brand-dark text-base leading-snug group-hover:text-brand-terracotta transition-colors">
            ${escapeHtml(livro.titulo)}
          </h3>
          <p class="text-xs text-brand-muted mt-0.5">${escapeHtml(livro.autor)}</p>
        </article>
      `;
    })
    .join("");

  // Fallback resiliente caso alguma URL externa de capa falhe ao carregar
  grid.querySelectorAll(".estante-cover-img").forEach((img) => {
    img.addEventListener(
      "error",
      () => {
        img.src = createBookFallbackSvg(
          img.dataset.fallbackTitle,
          img.dataset.fallbackAuthor,
          Number(img.dataset.fallbackIdx || 0)
        );
      },
      { once: true }
    );
  });
}

function renderAdminLivrosList() {
  const listEl = document.getElementById("admin-livros-list");
  const countEl = document.getElementById("admin-livros-count");
  if (!listEl) return;

  const livros = state.livrosFirestore;
  if (countEl) {
    countEl.textContent = `${livros.length} ${livros.length === 1 ? "livro" : "livros"}`;
  }

  if (livros.length === 0) {
    listEl.innerHTML = `
      <div class="rounded-2xl bg-brand-cream border border-dashed border-brand-dark/20 p-5 text-sm text-brand-muted">
        Nenhum livro salvo no Firestore ainda. O site está exibindo exemplos iniciais. Cadastre a primeira obra ao lado!
      </div>
    `;
    return;
  }

  listEl.innerHTML = livros
    .map((livro, idx) => {
      const fallbackSvg = createBookFallbackSvg(livro.titulo, livro.autor, idx);
      const safeCover = sanitizeUrl(livro.capaUrl) || fallbackSvg;
      return `
        <div class="flex items-center justify-between gap-3 p-3 rounded-2xl bg-brand-cream/70 border border-brand-dark/10">
          <div class="flex items-center gap-3 min-w-0">
            <img src="${escapeHtml(safeCover)}" alt="" class="w-10 h-14 rounded-md object-cover shrink-0 border border-brand-dark/10 bg-brand-creamAlt" />
            <div class="min-w-0">
              <p class="text-sm font-bold text-brand-dark truncate">${escapeHtml(livro.titulo)}</p>
              <p class="text-xs text-brand-muted truncate">${escapeHtml(livro.autor)} • ${escapeHtml(livro.mesAno)}</p>
            </div>
          </div>
          <button type="button" data-delete-livro="${escapeHtml(livro.id)}" data-item-title="${escapeHtml(livro.titulo)}" class="shrink-0 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-600 text-red-700 hover:text-white text-xs font-semibold border border-red-200 transition">
            Excluir
          </button>
        </div>
      `;
    })
    .join("");
}

/* ==========================================================================
   Assinaturas em Tempo Real com Cloud Firestore
   ========================================================================== */

function initFirestoreListeners() {
  // 1. Leitura do Mês: leitura_atual / atual
  const leituraRef = doc(db, "leitura_atual", "atual");
  onSnapshot(
    leituraRef,
    (snapshot) => {
      if (snapshot.exists()) {
        renderLeituraAtual(snapshot.data());
      } else {
        renderLeituraAtual(FALLBACK_LEITURA);
      }
    },
    () => {
      // Mantém fallback gracioso sem poluir console em caso de offline/permissão
      renderLeituraAtual(FALLBACK_LEITURA);
    }
  );

  // 2. Eventos: coleção eventos
  const eventosRef = collection(db, "eventos");
  onSnapshot(
    eventosRef,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data()
      }));

      // Ordena por data do evento (mais próximos / recentes primeiro) com fallback por createdAt
      items.sort((a, b) => {
        const dateA = a.data || "";
        const dateB = b.data || "";
        if (dateA !== dateB) return dateA.localeCompare(dateB);
        const tsA = a.createdAt?.seconds || 0;
        const tsB = b.createdAt?.seconds || 0;
        return tsB - tsA;
      });

      state.eventosFirestore = items;
      state.eventosLoaded = true;
      renderEventos();
      renderAdminEventosList();
    },
    () => {
      state.eventosLoaded = true;
      renderEventos();
      renderAdminEventosList();
    }
  );

  // 3. Acervo / Nossa Estante: coleção acervo_livros
  const livrosRef = collection(db, "acervo_livros");
  onSnapshot(
    livrosRef,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data()
      }));

      // Mais recentes cadastrados primeiro
      items.sort((a, b) => {
        const tsA = a.createdAt?.seconds || 0;
        const tsB = b.createdAt?.seconds || 0;
        if (tsA !== tsB) return tsB - tsA;
        return String(a.titulo || "").localeCompare(String(b.titulo || ""));
      });

      state.livrosFirestore = items;
      state.livrosLoaded = true;
      renderEstante();
      renderAdminLivrosList();
    },
    () => {
      state.livrosLoaded = true;
      renderEstante();
      renderAdminLivrosList();
    }
  );

  // 4. Galeria de Fotos: coleção galeria_fotos
  const galeriaRef = collection(db, "galeria_fotos");
  onSnapshot(
    galeriaRef,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data()
      }));

      items.sort((a, b) => {
        const dateA = a.data || "";
        const dateB = b.data || "";
        if (dateA !== dateB) return dateB.localeCompare(dateA);
        const tsA = a.createdAt?.seconds || 0;
        const tsB = b.createdAt?.seconds || 0;
        return tsB - tsA;
      });

      state.galeriaFirestore = items;
      state.galeriaLoaded = true;
      renderGaleria();
      renderAdminGaleriaList();
    },
    () => {
      state.galeriaLoaded = true;
      renderGaleria();
      renderAdminGaleriaList();
    }
  );
}

/* ==========================================================================
   Renderização: Galeria de Fotos & Lightbox
   ========================================================================== */

function getGaleriaParaExibicao() {
  if (state.galeriaFirestore.length > 0) {
    return state.galeriaFirestore;
  }
  return FALLBACK_GALERIA;
}

function applyGalleryImage(imgEl, imagemUrl, titulo, dataFormatted, idx = 0) {
  if (!imgEl) return;
  const fallbackSrc = createGalleryFallbackSvg(titulo, dataFormatted, idx);
  const safeSrc = sanitizeUrl(imagemUrl);
  imgEl.onerror = () => {
    imgEl.onerror = null;
    imgEl.src = fallbackSrc;
  };
  imgEl.src = safeSrc || fallbackSrc;
}

function renderGaleria() {
  const grid = document.getElementById("galeria-grid");
  if (!grid) return;

  const fotos = getGaleriaParaExibicao();
  grid.innerHTML = fotos
    .map((foto, idx) => {
      const dateInfo = formatEventDate(foto.data);
      const fallbackSrc = createGalleryFallbackSvg(foto.titulo, dateInfo.formatted, idx);
      const safeSrc = sanitizeUrl(foto.imagemUrl) || fallbackSrc;
      const adminDeleteBtn =
        state.user && !foto.isDemo
          ? `<button type="button" data-delete-foto="${escapeHtml(foto.id)}" data-item-title="${escapeHtml(foto.titulo)}" title="Excluir foto" class="absolute top-3 right-3 z-10 p-1.5 rounded-lg bg-red-600/95 hover:bg-red-700 text-white shadow-md transition">
               <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                 <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
               </svg>
             </button>`
          : "";

      return `
        <article class="gallery-card group relative flex flex-col">
          ${adminDeleteBtn}
          <button type="button" data-open-lightbox="${idx}" class="text-left flex flex-col flex-1 focus:outline-none">
            <div class="relative aspect-[4/3] overflow-hidden bg-[#E2DCC8]">
              <img
                src="${escapeHtml(safeSrc)}"
                alt="${escapeHtml(foto.titulo || "Foto do LiterUFRA")}"
                loading="lazy"
                data-gallery-title="${escapeHtml(foto.titulo)}"
                data-gallery-date="${escapeHtml(dateInfo.formatted)}"
                data-gallery-idx="${idx}"
                class="gallery-thumb-img w-full h-full object-cover"
              />
              <div class="absolute inset-0 bg-[#1B4329]/0 group-hover:bg-[#1B4329]/20 transition-colors flex items-center justify-center">
                <span class="opacity-0 group-hover:opacity-100 transition-opacity px-3 py-1.5 rounded-full bg-white/95 text-[#1B4329] text-xs font-bold shadow-md">
                  Ampliar registro
                </span>
              </div>
            </div>
            <div class="p-4 sm:p-5 bg-white flex-1 flex flex-col justify-between">
              <h3 class="font-serif text-base sm:text-lg font-bold text-[#1B4329] leading-snug group-hover:text-[#A65B32] transition-colors">
                ${escapeHtml(foto.titulo)}
              </h3>
              <p class="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#515D54]">
                <svg class="w-3.5 h-3.5 text-[#A65B32] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <span>${escapeHtml(dateInfo.formatted)}</span>
              </p>
            </div>
          </button>
        </article>
      `;
    })
    .join("");

  grid.querySelectorAll(".gallery-thumb-img").forEach((img) => {
    img.addEventListener(
      "error",
      () => {
        img.src = createGalleryFallbackSvg(
          img.dataset.galleryTitle,
          img.dataset.galleryDate,
          Number(img.dataset.galleryIdx || 0)
        );
      },
      { once: true }
    );
  });
}

function openLightbox(index) {
  const fotos = getGaleriaParaExibicao();
  if (!fotos.length) return;
  const safeIndex = ((index % fotos.length) + fotos.length) % fotos.length;
  state.lightboxIndex = safeIndex;

  const foto = fotos[safeIndex];
  const dateInfo = formatEventDate(foto.data);
  const imgEl = document.getElementById("lightbox-img");
  const titleEl = document.getElementById("lightbox-titulo");
  const dateEl = document.getElementById("lightbox-data");
  const counterEl = document.getElementById("lightbox-counter");
  const prevBtn = document.getElementById("lightbox-prev");
  const nextBtn = document.getElementById("lightbox-next");

  if (imgEl) {
    imgEl.alt = foto.titulo || "Foto ampliada do LiterUFRA";
    applyGalleryImage(imgEl, foto.imagemUrl, foto.titulo, dateInfo.formatted, safeIndex);
  }
  if (titleEl) titleEl.textContent = foto.titulo || "Registro do LiterUFRA";
  if (dateEl) dateEl.textContent = dateInfo.formatted;
  if (counterEl) counterEl.textContent = `${safeIndex + 1} de ${fotos.length}`;
  prevBtn?.classList.toggle("hidden", fotos.length <= 1);
  nextBtn?.classList.toggle("hidden", fotos.length <= 1);

  openModal("lightbox-modal");
}

function stepLightbox(delta) {
  const modal = document.getElementById("lightbox-modal");
  if (!modal || modal.classList.contains("hidden")) return;
  openLightbox(state.lightboxIndex + delta);
}

function renderAdminGaleriaList() {
  const listEl = document.getElementById("admin-galeria-list");
  const countEl = document.getElementById("admin-galeria-count");
  if (!listEl) return;

  const fotos = state.galeriaFirestore;
  if (countEl) {
    countEl.textContent = `${fotos.length} ${fotos.length === 1 ? "foto" : "fotos"}`;
  }

  if (fotos.length === 0) {
    listEl.innerHTML = `
      <div class="rounded-2xl bg-brand-beige border border-dashed border-brand-dark/20 p-5 text-sm text-brand-muted">
        Nenhuma foto salva no Firestore ainda. O site está exibindo registros ilustrativos iniciais. Adicione a primeira foto ao lado!
      </div>
    `;
    return;
  }

  listEl.innerHTML = fotos
    .map((foto, idx) => {
      const dateInfo = formatEventDate(foto.data);
      const fallbackSrc = createGalleryFallbackSvg(foto.titulo, dateInfo.formatted, idx);
      const safeSrc = sanitizeUrl(foto.imagemUrl) || fallbackSrc;
      return `
        <div class="flex items-center justify-between gap-3 p-3 rounded-2xl bg-brand-beige/70 border border-brand-dark/10">
          <div class="flex items-center gap-3 min-w-0">
            <img src="${escapeHtml(safeSrc)}" alt="" class="w-16 h-12 rounded-lg object-cover shrink-0 border border-brand-dark/10 bg-brand-sand" />
            <div class="min-w-0">
              <p class="text-sm font-bold text-brand-dark truncate">${escapeHtml(foto.titulo)}</p>
              <p class="text-xs text-brand-muted truncate">${escapeHtml(dateInfo.formatted)}</p>
            </div>
          </div>
          <button type="button" data-delete-foto="${escapeHtml(foto.id)}" data-item-title="${escapeHtml(foto.titulo)}" class="shrink-0 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-600 text-red-700 hover:text-white text-xs font-semibold border border-red-200 transition">
            Excluir
          </button>
        </div>
      `;
    })
    .join("");
}

/* ==========================================================================
   Renderização & Listener Privado: Mensagens Recebidas (mensagens_contato)
   ========================================================================== */

function startMensagensListener() {
  stopMensagensListener();
  const mensagensRef = collection(db, "mensagens_contato");
  state.unsubscribeMensagens = onSnapshot(
    mensagensRef,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data()
      }));

      items.sort((a, b) => {
        const tsA = a.createdAt?.seconds || 0;
        const tsB = b.createdAt?.seconds || 0;
        return tsB - tsA;
      });

      state.mensagensFirestore = items;
      state.mensagensLoaded = true;
      renderAdminMensagensList();
    },
    () => {
      state.mensagensLoaded = true;
      renderAdminMensagensList();
    }
  );
}

function stopMensagensListener() {
  if (typeof state.unsubscribeMensagens === "function") {
    state.unsubscribeMensagens();
    state.unsubscribeMensagens = null;
  }
  state.mensagensFirestore = [];
  state.mensagensLoaded = false;
  renderAdminMensagensList();
}

function renderAdminMensagensList() {
  const listEl = document.getElementById("admin-mensagens-list");
  const countEl = document.getElementById("admin-mensagens-count");
  const unreadBadge = document.getElementById("admin-mensagens-unread-badge");

  const mensagens = state.mensagensFirestore;
  const unreadCount = mensagens.filter((m) => !m.lida).length;

  if (countEl) {
    countEl.textContent = `${mensagens.length} ${mensagens.length === 1 ? "mensagem" : "mensagens"}`;
  }
  if (unreadBadge) {
    unreadBadge.textContent = String(unreadCount);
    unreadBadge.classList.toggle("hidden", unreadCount === 0);
  }

  if (!listEl) return;

  if (mensagens.length === 0) {
    listEl.innerHTML = `
      <div class="rounded-2xl bg-brand-beige border border-dashed border-brand-dark/20 p-6 text-sm text-brand-muted text-center">
        Nenhuma mensagem recebida pelo formulário de contato até o momento.
      </div>
    `;
    return;
  }

  listEl.innerHTML = mensagens
    .map((msg) => {
      const isLida = Boolean(msg.lida);
      const dataFmt = formatTimestamp(msg.createdAt);
      const cardTone = isLida
        ? "bg-brand-offwhite border-brand-dark/10 opacity-85"
        : "bg-white border-[#A65B32]/35 shadow-sm";
      const statusPill = isLida
        ? `<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-beige text-brand-muted">Lida</span>`
        : `<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#A65B32]/15 text-[#A65B32]">Nova</span>`;

      return `
        <article class="rounded-2xl border p-4 sm:p-5 transition ${cardTone}">
          <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                ${statusPill}
                <h4 class="font-serif text-base font-bold text-[#1B4329]">${escapeHtml(msg.assunto || "Sem assunto")}</h4>
              </div>
              <p class="text-xs text-[#515D54] mt-1">
                De <strong class="text-[#1B4329]">${escapeHtml(msg.nome)}</strong>
                • <a href="mailto:${escapeHtml(msg.email)}?subject=${encodeURIComponent("Re: " + (msg.assunto || "Contato LiterUFRA"))}" class="text-[#A65B32] hover:underline font-medium">${escapeHtml(msg.email)}</a>
              </p>
            </div>
            <span class="text-[11px] text-[#515D54] shrink-0">${escapeHtml(dataFmt)}</span>
          </div>

          <p class="mt-3 text-sm text-[#1F2922] leading-relaxed whitespace-pre-line bg-[#F8F7F2] rounded-xl p-3.5 border border-[#1B4329]/8">${escapeHtml(msg.mensagem)}</p>

          <div class="mt-3 flex flex-wrap items-center justify-end gap-2">
            <button type="button" data-toggle-msg-lida="${escapeHtml(msg.id)}" data-current-lida="${isLida ? "true" : "false"}" class="px-3 py-1.5 rounded-xl border border-[#1B4329]/15 bg-white hover:bg-[#EFECE1] text-[#1B4329] text-xs font-semibold transition">
              ${isLida ? "Marcar como não lida" : "Marcar como lida"}
            </button>
            <button type="button" data-delete-msg="${escapeHtml(msg.id)}" data-item-title="${escapeHtml(msg.assunto || msg.nome)}" class="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-600 text-red-700 hover:text-white text-xs font-semibold border border-red-200 transition">
              Excluir
            </button>
          </div>
        </article>
      `;
    })
    .join("");
}

/* ==========================================================================
   Autenticação & UI Administrativa
   ========================================================================== */

function syncNavbarStickyOffset() {
  const topbar = document.getElementById("admin-topbar");
  const navbar = document.getElementById("main-navbar");
  if (!navbar) return;
  if (topbar && !topbar.classList.contains("hidden")) {
    navbar.style.top = `${topbar.offsetHeight}px`;
  } else {
    navbar.style.top = "0px";
  }
}

function setAdminTab(tabName) {
  document.querySelectorAll(".admin-tab-btn").forEach((btn) => {
    const isTarget = btn.dataset.adminTab === tabName;
    btn.classList.toggle("active", isTarget);
    if (isTarget) {
      btn.classList.remove("bg-white/10");
      btn.classList.add("bg-brand-terracotta", "border-brand-terracotta");
    } else {
      btn.classList.add("bg-white/10");
      btn.classList.remove("bg-brand-terracotta", "border-brand-terracotta");
    }
  });

  document.querySelectorAll(".admin-tab-content").forEach((panel) => {
    panel.classList.toggle("hidden", panel.id !== `admin-tab-${tabName}`);
  });
}

function updateAuthUI(user) {
  state.user = user;

  const topbar = document.getElementById("admin-topbar");
  const adminPanel = document.getElementById("admin-panel");
  const emailLabel = document.getElementById("admin-user-email");
  const navAdminText = document.getElementById("nav-admin-text");
  const footerAdminText = document.getElementById("footer-admin-text");
  const quickEditBtn = document.getElementById("btn-quick-edit-leitura");
  const toggleLabel = document.getElementById("toggle-admin-label");

  if (user) {
    if (emailLabel) emailLabel.textContent = user.email || "Administradora";
    topbar?.classList.remove("hidden");
    adminPanel?.classList.toggle("hidden", !state.adminPanelVisible);
    if (toggleLabel) {
      toggleLabel.textContent = state.adminPanelVisible ? "Ocultar Painel" : "Abrir Painel";
    }
    if (navAdminText) navAdminText.textContent = "Painel Admin";
    if (footerAdminText) footerAdminText.textContent = "Ir para Painel Administrativo";
    quickEditBtn?.classList.remove("hidden");
    populateLeituraAdminForm(state.leituraAtual);
    startMensagensListener();
  } else {
    topbar?.classList.add("hidden");
    adminPanel?.classList.add("hidden");
    if (navAdminText) navAdminText.textContent = "Acesso Restrito";
    if (footerAdminText) footerAdminText.textContent = "Acesso Restrito / Login Administrativo";
    quickEditBtn?.classList.add("hidden");
    stopMensagensListener();
  }

  window.requestAnimationFrame(syncNavbarStickyOffset);
  renderEventos();
  renderEstante();
  renderGaleria();
  renderAdminEventosList();
  renderAdminLivrosList();
  renderAdminGaleriaList();
}

function openAdminSection(tabName = null) {
  if (!state.user) {
    openModal("login-modal");
    window.setTimeout(() => document.getElementById("login-email")?.focus(), 80);
    return;
  }

  state.adminPanelVisible = true;
  const adminPanel = document.getElementById("admin-panel");
  const toggleLabel = document.getElementById("toggle-admin-label");
  adminPanel?.classList.remove("hidden");
  if (toggleLabel) toggleLabel.textContent = "Ocultar Painel";

  if (tabName) {
    setAdminTab(tabName);
  }

  adminPanel?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ==========================================================================
   Operações de Escrita no Firestore (Somente Administradora Autenticada)
   ========================================================================== */

async function handleSaveLeitura(event) {
  event.preventDefault();
  if (!state.user) {
    showToast("Faça login administrativo para salvar alterações.", "error");
    return;
  }

  const form = event.currentTarget;
  const submitBtn = document.getElementById("btn-save-leitura");
  const payload = {
    titulo: form.titulo.value.trim(),
    autor: form.autor.value.trim(),
    mes: form.mes.value.trim(),
    capaUrl: form.capaUrl.value.trim(),
    sinopse: form.sinopse.value.trim(),
    updatedAt: serverTimestamp(),
    updatedBy: state.user.email || "admin"
  };

  if (!payload.titulo || !payload.autor || !payload.mes || !payload.sinopse) {
    showToast("Preencha todos os campos obrigatórios da leitura do mês.", "error");
    return;
  }

  try {
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Salvando...";
    }
    await setDoc(doc(db, "leitura_atual", "atual"), payload, { merge: true });
    showToast("Leitura do mês atualizada com sucesso!");
  } catch (error) {
    showToast(getFirebaseErrorMessage(error), "error");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
        </svg>
        Salvar Leitura do Mês
      `;
    }
  }
}

async function handleAddEvento(event) {
  event.preventDefault();
  if (!state.user) {
    showToast("Faça login administrativo para cadastrar eventos.", "error");
    return;
  }

  const form = event.currentTarget;
  const submitBtn = document.getElementById("btn-add-evento");
  const payload = {
    titulo: form.titulo.value.trim(),
    categoria: form.categoria.value,
    modalidade: form.modalidade.value,
    data: form.data.value,
    horario: form.horario.value,
    local: form.local.value.trim(),
    descricao: form.descricao.value.trim(),
    createdAt: serverTimestamp(),
    createdBy: state.user.email || "admin"
  };

  try {
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Publicando...";
    }
    await addDoc(collection(db, "eventos"), payload);
    form.reset();
    showToast("Evento publicado na agenda do LiterUFRA!");
  } catch (error) {
    showToast(getFirebaseErrorMessage(error), "error");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
        </svg>
        Publicar Evento
      `;
    }
  }
}

async function handleAddLivro(event) {
  event.preventDefault();
  if (!state.user) {
    showToast("Faça login administrativo para adicionar livros.", "error");
    return;
  }

  const form = event.currentTarget;
  const submitBtn = document.getElementById("btn-add-livro");
  const payload = {
    titulo: form.titulo.value.trim(),
    autor: form.autor.value.trim(),
    mesAno: form.mesAno.value.trim(),
    capaUrl: form.capaUrl.value.trim(),
    createdAt: serverTimestamp(),
    createdBy: state.user.email || "admin"
  };

  try {
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Adicionando...";
    }
    await addDoc(collection(db, "acervo_livros"), payload);
    form.reset();
    showToast("Obra adicionada à Nossa Estante!");
  } catch (error) {
    showToast(getFirebaseErrorMessage(error), "error");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
        </svg>
        Adicionar à Estante
      `;
    }
  }
}

async function handleAddFoto(event) {
  event.preventDefault();
  if (!state.user) {
    showToast("Faça login administrativo para publicar fotos na galeria.", "error");
    return;
  }

  const form = event.currentTarget;
  const submitBtn = document.getElementById("btn-add-foto");
  const payload = {
    titulo: form.titulo.value.trim(),
    data: form.data.value,
    imagemUrl: form.imagemUrl.value.trim(),
    createdAt: serverTimestamp(),
    createdBy: state.user.email || "admin"
  };

  if (!payload.titulo || !payload.data || !payload.imagemUrl) {
    showToast("Preencha legenda, data e URL da imagem.", "error");
    return;
  }

  try {
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Publicando...";
    }
    await addDoc(collection(db, "galeria_fotos"), payload);
    form.reset();
    const previewImg = document.getElementById("admin-foto-preview");
    applyGalleryImage(previewImg, "", "Prévia da Foto", "", 0);
    showToast("Foto publicada na Galeria do LiterUFRA!");
  } catch (error) {
    showToast(getFirebaseErrorMessage(error), "error");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
        </svg>
        Publicar Foto na Galeria
      `;
    }
  }
}

async function handleSendContato(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const submitBtn = document.getElementById("btn-enviar-contato");
  const feedbackEl = document.getElementById("contato-feedback");

  const payload = {
    nome: form.nome.value.trim(),
    email: form.email.value.trim(),
    assunto: form.assunto.value.trim(),
    mensagem: form.mensagem.value.trim(),
    lida: false,
    createdAt: serverTimestamp()
  };

  if (!payload.nome || !payload.email || !payload.assunto || !payload.mensagem) {
    showToast("Preencha todos os campos do formulário de contato.", "error");
    return;
  }

  if (feedbackEl) {
    feedbackEl.classList.add("hidden");
  }

  try {
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Enviando mensagem...";
    }

    await addDoc(collection(db, "mensagens_contato"), payload);
    form.reset();

    if (feedbackEl) {
      feedbackEl.className =
        "rounded-2xl px-4 py-3 text-xs sm:text-sm font-medium bg-emerald-50 border border-emerald-200 text-[#1B4329]";
      feedbackEl.textContent =
        "Mensagem enviada com sucesso! Agradecemos o contato — a coordenação do LiterUFRA responderá em breve.";
      feedbackEl.classList.remove("hidden");
    }
    showToast("Mensagem enviada ao LiterUFRA!");
  } catch (error) {
    const errMsg =
      error?.code === "permission-denied"
        ? "Não foi possível gravar a mensagem no momento. Você também pode escrever diretamente para " + LITERUFRA_EMAIL + "."
        : getFirebaseErrorMessage(error);
    if (feedbackEl) {
      feedbackEl.className =
        "rounded-2xl px-4 py-3 text-xs sm:text-sm font-medium bg-red-50 border border-red-200 text-red-700";
      feedbackEl.textContent = errMsg;
      feedbackEl.classList.remove("hidden");
    }
    showToast(errMsg, "error");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
        </svg>
        <span>Enviar Mensagem</span>
      `;
    }
  }
}

async function handleToggleMensagemLida(docId, currentlyLida) {
  if (!state.user) return;
  try {
    await updateDoc(doc(db, "mensagens_contato", docId), {
      lida: !currentlyLida
    });
    showToast(!currentlyLida ? "Mensagem marcada como lida." : "Mensagem marcada como não lida.", "info");
  } catch (error) {
    showToast(getFirebaseErrorMessage(error), "error");
  }
}

async function deleteFirestoreItem(collectionName, docId, successMessage) {
  if (!state.user) return;
  try {
    await deleteDoc(doc(db, collectionName, docId));
    showToast(successMessage);
  } catch (error) {
    showToast(getFirebaseErrorMessage(error), "error");
  }
}

/* ==========================================================================
   Eventos de Interface (DOM Listeners)
   ========================================================================== */

function initEventListeners() {
  // Links de inscrição e e-mail oficial centralizados
  const ctaHero = document.getElementById("cta-inscricao-hero");
  const ctaFooter = document.getElementById("cta-inscricao-footer");
  if (ctaHero) ctaHero.href = INSCRICAO_FORM_URL;
  if (ctaFooter) ctaFooter.href = INSCRICAO_FORM_URL;

  const emailTextEl = document.getElementById("contato-email-text");
  const emailMailtoEl = document.getElementById("contato-email-mailto");
  const emailActionEl = document.getElementById("contato-email-action");
  if (emailTextEl) emailTextEl.textContent = LITERUFRA_EMAIL;
  if (emailMailtoEl) emailMailtoEl.href = `mailto:${LITERUFRA_EMAIL}`;
  if (emailActionEl) emailActionEl.href = `mailto:${LITERUFRA_EMAIL}`;

  // Botão copiar e-mail oficial
  document.getElementById("btn-copy-email")?.addEventListener("click", async () => {
    const labelEl = document.getElementById("btn-copy-email-label");
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(LITERUFRA_EMAIL);
      } else {
        const tempInput = document.createElement("textarea");
        tempInput.value = LITERUFRA_EMAIL;
        tempInput.style.position = "fixed";
        tempInput.style.opacity = "0";
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand("copy");
        tempInput.remove();
      }
      if (labelEl) {
        labelEl.textContent = "E-mail copiado!";
        window.setTimeout(() => {
          labelEl.textContent = "Copiar e-mail";
        }, 2200);
      }
      showToast(`E-mail ${LITERUFRA_EMAIL} copiado!`);
    } catch {
      showToast("Não foi possível copiar automaticamente. Use o botão de e-mail ao lado.", "error");
    }
  });

  // Ano atual no rodapé
  const yearEl = document.getElementById("current-year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // Menu mobile
  const mobileBtn = document.getElementById("btn-mobile-menu");
  const mobileMenu = document.getElementById("mobile-menu");
  const iconOpen = document.getElementById("icon-menu-open");
  const iconClose = document.getElementById("icon-menu-close");

  function closeMobileMenu() {
    mobileMenu?.classList.add("hidden");
    iconOpen?.classList.remove("hidden");
    iconClose?.classList.add("hidden");
    mobileBtn?.setAttribute("aria-expanded", "false");
  }

  mobileBtn?.addEventListener("click", () => {
    const isHidden = mobileMenu?.classList.toggle("hidden");
    iconOpen?.classList.toggle("hidden", !isHidden);
    iconClose?.classList.toggle("hidden", isHidden);
    mobileBtn.setAttribute("aria-expanded", String(!isHidden));
  });

  document.querySelectorAll(".mobile-nav-link").forEach((link) => {
    link.addEventListener("click", closeMobileMenu);
  });

  // Destaque suave ao clicar em "Leitura do Mês" na navbar/rodapé
  document.querySelectorAll(".nav-leitura-link").forEach((link) => {
    link.addEventListener("click", () => {
      const card = document.getElementById("leitura-card");
      if (!card) return;
      card.classList.remove("highlight-pulse");
      void card.offsetWidth;
      card.classList.add("highlight-pulse");
    });
  });

  // Botões de acesso administrativo
  document.getElementById("btn-nav-admin")?.addEventListener("click", () => openAdminSection());
  document.getElementById("btn-nav-admin-secondary")?.addEventListener("click", () => openAdminSection());
  document.getElementById("btn-footer-admin")?.addEventListener("click", () => openAdminSection());
  document.querySelectorAll("[data-open-admin]").forEach((btn) => {
    btn.addEventListener("click", () => {
      closeMobileMenu();
      openAdminSection();
    });
  });
  document.getElementById("btn-quick-edit-leitura")?.addEventListener("click", () => {
    openAdminSection("leitura");
    window.setTimeout(() => document.getElementById("leitura-titulo-input")?.focus(), 250);
  });

  // Mostrar / ocultar painel admin
  document.getElementById("btn-toggle-admin-panel")?.addEventListener("click", () => {
    state.adminPanelVisible = !state.adminPanelVisible;
    const panel = document.getElementById("admin-panel");
    const label = document.getElementById("toggle-admin-label");
    panel?.classList.toggle("hidden", !state.adminPanelVisible);
    if (label) {
      label.textContent = state.adminPanelVisible ? "Ocultar Painel" : "Abrir Painel";
    }
    if (state.adminPanelVisible) {
      panel?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  // Abas do painel administrativo
  document.querySelectorAll(".admin-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => setAdminTab(btn.dataset.adminTab));
  });

  // Logout
  document.getElementById("btn-topbar-logout")?.addEventListener("click", async () => {
    try {
      await signOut(auth);
      showToast("Sessão administrativa encerrada.", "info");
    } catch (error) {
      showToast(getFirebaseErrorMessage(error), "error");
    }
  });

  // Login Administrativo
  const loginForm = document.getElementById("form-login");
  loginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("login-email")?.value.trim() || "";
    const password = document.getElementById("login-password")?.value || "";
    const errorBox = document.getElementById("login-error");
    const submitBtn = document.getElementById("btn-login-submit");

    if (errorBox) {
      errorBox.classList.add("hidden");
      errorBox.textContent = "";
    }

    try {
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Verificando credenciais...";
      }
      await signInWithEmailAndPassword(auth, email, password);
      loginForm.reset();
      closeModal("login-modal");
      state.adminPanelVisible = true;
      showToast("Bem-vinda ao Painel Administrativo do LiterUFRA!");
    } catch (error) {
      if (errorBox) {
        errorBox.textContent = getFirebaseErrorMessage(error);
        errorBox.classList.remove("hidden");
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `<span>Entrar no Painel</span>`;
      }
    }
  });

  // Pré-visualização ao vivo da capa da Leitura do Mês no painel admin
  const leituraCapaInput = document.getElementById("leitura-capa-input");
  const leituraTituloInput = document.getElementById("leitura-titulo-input");
  const leituraAutorInput = document.getElementById("leitura-autor-input");
  const updatePreview = () => {
    const previewImg = document.getElementById("admin-leitura-preview");
    applyBookImage(
      previewImg,
      leituraCapaInput?.value || "",
      leituraTituloInput?.value || state.leituraAtual.titulo,
      leituraAutorInput?.value || state.leituraAtual.autor,
      0
    );
  };
  leituraCapaInput?.addEventListener("input", updatePreview);
  leituraTituloInput?.addEventListener("input", updatePreview);
  leituraAutorInput?.addEventListener("input", updatePreview);

  // Pré-visualização ao vivo da foto da Galeria no painel admin
  const fotoUrlInput = document.getElementById("foto-url");
  const fotoTituloInput = document.getElementById("foto-titulo");
  const updateFotoPreview = () => {
    const previewImg = document.getElementById("admin-foto-preview");
    applyGalleryImage(
      previewImg,
      fotoUrlInput?.value || "",
      fotoTituloInput?.value || "Prévia da Foto",
      "",
      0
    );
  };
  fotoUrlInput?.addEventListener("input", updateFotoPreview);
  fotoTituloInput?.addEventListener("input", updateFotoPreview);
  updateFotoPreview();

  // Submissão dos formulários administrativos e público de contato
  document.getElementById("form-leitura-atual")?.addEventListener("submit", handleSaveLeitura);
  document.getElementById("form-novo-evento")?.addEventListener("submit", handleAddEvento);
  document.getElementById("form-novo-livro")?.addEventListener("submit", handleAddLivro);
  document.getElementById("form-nova-foto")?.addEventListener("submit", handleAddFoto);
  document.getElementById("form-contato")?.addEventListener("submit", handleSendContato);

  // Controles do Lightbox
  document.getElementById("lightbox-prev")?.addEventListener("click", () => stepLightbox(-1));
  document.getElementById("lightbox-next")?.addEventListener("click", () => stepLightbox(1));

  // Filtros de Eventos
  document.getElementById("eventos-filtros")?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-filter]");
    if (!btn) return;
    state.activeFilter = btn.dataset.filter;
    document.querySelectorAll("#eventos-filtros .filter-pill").forEach((pill) => {
      pill.classList.toggle("active", pill === btn);
    });
    renderEventos();
  });

  // Busca na Estante
  document.getElementById("estante-search")?.addEventListener("input", (e) => {
    state.estanteQuery = e.target.value || "";
    renderEstante();
  });

  // Delegação de cliques para excluir eventos ou livros
  document.addEventListener("click", (e) => {
    const deleteEventoBtn = e.target.closest("[data-delete-evento]");
    if (deleteEventoBtn) {
      const id = deleteEventoBtn.dataset.deleteEvento;
      const title = deleteEventoBtn.dataset.itemTitle || "este evento";
      openConfirmDelete(
        `Deseja excluir o evento "${title}" permanentemente da agenda?`,
        () => deleteFirestoreItem("eventos", id, "Evento removido com sucesso.")
      );
      return;
    }

    const deleteLivroBtn = e.target.closest("[data-delete-livro]");
    if (deleteLivroBtn) {
      const id = deleteLivroBtn.dataset.deleteLivro;
      const title = deleteLivroBtn.dataset.itemTitle || "este livro";
      openConfirmDelete(
        `Deseja remover "${title}" da Nossa Estante?`,
        () => deleteFirestoreItem("acervo_livros", id, "Livro removido da estante.")
      );
      return;
    }

    const deleteFotoBtn = e.target.closest("[data-delete-foto]");
    if (deleteFotoBtn) {
      const id = deleteFotoBtn.dataset.deleteFoto;
      const title = deleteFotoBtn.dataset.itemTitle || "esta foto";
      openConfirmDelete(
        `Deseja excluir o registro "${title}" da Galeria de Fotos?`,
        () => deleteFirestoreItem("galeria_fotos", id, "Foto removida da galeria.")
      );
      return;
    }

    const toggleMsgBtn = e.target.closest("[data-toggle-msg-lida]");
    if (toggleMsgBtn) {
      const id = toggleMsgBtn.dataset.toggleMsgLida;
      const currentLida = toggleMsgBtn.dataset.currentLida === "true";
      handleToggleMensagemLida(id, currentLida);
      return;
    }

    const deleteMsgBtn = e.target.closest("[data-delete-msg]");
    if (deleteMsgBtn) {
      const id = deleteMsgBtn.dataset.deleteMsg;
      const title = deleteMsgBtn.dataset.itemTitle || "esta mensagem";
      openConfirmDelete(
        `Deseja excluir permanentemente a mensagem "${title}"?`,
        () => deleteFirestoreItem("mensagens_contato", id, "Mensagem removida com sucesso.")
      );
      return;
    }

    const lightboxBtn = e.target.closest("[data-open-lightbox]");
    if (lightboxBtn) {
      openLightbox(Number(lightboxBtn.dataset.openLightbox || 0));
      return;
    }

    // Fechar modais via backdrop ou botão X
    const closeTarget = e.target.closest("[data-close-modal]");
    if (closeTarget) {
      closeModal(closeTarget.dataset.closeModal);
    }
  });

  // Botão confirmar exclusão
  document.getElementById("btn-confirm-delete")?.addEventListener("click", async () => {
    const action = state.pendingDeleteAction;
    state.pendingDeleteAction = null;
    closeModal("confirm-modal");
    if (typeof action === "function") {
      await action();
    }
  });

  // Fechar modais com tecla ESC e navegar Lightbox com setas
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal("login-modal");
      closeModal("confirm-modal");
      closeModal("lightbox-modal");
    } else if (e.key === "ArrowLeft") {
      stepLightbox(-1);
    } else if (e.key === "ArrowRight") {
      stepLightbox(1);
    }
  });

  // Recalcular offset sticky ao redimensionar janela
  window.addEventListener("resize", syncNavbarStickyOffset);
}

/* ==========================================================================
   Inicialização
   ========================================================================== */

function bootstrap() {
  initEventListeners();
  setAdminTab("leitura");
  renderLeituraAtual(FALLBACK_LEITURA);

  // Monitora estado de autenticação do Firebase
  onAuthStateChanged(auth, (user) => {
    updateAuthUI(user);
  });

  // Conecta listeners em tempo real do Cloud Firestore
  initFirestoreListeners();
}

bootstrap();
