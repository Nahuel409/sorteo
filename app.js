
if (window.top !== window.self) { document.documentElement.style.display = "none"; }

// ⚙️ CONFIGURACIÓN
const CONFIG = {
  SCRIPT_URL: "https://script.google.com/macros/s/AKfycbwmtEkxX2nznLy3D2f0zypJwdsx9HMXfPHxy8qodAZvAkAD4tBF-Z9LZ7QNo61I1QHD/exec",
  WHATSAPP_NUMERO: "5493482270495",  
  ALIAS: "betos.reconquista",        
  TITULAR: "Juliano Andres Toledo",   
  FECHA_CIERRE: new Date("2026-12-31T23:59:59-03:00")
};

//  Si se cambia, cambiár también PACKS_VALIDOS en el script de Google.
const PAQUETES = [
  { chances: 3,  precio: 5000 },
  { chances: 8,  precio: 10000, badge: "Más elegido" },
  { chances: 20, precio: 15000 },
  { chances: 30, precio: 20000, badge: "Mejor precio" }
];

const $ = (id) => document.getElementById(id);
const dinero = (n) => "$" + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/* ---------- Reglas de validación ---------- */
const L = "A-Za-zÀ-ÖØ-öø-ÿ"; // letras (con tildes y ñ)
const RE_NOMBRE = new RegExp(`^[${L}]{2,}(?: [${L}]{2,})+$`);                 // nombre y apellido
const RE_CALLE  = new RegExp(`^[${L}0-9]+(?: [${L}0-9]+)* \\d{1,6}$`);         // calle (letras y/o números) + altura
const RE_BARRIO = new RegExp(`^[${L}0-9]+(?: [${L}0-9]+)*$`);
const RE_LETRA  = new RegExp(`[${L}]`);

let seleccion = PAQUETES[1];
let cierreActivo = true;

/* ---------- Packs ---------- */
function renderPaquetes() {
  const form = $("formPaquetes");
  form.innerHTML = PAQUETES.map((p, i) => `
    <label class="pack">
      ${p.badge ? `<span class="pack-badge">${p.badge}</span>` : ""}
      <input type="radio" name="paquete" value="${i}" ${p === seleccion ? "checked" : ""}>
      <span class="pack-body">
        <span class="pack-check" aria-hidden="true">✓</span>
        <span class="pack-info">
          <span class="pack-chances">${p.chances}<span>chances</span></span>
          <span class="pack-unit">${dinero(Math.round(p.precio / p.chances))} por chance</span>
        </span>
        <span class="pack-precio">${dinero(p.precio)}</span>
      </span>
    </label>`).join("");

  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("change", (e) => {
    if (e.target.name === "paquete") {
      seleccion = PAQUETES[parseInt(e.target.value, 10)];
      actualizarResumen();
    }
  });
}

function actualizarResumen() {
  $("footerText").innerHTML = `Obtenés <strong>${seleccion.chances} chances</strong> por <strong>${dinero(seleccion.precio)}</strong>`;
  $("packModal").textContent = `${seleccion.chances} chances`;
  $("montoModal").textContent = dinero(seleccion.precio);
}

/* ---------- Cronómetro ---------- */
function actualizarTimer() {
  const distancia = CONFIG.FECHA_CIERRE.getTime() - Date.now();
  if (distancia <= 0) {
    cierreActivo = false;
    $("timer").innerHTML = '<div class="timer-cerrado">¡El sorteo ya cerró!</div>';
    const btn = $("btnComprar");
    btn.disabled = true;
    btn.textContent = "Sorteo cerrado";
    clearInterval(timerId);
    return;
  }
  const d = Math.floor(distancia / 86400000);
  const h = Math.floor((distancia % 86400000) / 3600000);
  const m = Math.floor((distancia % 3600000) / 60000);
  const s = Math.floor((distancia % 60000) / 1000);
  $("dias").textContent = String(d).padStart(2, "0");
  $("horas").textContent = String(h).padStart(2, "0");
  $("minutos").textContent = String(m).padStart(2, "0");
  $("segundos").textContent = String(s).padStart(2, "0");
}

/* ---------- Modal ---------- */
function abrirModal() {
  if (!cierreActivo) return;
  $("vistaForm").style.display = "block";
  $("mensajeExito").style.display = "none";
  $("formError").style.display = "none";
  actualizarResumen();
  $("modal").classList.add("active");
  document.body.classList.add("no-scroll");
}

function cerrarModal() {
  const termino = $("mensajeExito").style.display === "block";
  $("modal").classList.remove("active");
  document.body.classList.remove("no-scroll");
  if (termino) {
    // Dejamos todo listo por si alguien quiere hacer otra compra
    $("formSorteo").reset();
    $("vistaForm").style.display = "block";
    $("mensajeExito").style.display = "none";
  }
}

