
if (window.top !== window.self) { document.documentElement.style.display = "none"; }


const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwmtEkxX2nznLy3D2f0zypJwdsx9HMXfPHxy8qodAZvAkAD4tBF-Z9LZ7QNo61I1QHD/exec";


const $ = (id) => document.getElementById(id);
let adminPass = ""; // solo vive en memoria mientras la pestaña está abierta

async function llamar(action) {
  const res = await fetch(SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, password: adminPass })
  });
  return await res.json();
}

async function login() {
  const pass = $("passInput").value;
  if (!pass) return alert("Ingresá la contraseña.");
  const btn = $("btnLogin");
  btn.disabled = true;
  btn.textContent = "Verificando...";
  adminPass = pass;
  try {
    const r = await llamar("resumen");
    if (!r.ok) {
      adminPass = "";
      alert(r.error || "Contraseña incorrecta");
      return;
    }
    $("passInput").value = "";
    $("loginBox").style.display = "none";
    $("adminPanel").style.display = "block";
    mostrarResumen(r);
  } catch (err) {
    adminPass = "";
    console.error(err);
    alert("No se pudo conectar con el servidor. Revisá tu conexión.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Ingresar";
  }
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
    const r = await llamar("resumen");
    if (!r.ok) throw new Error(r.error || "Error");
    mostrarResumen(r);
  } catch (err) {
    console.error(err);
    alert("Error al leer los datos. Revisá la consola.");
    $("btnSortear").textContent = "🎲 Ejecutar sorteo ahora";
  } finally {
    $("loader").style.display = "none";
  }
}

function linea(clase, texto) {
  const s = document.createElement("span");
  s.className = clase;
  s.textContent = texto; // textContent evita inyección de HTML desde la planilla
  return s;
}

async function ejecutarSorteo() {
  const btn = $("btnSortear");
  btn.disabled = true;
  btn.textContent = "Sorteando...";
  try {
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

$("btnLogin").addEventListener("click", login);
$("passInput").addEventListener("keydown", (e) => { if (e.key === "Enter") login(); });
$("btnSortear").addEventListener("click", ejecutarSorteo);
$("btnActualizar").addEventListener("click", cargarDatos);
