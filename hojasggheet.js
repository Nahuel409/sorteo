/**
 * ============================================================
 *  SCRIPT DE GOOGLE (Apps Script) · Sorteo Betos Bar
 * ============================================================
 *  ANTES DE PUBLICAR:
 *  1) Extensiones > Apps Script > pegá este código (reemplaza todo).
 *  2) Configuración del proyecto (⚙️) > Propiedades del script >
 *     Agregar propiedad:  ADMIN_PASSWORD = (tu contraseña nueva)
 *  3) Implementar > Administrar implementaciones > ✏️ Editar >
 *     Versión: "Nueva versión" > Implementar.
 *     (Ejecutar como: YO · Quién tiene acceso: Cualquier persona)
 *  4) La planilla NO debe estar compartida por link con nadie.
 * ============================================================
 */

const SHEET_NAME = "Hoja 1";            // nombre de la pestaña
const PACKS_VALIDOS = [3, 8, 20, 30];   // tiene que coincidir con PAQUETES de app.js
const MAX_REGISTROS_POR_MINUTO = 120;   // freno global anti-spam
const MAX_REGISTROS_POR_PERSONA = 3;    // por celular+DNI cada 10 minutos
const MAX_FALLOS_LOGIN = 5;             // intentos de contraseña antes de bloquear
const BLOQUEO_SEGUNDOS = 900;           // 15 minutos

// ---- Reglas de validación (iguales a las de la web) ----
const LETRAS = "A-Za-zÀ-ÖØ-öø-ÿ";
const TOK = "[" + LETRAS + "0-9]+";
const RE_NOMBRE = new RegExp("^[" + LETRAS + "]{2,}(?: [" + LETRAS + "]{2,})+$");
const RE_DIRECCION = new RegExp("^" + TOK + "(?: " + TOK + ")* \\d{1,6}, " + TOK + "(?: " + TOK + ")*$");
const RE_LETRA = new RegExp("[" + LETRAS + "]");
const RE_CELULAR = /^[0-9 ]+$/;
const RE_DNI3 = /^\d{3}$/;

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function limpiar(v) {
  return String(v == null ? "" : v).normalize("NFC").replace(/\s+/g, " ").trim();
}

// ------------------------------------------------------------
//  GET: ya NO devuelve datos de nadie
// ------------------------------------------------------------
function doGet(e) {
  return json({ ok: true });
}

// ------------------------------------------------------------
//  POST: registro de participantes y acciones del admin
// ------------------------------------------------------------
function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || "";
    if (raw.length > 3000) return json({ ok: false, error: "Solicitud inválida" });
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return json({ ok: false, error: "Solicitud inválida" });

    if (data.action) return adminAccion(data);
    return registrar(data);
  } catch (err) {
    return json({ ok: false, error: "Solicitud inválida" });
  }
}

