-- Centro de atención de la página pública (planrecuperacionmanizales.gov.co/atencion/).
-- El formulario crea un caso en «Atención y casos» de la sala (atencion_casos), como si lo registrara el equipo.
-- Pedido de Manuel González, 3-dic-2026.
--
-- Solo la llama la función de borde «ventanilla» (acción «caso»), con service_role. No devuelve datos personales:
-- responde el número del caso (ATN-0000) o un error corto.
-- Protecciones: 6 casos al día por IP, y la misma persona con la misma dirección no abre dos casos en 7 días.
-- Idempotente: se puede correr dos veces sin daño (create or replace + permisos). No toca filas existentes.
-- 7-dic-2026 (Manuel): la calidad del solicitante (propietario, poseedor, arrendatario, familiar) va a solicitante_calidad,
-- y el estado de hoy del inmueble (inició reparaciones, demolido, amenaza colapso) o del comercio (opera en el mismo lugar,
-- en otro local, sin abrir) va en la descripción. Los dos son opcionales aquí: una página vieja en caché no los manda.

create or replace function public.ventanilla_caso(p jsonb, p_ip text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_nombre text := nullif(left(btrim(coalesce(p->>'nombre', '')), 120), '');
  v_doc text := public.ventanilla_digitos(p->>'documento');
  v_cel text := public.ventanilla_digitos(p->>'celular');
  v_correo text := nullif(left(btrim(lower(coalesce(p->>'correo', ''))), 120), '');
  v_afectado text := lower(btrim(coalesce(p->>'afectado', '')));
  v_dir text := nullif(left(btrim(coalesce(p->>'direccion', '')), 160), '');
  v_barrio text := nullif(left(btrim(coalesce(p->>'barrio', '')), 80), '');
  v_visita text := lower(btrim(coalesce(p->>'visita', '')));
  v_previo text := nullif(left(btrim(coalesce(p->>'caso_previo', '')), 60), '');
  v_que text := nullif(left(btrim(coalesce(p->>'descripcion', '')), 1500), '');
  v_que_es text;
  v_calidad text := lower(btrim(coalesce(p->>'calidad', '')));
  v_estado text := lower(btrim(coalesce(p->>'estado_actual', '')));
  v_estado_t text;
  v_n int; v_ya int; v_id bigint; v_cons int;
begin
  if v_nombre is null or length(v_nombre) < 3
     or v_doc is null or length(v_doc) not between 5 and 15
     or v_cel is null or length(v_cel) not between 7 and 12
     or v_afectado not in ('inmueble', 'comercio')
     or v_visita not in ('si', 'no', 'no_sabe')
     or v_dir is null or length(v_dir) < 5
     or v_que is null or length(v_que) < 10 then
    return jsonb_build_object('error', 'datos');
  end if;
  if v_correo is not null and v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then v_correo := null; end if;
  v_que_es := case v_afectado when 'comercio' then 'establecimiento comercial' else 'vivienda u otro inmueble' end;
  if v_calidad not in ('propietario', 'poseedor', 'arrendatario', 'familiar') then v_calidad := null; end if;
  v_estado_t := case when v_afectado = 'inmueble' then case v_estado when 'inicio_reparaciones' then 'Ya inició reparaciones'
                       when 'demolido' then 'Fue demolido' when 'amenaza_colapso' then 'Amenaza colapso'
                       when 'ninguna' then 'Ninguna de las anteriores (no ha iniciado reparaciones, no fue demolido ni amenaza colapso)' end
                     else case v_estado when 'mismo_lugar' then 'Está operando en el mismo lugar'
                       when 'otro_local' then 'Está operando en otro local' when 'sin_abrir' then 'No ha vuelto a abrir' end end;

  -- Tope: 6 casos al día desde una misma IP.
  select count(*) into v_n from ventanilla_eventos
   where accion = 'caso' and ok and ip = p_ip and creado_en > now() - interval '1 day';
  if v_n >= 6 then return jsonb_build_object('error', 'demasiados'); end if;

  -- La misma persona, por la misma dirección, con un caso de la página aún abierto en los últimos 7 días: no se duplica.
  select c.consecutivo into v_ya from atencion_casos c
   where c.origen = 'pagina_web'
     and public.ventanilla_digitos(c.solicitante_documento) = v_doc
     and public.consulta_norm_dir(c.direccion) = public.consulta_norm_dir(v_dir)
     and c.estado not in ('cerrado_resuelto', 'cerrado_sin_solucion', 'trasladado')
     and c.creado_en > now() - interval '7 days'
   order by c.creado_en desc limit 1;
  if v_ya is not null then
    insert into ventanilla_eventos (accion, ip, huella, ok) values ('caso', p_ip, left(md5('ATN' || v_ya), 12), false);
    return jsonb_build_object('codigo', 'ATN-' || lpad(v_ya::text, 4, '0'), 'repetida', true);
  end if;

  insert into atencion_casos (tipo, canal, solicitante_nombre, solicitante_documento, solicitante_calidad, telefono, correo,
                              direccion, barrio, asunto, descripcion, estado, origen, creado_por)
  values ('atencion', 'Página web (automático)', v_nombre, v_doc, v_calidad, v_cel, v_correo, v_dir, v_barrio,
          'Caso enviado por la página web · ' || v_que_es,
          v_que || E'\n\n' || concat_ws(E'\n',
            'Quien escribe es: ' || case v_calidad when 'familiar' then 'familiar del afectado' else v_calidad end,
            'Afectación en: ' || v_que_es,
            'Cómo está hoy: ' || v_estado_t,
            '¿Ya le hicieron visita técnica para valorar sus afectaciones?: ' || case v_visita when 'si' then 'Sí' when 'no' then 'No' else 'No sabe' end,
            'Caso o radicado anterior: ' || v_previo),
          'nuevo', 'pagina_web', 'Automático · página web')
  returning id, consecutivo into v_id, v_cons;

  insert into atencion_seguimientos (caso_id, tipo, texto, autor)
  values (v_id, 'nota', 'Caso registrado desde el formulario del Centro de atención de la página web.', 'Automático · página web');

  insert into ventanilla_eventos (accion, ip, huella, ok) values ('caso', p_ip, left(md5('ATN' || v_cons), 12), true);
  return jsonb_build_object('codigo', 'ATN-' || lpad(v_cons::text, 4, '0'), 'repetida', false);
end $function$;

revoke all on function public.ventanilla_caso(jsonb, text) from public, anon, authenticated;
grant execute on function public.ventanilla_caso(jsonb, text) to service_role;