$("btnComprar").addEventListener("click", abrirModal);
$("btnCerrarX").addEventListener("click", cerrarModal);
$("btnCerrarExito").addEventListener("click", cerrarModal);
$("modal").addEventListener("click", (e) => { if (e.target === $("modal")) cerrarModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("modal").classList.contains("active")) cerrarModal(); });

/* ---------- Copiar alias ---------- */
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-copy]");
  if (!btn) return;
  try {
    await navigator.clipboard.writeText(CONFIG.ALIAS);
  } catch {
    const t = document.createElement("textarea");
    t.value = CONFIG.ALIAS; document.body.appendChild(t); t.select();
    try { document.execCommand("copy"); } catch {}
    t.remove();
  }
  const original = btn.textContent;
  btn.textContent = "¡Copiado!";
  setTimeout(() => (btn.textContent = original), 1800);
});

/* ---------- Limpieza de caracteres mientras se escribe ---------- */
const FILTROS = {
  nombre:    new RegExp(`[^${L} ]`, "g"),       // solo letras y espacios
  direccion: new RegExp(`[^${L}0-9 ]`, "g"),    // letras, números y espacios
  barrio:    new RegExp(`[^${L}0-9 ]`, "g"),    // letras, números y espacios
  celular:   /[^\d ]/g,                         // solo números y espacios
  dni3:      /\D/g                              // solo números
};
Object.entries(FILTROS).forEach(([id, regex]) => {
  $(id).addEventListener("input", (e) => {
    e.target.value = e.target.value.normalize("NFC").replace(regex, "").replace(/ {2,}/g, " ");
  });
});

/* ---------- Enviar formulario ---------- */
function mostrarError(msg) {
  const el = $("formError");
  el.textContent = msg;
  el.style.display = "block";
}

const limpiar = (s) => String(s || "").normalize("NFC").replace(/\s+/g, " ").trim();

$("formSorteo").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("formError").style.display = "none";

  const f = new FormData(e.target);
  const nombre  = limpiar(f.get("nombre"));
  const calle   = limpiar(f.get("direccion"));
  const barrio  = limpiar(f.get("barrio"));
  const celular = limpiar(f.get("celular"));
  const dni3    = limpiar(f.get("dni3"));

  if (!RE_NOMBRE.test(nombre) || nombre.length > 60) return mostrarError("Escribí tu nombre y apellido, solo con letras.");
  if (!RE_CALLE.test(calle) || calle.length > 50) return mostrarError("Escribí calle y número. Ej: Belgrano 1234 o 106 665.");
  if (!RE_BARRIO.test(barrio) || !RE_LETRA.test(barrio) || barrio.length < 2 || barrio.length > 40) return mostrarError("Escribí el nombre de tu barrio.");
  const digitosCel = celular.replace(/ /g, "");
  if (!/^[\d ]+$/.test(celular) || digitosCel.length < 8 || digitosCel.length > 13) return mostrarError("Escribí tu celular solo con números. Ej: 3482 123456.");
  if (!/^\d{3}$/.test(dni3)) return mostrarError("Ingresá exactamente 3 números del DNI.");
  if (!$("acepto").checked) return mostrarError("Tenés que aceptar los términos y condiciones.");

  const btn = $("btnEnviar");
  btn.disabled = true;
  btn.textContent = "Enviando...";

  // Calle y barrio se guardan juntos en la columna Dirección
  const datos = {
    nombre,
    direccion: `${calle}, ${barrio}`,
    celular,
    dni3,
    cantidad: seleccion.chances,
    contacto_extra: f.get("contacto_extra") || ""   // campo trampa anti-bots
  };

  try {
    // text/plain evita problemas de CORS con Google Apps Script
    await fetch(CONFIG.SCRIPT_URL, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(datos)
    });

    const primerNombre = nombre.split(" ")[0];
    $("exitoTitulo").textContent = `¡Felicitaciones, ${primerNombre}!`;
    $("chancesExito").textContent = seleccion.chances;
    $("montoExito").textContent = dinero(seleccion.precio);

    const texto = `¡Hola! Soy ${nombre}. Me anoté en el sorteo con el pack de ${seleccion.chances} chances (${dinero(seleccion.precio)}). Te paso el comprobante de la transferencia.`;
    $("waBtn").href = `https://wa.me/${CONFIG.WHATSAPP_NUMERO}?text=${encodeURIComponent(texto)}`;

    $("vistaForm").style.display = "none";
    $("mensajeExito").style.display = "block";
    $("modal").querySelector(".modal-content").scrollTop = 0;
  } catch (err) {
    console.error(err);
    mostrarError("No pudimos registrar tus datos. Revisá tu conexión e intentá de nuevo, o escribinos por WhatsApp.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Registrar mi participación";
  }
});

/* ---------- Inicio ---------- */
document.querySelectorAll(".js-alias").forEach((el) => (el.textContent = CONFIG.ALIAS));
document.querySelectorAll(".js-titular").forEach((el) => (el.textContent = CONFIG.TITULAR));
renderPaquetes();
actualizarResumen();
const timerId = setInterval(actualizarTimer, 1000);
actualizarTimer();