// ------------------------------------------------------------
//  REGISTRO DE PARTICIPANTES (público)
// ------------------------------------------------------------
function registrar(data) {
  // Campo trampa: los bots lo completan, las personas no. Respondemos "ok" sin guardar nada.
  if (data.contacto_extra) return json({ ok: true });

  const nombre = limpiar(data.nombre);
  const direccion = limpiar(data.direccion);
  const celular = limpiar(data.celular);
  const dni3 = limpiar(data.dni3);
  const cantidad = Number(data.cantidad);

  const digitos = celular.replace(/ /g, "");
  const partes = direccion.split(", ");
  const barrio = partes.length === 2 ? partes[1] : "";

  if (
    !RE_NOMBRE.test(nombre) || nombre.length > 60 ||
    !RE_DIRECCION.test(direccion) || direccion.length > 100 || !RE_LETRA.test(barrio) ||
    !RE_CELULAR.test(celular) || digitos.length < 8 || digitos.length > 13 ||
    !RE_DNI3.test(dni3) ||
    !Number.isInteger(cantidad) || PACKS_VALIDOS.indexOf(cantidad) === -1
  ) {
    return json({ ok: false, error: "Datos inválidos" });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000); // evita que dos compras simultáneas repitan IDs
  try {
    // Frenos anti-spam
    const cache = CacheService.getScriptCache();
    const kMin = "g_" + Math.floor(Date.now() / 60000);
    const kPersona = "u_" + digitos + "_" + dni3;
    const nMin = Number(cache.get(kMin) || 0);
    const nPersona = Number(cache.get(kPersona) || 0);
    if (nMin >= MAX_REGISTROS_POR_MINUTO || nPersona >= MAX_REGISTROS_POR_PERSONA) {
      return json({ ok: false, error: "Demasiadas solicitudes" });
    }
    cache.put(kMin, nMin + 1, 90);
    cache.put(kPersona, nPersona + 1, 600);

    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
    if (!sheet) return json({ ok: false, error: "Configuración incorrecta" });

    const ultimaFila = sheet.getLastRow();
    const ultimoId = ultimaFila > 1
      ? parseInt(String(sheet.getRange(ultimaFila, 1).getValue()).replace("P-", "")) || 0
      : 0;

    const ahora = new Date();
    const filas = [];
    for (let i = 1; i <= cantidad; i++) {
      const id = "P-" + String(ultimoId + i).padStart(4, "0");
      // El estado SIEMPRE arranca en PENDIENTE: solo el dueño de la planilla lo pasa a PAGADO
      filas.push([id, ahora, nombre, direccion, celular, dni3, "PENDIENTE", cantidad]);
    }

    const primera = sheet.getLastRow() + 1;
    // Formato texto: la planilla nunca interpreta lo recibido como fórmula y no pierde ceros del DNI
    sheet.getRange(primera, 1, filas.length, 1).setNumberFormat("@");
    sheet.getRange(primera, 3, filas.length, 5).setNumberFormat("@");
    sheet.getRange(primera, 2, filas.length, 1).setNumberFormat("dd/MM/yyyy HH:mm:ss");
    sheet.getRange(primera, 1, filas.length, filas[0].length).setValues(filas);

    return json({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------
//  ADMIN (protegido con contraseña guardada en el servidor)
// ------------------------------------------------------------
function iguales(a, b) { // comparación sin cortar en la primera diferencia
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function adminAccion(data) {
  const cache = CacheService.getScriptCache();
  if (cache.get("bloqueado")) {
    return json({ ok: false, error: "Demasiados intentos fallidos. Esperá 15 minutos e intentá de nuevo." });
  }

  const real = PropertiesService.getScriptProperties().getProperty("ADMIN_PASSWORD");
  if (!real) return json({ ok: false, error: "Falta configurar ADMIN_PASSWORD en el script de Google." });

  if (!iguales(String(data.password || ""), real)) {
    const fallos = Number(cache.get("fallos") || 0) + 1;
    cache.put("fallos", String(fallos), BLOQUEO_SEGUNDOS);
    if (fallos >= MAX_FALLOS_LOGIN) cache.put("bloqueado", "1", BLOQUEO_SEGUNDOS);
    return json({ ok: false, error: "Contraseña incorrecta" });
  }
  cache.remove("fallos");

  const pagados = leerPagados();

  if (data.action === "resumen") {
    const unicos = {};
    pagados.forEach((p) => { unicos[p.celular + "-" + p.dni3] = true; });
    return json({ ok: true, pagados: pagados.length, unicos: Object.keys(unicos).length });
  }

  if (data.action === "sortear") {
    if (pagados.length === 0) return json({ ok: false, error: "No hay participaciones pagadas." });
    const azar = parseInt(Utilities.getUuid().replace(/-/g, "").slice(0, 12), 16) / Math.pow(16, 12);
    const g = pagados[Math.floor(azar * pagados.length)];
    return json({ ok: true, ganador: g });
  }

  return json({ ok: false, error: "Acción desconocida" });
}

function leerPagados() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet) return [];
  const rows = sheet.getDataRange().getValues();
  return rows.slice(1)
    .filter((r) => String(r[6]).trim().toUpperCase() === "PAGADO")
    .map((r) => ({
      id: String(r[0]),
      nombre: String(r[2]),
      celular: String(r[4]),
      dni3: String(r[5]).padStart(3, "0")
    }));
}
