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
  deleteDoc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

/* ==========================================================================
   Configurações Institucionais e Fallbacks
   ========================================================================== */

// Atualize aqui o link oficial do Google Formulários de inscrição do LiterUFRA
const INSCRICAO_FORM_URL = "https://docs.google.com/forms/";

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
    titulo: "Papo Xibé",
    categoria: "Papo Xibé",
    data: "2026-12-10",
    horario: "19:00",
    modalidade: "Online",
    local: "Transmissão via Google Meet (link nos grupos do clube)",
    descricao:
      "Conversa afetiva e bem paraense sobre literatura amazônica, oralidade e autorias do Norte."
  },
  {
    id: "demo-3",
    isDemo: true,
    titulo: "Diálogos LiterUFRA",
    categoria: "Diálogos",
    data: "2026-12-14",
    horario: "16:00",
    modalidade: "Online",
    local: "Canal do YouTube e Google Meet",
    descricao:
      "Bate-papo aberto com convidados sobre mediação de leitura, bibliotecas vivas e formação de leitores."
  },
  {
    id: "demo-4",
    isDemo: true,
    titulo: "Circuito do Livro",
    categoria: "Circuito do Livro",
    data: "2026-12-20",
    horario: "09:30",
    modalidade: "Presencial no Campus",
    local: "Hall de Convivência — UFRA Capitão Poço",
    descricao:
      "Troca-troca solidário de livros gratuito e aberto a toda a comunidade de Capitão Poço."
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
  eventosLoaded: false,
  livrosLoaded: false,
  activeFilter: "Todos",
  estanteQuery: "",
  adminPanelVisible: true,
  pendingDeleteAction: null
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

function getCategoryClass(categoria = "") {
  switch (categoria) {
    case "Encontro Mensal":
      return "cat-encontro-mensal";
    case "Papo Xibé":
      return "cat-papo-xibe";
    case "Diálogos":
      return "cat-dialogos";
    case "Circuito do Livro":
      return "cat-circuito-livro";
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
      return "E-mail ou senha incorretos. Verifique suas credenciais e tente novamente.";
    case "auth/invalid-email":
      return "O formato do e-mail informado não é válido.";
    case "auth/user-disabled":
      return "Esta conta administrativa está desativada.";
    case "auth/too-many-requests":
      return "Muitas tentativas de login. Aguarde alguns minutos e tente novamente.";
    case "auth/network-request-failed":
      return "Falha de conexão com a internet. Verifique sua rede e tente novamente.";
    case "permission-denied":
      return "Permissão negada no Firestore. Verifique se as regras de segurança permitem escrita para usuárias autenticadas.";
    default:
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
  const accent =
    categoria === "Papo Xibé"
      ? "#A65B32"
      : categoria === "Diálogos"
      ? "#4E8B5E"
      : categoria === "Circuito do Livro"
      ? "#7A8B53"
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
  if (!grid) return;

  const allEventos = getEventosParaExibicao();
  const filtrados =
    state.activeFilter === "Todos"
      ? allEventos
      : allEventos.filter((ev) => ev.categoria === state.activeFilter);

  if (filtrados.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full bg-white rounded-3xl border border-brand-dark/10 p-10 text-center">
        <p class="font-serif text-xl font-bold text-brand-dark">Nenhum encontro nesta categoria no momento</p>
        <p class="text-sm text-brand-muted mt-2">Selecione "Todos" para conferir toda a agenda cultural do LiterUFRA.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtrados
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

      const linkRow = safeLink
        ? `<a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer" class="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#A65B32] hover:text-[#8C4A26] underline underline-offset-2">Acessar sala ↗</a>`
        : "";

      return `
        <article class="event-editorial-card flex flex-col justify-between">
          <div>
            <!-- Topo ilustrado editorial botânico -->
            ${createEventBotanicalIllustration(ev.categoria)}

            <!-- Corpo branco do card -->
            <div class="p-5 bg-white">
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
  } else {
    topbar?.classList.add("hidden");
    adminPanel?.classList.add("hidden");
    if (navAdminText) navAdminText.textContent = "Acesso Restrito";
    if (footerAdminText) footerAdminText.textContent = "Acesso Restrito / Login Administrativo";
    quickEditBtn?.classList.add("hidden");
  }

  window.requestAnimationFrame(syncNavbarStickyOffset);
  renderEventos();
  renderEstante();
  renderAdminEventosList();
  renderAdminLivrosList();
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
  // Links de inscrição centralizados
  const ctaHero = document.getElementById("cta-inscricao-hero");
  const ctaFooter = document.getElementById("cta-inscricao-footer");
  if (ctaHero) ctaHero.href = INSCRICAO_FORM_URL;
  if (ctaFooter) ctaFooter.href = INSCRICAO_FORM_URL;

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

  // Submissão dos formulários administrativos
  document.getElementById("form-leitura-atual")?.addEventListener("submit", handleSaveLeitura);
  document.getElementById("form-novo-evento")?.addEventListener("submit", handleAddEvento);
  document.getElementById("form-novo-livro")?.addEventListener("submit", handleAddLivro);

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

  // Fechar modais com tecla ESC
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal("login-modal");
      closeModal("confirm-modal");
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
