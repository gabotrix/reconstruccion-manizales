# Reconstrucción de Manizales · información pública

La página pública del Plan de Recuperación Manizales después del sismo del 10 de agosto de 2026, de la Alcaldía de
Manizales.

## La página informativa (raíz)

- `index.html`: el diseño 2.0 (principal desde el 2-dic-2026), con los colores del Centro de Atención del Plan
  (azul #254C9B y amarillo #F6BA0E). La portada va con la foto de la ciudad, sin vector. La ilustración de la pieza
  oficial (catedral, montañas y personas) se usa una sola vez, de fondo en «Nuestro propósito»:
  `img/vectores/catedral-plan-azul.svg`. La pieza original está en el zip `INFI_RECUPERACION` (`.ai` y `.pdf`).
- Contenido (3-dic-2026, pedido de Manuel): menús «El plan», «Líneas de acción», «Cifras» y «Centro de atención».
  Las ocho líneas (qué cubre, cómo lo cubre, cifras o resultados) y el cronograma de tres fases salen de la
  presentación «Recuperación Patrimonial bicameral 031226». No hay franja de emergencia ni sección «De dónde salen
  las cifras». Los estilos de esas dos secciones están en `css/lineas.css`.
- Estilos: `css/v2.css` (base), `css/mapa.css` (mapa de comunas) y `css/secciones.css` (proceso, equipo, licencias,
  portada y paleta). Código: `js/pre.js`, `js/ui.js` (animaciones) y `js/app.js` (datos, mapa y tabla).
- `/home-2/` redirige a la raíz: ahí estuvo la propuesta 2.0 mientras se comparaba.
- Tres archivos de cifras sumadas en `datos/`:
  - `cifras.json`: el corte diario de la plataforma (visitas, resultados por comuna, demoliciones, predios afectados).
  - `comunas.json`: los contornos de las comunas para el mapa.
  - `arp.json`: lo que no trae el corte diario. Las asignaciones ARP (edificaciones y comercio), los comercios
    afectados, las cifras de cada paso del proceso y el detalle por comuna de las capas «ARP Reparación» y «ARP Comercio».
    El corte diario no lo toca; sus cifras quedan de respaldo si la función en vivo falla.

Las cifras no contienen nombres, direcciones, números prediales ni ningún dato que identifique a una persona o una
vivienda (Ley 1581 de 2012).

### Cifras en vivo (activas desde el 19-nov-2026)

**Ojo con `/datos/` en planrecuperacionmanizales.gov.co.** Ese dominio apunta al servidor propio y su Caddy sirve
`/datos/` desde una copia del servidor (no desde este repo). Allá no existe `arp.json` (404) y el `cifras.json` quedó
del 25-nov. Por eso la dirección de la función en vivo está fija en `js/app.js` (`EN_VIVO_URL`) y la página la pide
apenas abre, sin esperar a los archivos: los de `/datos/` solo sirven de respaldo si la función falla.

La función `cifras-publicas` corre en el servidor de la plataforma. Su código y el cambio de base que la acompaña están
en `servidor/cifras-publicas/` (`index.ts` se publica con `funcion-publicar` y `cambio.sql` se aplica con `sql-cambio`).

- **Asignación ARP = oficio generado**, como en la sala. Edificaciones salen de `arp_socializacion` y comercio de
  `comercio_casos`.
- **La comuna de cada asignación:** la del predio de la visita. Para el comercio, la de sus coordenadas o, si no las
  tiene, la de su barrio.
- **Las visitas, las comunas y las demoliciones** salen de `publico_cifras()`, la misma fuente del corte diario.
- **Caché:** la respuesta se guarda 5 minutos en `public.publico_web_cache`.

Si `datos/arp.json` trae `"en_vivo": "https://api.manizalesconstruye.camacolcaldas.com/functions/v1/cifras-publicas"`,
la página consulta esa dirección al abrir y cada 5 minutos, y sus cifras reemplazan a las de los archivos. Si falla,
quedan las del último corte. La política de seguridad de la página solo permite conectarse con ese servidor.

La función responde un GET público, sin sesión, con cifras sumadas y nada más:

```json
{
  "cifras": { "...": "lo mismo que datos/cifras.json" },
  "arp": {
    "corte": "2026-11-19T21:56:00Z",
    "afectados": { "comercios": 2000 },
    "asignaciones": { "edificaciones": { "n": 48, "valor": 757645391 }, "comercio": { "n": 56, "valor": 626824779 } },
    "pasos": { "visita": null, "valoracion": null, "socializados": null, "asignados": null, "entregados": null },
    "comunas": {
      "8": {
        "rep": { "n": 5, "valor": 80000000 },
        "com": { "n": 4, "valor": 20000000, "severidad": { "Severo": 1, "Leve o moderado": 2, "Básico": 1 } }
      }
    }
  }
}
```

- `cifras` y `arp` son opcionales: lo que falte se toma de los archivos.
- Un paso en `null` no se muestra. Cuando se publique, el número sale en la tarjeta de ese paso (también puede ser
  `{ "n": 120, "txt": "aportes entregados con resolución" }`).
- Mientras `comunas` venga vacío, la ficha del mapa dice que el detalle por comuna se está consolidando, y la tabla no
  muestra las columnas de ARP asignados.
- `comunas` usa el número de la comuna como llave, más `rural` y `sin_ubicar`.

## El Centro de atención (`atencion/`)

Formulario que crea un caso en «Atención y casos» de la plataforma y devuelve su número (ATN-0000). Envía a la función
pública `ventanilla` (acción `caso`); el código de esa función y su SQL están en `servidor/ventanilla/`. También se
atiende por `pqr@planrecuperacionmanizales.gov.co`.

La antigua ventanilla única (`ventanilla/`), que permitía pedir visitas por la web, se retiró del sitio el 2-dic-2026.

## Fotos

Las de `img/fotos/` son de uso libre; sus autores y licencias están en `img/fotos/CREDITOS.md` y en «Sobre estos datos»
(las de Wikimedia Commons lo exigen).

Para verla en un equipo: `python -m http.server 8992` en esta carpeta y abrir `http://127.0.0.1:8992`.
