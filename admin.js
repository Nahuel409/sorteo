// 🛡️ Evita que otra página cargue este panel dentro de un iframe
if (window.top !== window.self) { document.documentElement.style.display = "none"; }

// ⚙️ CONFIGURACIÓN: misma URL que en app.js
// 🔒 La contraseña YA NO está acá: se guarda en el script de Google (Propiedades del script)
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwmtEkxX2nznLy3D2f0zypJwdsx9HMXfPHxy8qodAZvAkAD4tBF-Z9LZ7QNo61I1QHD/exec";

// 💲 Precio de cada pack (solo para mostrarlo en la tabla). Igual que PAQUETES en app.js
const PRECIOS = { 3: 5000, 8: 10000, 20: 15000, 30: 20000 };

const $ = (id) => document.getElementById(id);
const dinero = (n) => "$" + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

let adminPass = "";      // solo vive en memoria mientras la pestaña está abierta
let compras = [];        // una entrada por compra (no por chance)
let filtro = "TODOS";
let busqueda = "";

async function llamar(action, extra = {}) {
  const res = await fetch(SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, password: adminPass, ...extra })
  });
  return await res.json();
}

/* ---------- Login ---------- */
async function login() {
  const pass = $("passInput").value;
  if (!pass) return alert("Ingresá la contraseña.");
  const btn = $("btnLogin");
  btn.disabled = true;
  btn.textContent = "Verificando...";
  adminPass = pass;
  try {
    const r = await llamar("listar");
    if (!r.ok) {
      adminPass = "";
      alert(r.error || "Contraseña incorrecta");
      return;
    }
    $("passInput").value = "";
    $("loginBox").style.display = "none";
    $("adminPanel").style.display = "block";
    aplicar(r);
  } catch (err) {
    adminPass = "";
    console.error(err);
    alert("No se pudo conectar con el servidor. Revisá tu conexión.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Ingresar";
  }
}

/* ---------- Datos y estadísticas ---------- */
function aplicar(r) {
  compras = r.compras || [];
  mostrarResumen(r);
  renderTabla();
}

function mostrarResumen(r) {
  $("statPagados").textContent = r.pagados;
  $("statPersonas").textContent = r.unicos;
  const btn = $("btnSortear");
  if (r.pagados === 0) {
    btn.disabled = true;
    btn.textContent = "No hay pagos confirmados en la planilla";
  } else {
    btn.disabled = false;
    btn.textContent = "🎲 Ejecutar sorteo ahora";
  }
}

async function cargarDatos() {
  $("loader").style.display = "block";
  $("ganadorBox").style.display = "none";
  $("btnSortear").disabled = true;
  try {
    const r = await llamar("listar");
    if (!r.ok) throw new Error(r.error || "Error");
    aplicar(r);
  } catch (err) {
    console.error(err);
    alert("Error al leer los datos. Revisá la consola.");
    $("btnSortear").textContent = "🎲 Ejecutar sorteo ahora";
  } finally {
    $("loader").style.display = "none";
  }
}

/* ---------- Tabla de participantes ---------- */
const norm = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function celda(etiqueta, texto, clase) {
  const td = document.createElement("td");
  td.setAttribute("data-label", etiqueta);
  if (clase) td.className = clase;
  td.textContent = texto; // textContent: nada de lo que venga de la planilla se interpreta como HTML
  return td;
}

function filaCompra(c) {
  const tr = document.createElement("tr");
  const pack = `${c.cantidad} chances` + (PRECIOS[c.cantidad] ? ` · ${dinero(PRECIOS[c.cantidad])}` : "");

  const tdEstado = document.createElement("td");
  tdEstado.setAttribute("data-label", "Estado");
  const badge = document.createElement("span");
  badge.className = "badge badge-" + c.estado.toLowerCase();
  badge.textContent = c.estado === "PAGADO" ? "Pagado" : c.estado === "PARCIAL" ? "Parcial" : "Pendiente";
  tdEstado.appendChild(badge);

  const tdAcc = document.createElement("td");
  tdAcc.className = "acciones";
  const btn = document.createElement("button");
  btn.type = "button";
  if (c.estado === "PAGADO") {
    btn.className = "btn btn-ghost btn-sm";
    btn.textContent = "Deshacer";
    btn.addEventListener("click", () => cambiarEstado(c, "PENDIENTE", btn));
  } else {
    btn.className = "btn btn-ok btn-sm";
    btn.textContent = "✓ Marcar pagado";
    btn.addEventListener("click", () => cambiarEstado(c, "PAGADO", btn));
  }
  tdAcc.appendChild(btn);

  tr.append(
    celda("Fecha", c.fecha),
    celda("Nombre", c.nombre, "nombre"),
    celda("Celular", c.celular),
    celda("DNI", `***${c.dni3}`),
    celda("Dirección", c.direccion),
    celda("Pack", pack),
    tdEstado,
    tdAcc
  );
  return tr;
}

function renderTabla() {
  const q = norm(busqueda).trim();
  const qSinEspacios = q.replace(/ /g, "");

  const visibles = compras.filter((c) => {
    if (filtro === "PENDIENTE" && c.estado === "PAGADO") return false;
    if (filtro === "PAGADO" && c.estado !== "PAGADO") return false;
    if (!q) return true;
    const t = norm(`${c.nombre} ${c.direccion} ${c.celular} ${c.dni3} ${c.id}`);
    return t.includes(q) || t.replace(/ /g, "").includes(qSinEspacios);
  });

  $("cntTodos").textContent = compras.length;
  $("cntPendientes").textContent = compras.filter((c) => c.estado !== "PAGADO").length;
  $("cntPagados").textContent = compras.filter((c) => c.estado === "PAGADO").length;

  $("tablaBody").replaceChildren(...visibles.map(filaCompra));
  $("tablaVacia").style.display = visibles.length ? "none" : "block";
}

async function cambiarEstado(c, nuevo, btn) {
  const palabra = nuevo === "PAGADO" ? "PAGADO" : "PENDIENTE";
  if (!confirm(`¿Marcar como ${palabra} la compra de ${c.nombre} (${c.cantidad} chances)?`)) return;

  const textoOriginal = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Guardando...";
  try {
    const r = await llamar("marcar", { id: c.id, estado: nuevo });
    if (!r.ok) throw new Error(r.error || "Error");
    c.estado = r.estado;
    mostrarResumen(r);
    renderTabla();
  } catch (err) {
    console.error(err);
    alert("No se pudo guardar el cambio: " + err.message);
    btn.disabled = false;
    btn.textContent = textoOriginal;
  }
}

/* ---------- Sorteo ---------- */
function linea(clase, texto) {
  const s = document.createElement("span");
  s.className = clase;
  s.textContent = texto;
  return s;
}

async function ejecutarSorteo() {
  const btn = $("btnSortear");
  btn.disabled = true;
  btn.textContent = "Sorteando...";
  try {
    // El sorteo se hace en el servidor
    const [r] = await Promise.all([llamar("sortear"), new Promise((ok) => setTimeout(ok, 2000))]);
    if (!r.ok) throw new Error(r.error || "Error");
    const g = r.ganador;
    $("ganadorDatos").replaceChildren(
      linea("ganador-nombre", g.nombre),
      linea("ganador-dato", `DNI: ***${g.dni3}`),
      linea("ganador-dato", `Cel: ${g.celular}`),
      linea("ganador-dato", `ID de chance ganadora: ${g.id}`)
    );
    $("ganadorBox").style.display = "block";
    btn.textContent = "Sorteo finalizado";
  } catch (err) {
    console.error(err);
    alert("No se pudo realizar el sorteo: " + err.message);
    btn.disabled = false;
    btn.textContent = "🎲 Ejecutar sorteo ahora";
  }
}

/* ---------- Eventos ---------- */
$("btnLogin").addEventListener("click", login);
$("passInput").addEventListener("keydown", (e) => { if (e.key === "Enter") login(); });
$("btnSortear").addEventListener("click", ejecutarSorteo);
$("btnActualizar").addEventListener("click", cargarDatos);
$("buscador").addEventListener("input", (e) => { busqueda = e.target.value; renderTabla(); });
$("filtros").addEventListener("click", (e) => {
  const b = e.target.closest("[data-filtro]");
  if (!b) return;
  filtro = b.dataset.filtro;
  document.querySelectorAll("#filtros .filtro").forEach((x) => x.classList.toggle("activo", x === b));
  renderTabla();
});
