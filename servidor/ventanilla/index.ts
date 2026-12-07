// ventanilla (11-nov-2026): la ventanilla única de la página pública de la reconstrucción
// (gabotrix.github.io/reconstruccion-manizales). Es la ÚNICA puerta de esa página a la plataforma, y es pública: no
// pide sesión ni llave. Por eso no hace nada por su cuenta: cada acción es una función SQL de la base
// (sala-datos-fuente/ventanilla/1-ventanilla.sql), con su tope de intentos por IP y por predio, y ninguna devuelve
// nombres, cédulas ni teléfonos.
//   buscar       { q }                                  → predios de catastro por dirección o número predial
//   consultar    { id22, documento }                    → el estado del predio, solo si la cédula está vinculada a él
//   solicitar    { id22?, direccion?, barrio?, nombre, documento, celular, correo?, calidad?, afectacion, peligro?,
//                  autoriza: true, sitio: "" }          → radicado VU-AAAA-NNNNN en solicitudes_sin_visita
//   seguimiento  { radicado, documento }                → estado de esa solicitud
//   caso         { nombre, documento, celular, correo?, afectado: inmueble|comercio, direccion, barrio?,
//                  visita: si|no|no_sabe, caso_previo?, descripcion, autoriza: true, sitio: "",
//                  calidad?: propietario|poseedor|arrendatario|familiar, estado_actual? (7-dic) }
//                                                       → caso ATN-NNNN en atencion_casos («Atención y casos» de la sala)
//                  (3-dic-2026, Manuel: formulario del Centro de atención de planrecuperacionmanizales.gov.co/atencion/)
// `sitio` es un campo trampa: la página lo deja vacío y oculto; si llega con algo, es un robot.
// No va en FUNCIONES_CON_JWT: no hay sesión que validar.

import { createClient } from "jsr:@supabase/supabase-js@2";

const ORIGENES = new Set([
  "https://gabotrix.github.io",
  "https://planrecuperacionmanizales.gov.co",
  "https://www.planrecuperacionmanizales.gov.co",
  "http://127.0.0.1:8992",
  "http://localhost:8992",
  ...(Deno.env.get("VENTANILLA_ORIGENES") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
]);
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } });

function cors(req: Request): Record<string, string> {
  const o = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ORIGENES.has(o) ? o : "https://gabotrix.github.io",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}
const responde = (req: Request, cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { ...cors(req), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

// La IP real: Caddy sobrescribe cf-connecting-ip con la de la conexión, así que el cliente no la puede inventar.
function ipDe(req: Request): string {
  const ip = (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-real-ip") ?? "").trim();
  return /^[0-9a-f:.]{3,45}$/i.test(ip) ? ip : "sin-ip";
}
const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return responde(req, { error: "metodo" }, 405);
  const largo = Number(req.headers.get("content-length") ?? "0");
  if (largo > 16000) return responde(req, { error: "datos" }, 413);
  let c: Record<string, unknown> = {};
  try { c = await req.json(); } catch (_) { return responde(req, { error: "datos" }, 400); }
  if (!c || typeof c !== "object") return responde(req, { error: "datos" }, 400);
  const ip = ipDe(req);

  let r: { data: unknown; error: unknown };
  switch (c.accion) {
    case "buscar":
      r = await db.rpc("ventanilla_buscar", { q: texto(c.q, 120), p_ip: ip });
      break;
    case "consultar":
      r = await db.rpc("ventanilla_consultar", { p_id22: texto(c.id22, 22), p_doc: texto(c.documento, 20), p_ip: ip });
      break;
    case "seguimiento":
      r = await db.rpc("ventanilla_seguimiento", { p_radicado: texto(c.radicado, 20), p_doc: texto(c.documento, 20), p_ip: ip });
      break;
    case "solicitar": {
      if (texto(c.sitio, 200)) return responde(req, { radicado: "VU-0000-00000", repetida: false }); // robot: no se guarda
      if (c.autoriza !== true) return responde(req, { error: "autoriza" }, 400);
      const p = {
        id22: texto(c.id22, 22), direccion: texto(c.direccion, 160), barrio: texto(c.barrio, 80),
        nombre: texto(c.nombre, 120), documento: texto(c.documento, 20), celular: texto(c.celular, 20),
        correo: texto(c.correo, 120), calidad: texto(c.calidad, 40), afectacion: texto(c.afectacion, 1200),
        peligro: c.peligro === true,
      };
      r = await db.rpc("ventanilla_solicitar", { p, p_ip: ip });
      break;
    }
    case "caso": {
      if (texto(c.sitio, 200)) return responde(req, { codigo: "ATN-0000", repetida: false }); // robot: no se guarda
      if (c.autoriza !== true) return responde(req, { error: "autoriza" }, 400);
      const p = {
        nombre: texto(c.nombre, 120), documento: texto(c.documento, 20), celular: texto(c.celular, 20),
        correo: texto(c.correo, 120), afectado: texto(c.afectado, 20), direccion: texto(c.direccion, 160),
        barrio: texto(c.barrio, 80), visita: texto(c.visita, 20), caso_previo: texto(c.caso_previo, 60),
        descripcion: texto(c.descripcion, 1500),
        calidad: texto(c.calidad, 20), estado_actual: texto(c.estado_actual, 30),   // 7-dic (Manuel)
      };
      r = await db.rpc("ventanilla_caso", { p, p_ip: ip });
      break;
    }
    default:
      return responde(req, { error: "accion" }, 400);
  }
  if (r.error) {
    console.error("ventanilla", c.accion, (r.error as { message?: string }).message ?? r.error);
    return responde(req, { error: "servidor" }, 503);
  }
  const d = r.data as Record<string, unknown>;
  const estado = d && d.error === "demasiados" ? 429 : d && d.error ? 400 : 200;
  return responde(req, d, estado);
});
