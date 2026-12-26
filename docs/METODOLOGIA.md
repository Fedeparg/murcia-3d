# Cómo se hizo y cómo repetirlo

Guía para rehacer Murcia 3D, llevarlo a otra ciudad o mejorar el método. Los convenios de coordenadas y formatos están en [TECNICO.md](TECNICO.md); cada guion explica al principio qué lee y qué escribe.

## La idea

1. Reunir todo lo abierto que haya sobre la ciudad: callejero, plantas de edificios, alturas, relieve, foto aérea y fotos a pie de calle.
2. Cruzarlo con guiones de Python hasta tener calles, suelo, edificios y árboles sin contradicciones entre sí.
3. Guardarlo en teselas pequeñas y dibujarlo con three.js. No hay modelos descargados ni texturas de fuera: las formas y los materiales los genera el código.
4. Comparar el juego con la foto real desde el mismo punto, apuntar las diferencias que más se notan, corregir la regla y repetir.

El paso 4 es el que más tiempo lleva y el que más mejora el resultado.

## Quién lo hizo

El código lo escribió Claude, la IA de Anthropic, con Claude Code. Una persona puso la idea, probó el juego y decidió qué estaba mal y qué iba primero.

Al principio trabajó una sola sesión. Después se repartió entre ocho agentes en paralelo: calles, edificios, monumentos, autovías y colisiones, vegetación, luz y rendimiento, conducción y tráfico, y La Alberca. Una sesión coordinadora juntaba los cambios, los probaba y los subía. Lo que hizo falta para que no se estorbasen:

- Cada fichero tenía un solo dueño.
- Cada agente ensayaba en una copia y sólo publicaba en la carpeta común lo ya probado, de uno en uno.
- Los generadores pesados iban por turnos: tres a la vez tardaban 15 minutos cada uno, y de uno en uno, 90 segundos.
- Las pruebas largas se mandaban a otras máquinas.
- Antes de cada versión se probaba una copia congelada, no la carpeta en la que todos escribían.

## Fuentes, una a una

| Fuente | Qué se saca | Guion | Cómo se obtiene |
|---|---|---|---|
| [Overture Maps](https://overturemaps.org), versión 2026-12-16.0 (incluye [OpenStreetMap](https://www.openstreetmap.org/copyright)) | Calles, cruces, giros prohibidos, edificios, usos del suelo, agua, comercios | `01_download.py` | Libre, sin clave |
| [OpenAddresses](https://openaddresses.io), dentro de Overture | Calles y números del buscador | `01`, `25_lugares.py` | Libre |
| [Catastro](https://www.sedecatastro.gob.es) a través de [EUBUCCO v0.1](https://eubucco.com) (copia en Source Cooperative) | Planta, año, uso y altura de cada edificio | `06_catastro.py` | Libre |
| [GlobalBuildingAtlas](https://github.com/zhu-xlab/GlobalBuildingAtlas), TUM | Altura de edificios | `04_heights.py` | **A mano**, ver abajo |
| [Mapterhorn](https://mapterhorn.com), que en España reúne datos del IGN | Relieve | `02_terrain.py` | Libre |
| [Copernicus DEM](https://dataspace.copernicus.eu) de 30 m | Altura de edificios donde falta lo anterior | `04_heights.py` | Libre |
| [Sentinel-2](https://dataspace.copernicus.eu), Copernicus | Color del terreno lejano | `03_rasters.py` | Libre |
| [Altura de copas](https://github.com/facebookresearch/HighResCanopyHeight), Meta y WRI | Dónde hay árboles y cuánto miden | `03_rasters.py`, `03b_chm2.py` | Libre |
| [PNOA](https://pnoa.ign.es), Instituto Geográfico Nacional | Foto aérea: anchos de calle, carriles, árboles, piscinas, color del suelo | `07_pnoa.py`, `27_firme.py`, `23_pnoa.py` | Libre; pocas conexiones a la vez |
| [Mapillary](https://www.mapillary.com) | Fotos a pie de calle para medir y comparar; posición de señales, farolas y postes | `08_calle.py`, `08b_objetos.py`, `09_vistas.py` | Clave gratuita |
| Fotos de fachada del Catastro | Color, material, balcones y bajos | `07_fachadas.py`, `08_fichas.py` | Libre, pero acabó rechazando las peticiones |
| [Wikimedia Commons](https://commons.wikimedia.org) | Fotos de monumentos | `tools/commons.py` | Libre; pide un contacto y poca velocidad |
| [Open-Meteo](https://open-meteo.com) | El tiempo que hace ahora | `app/js/weather.js` | Libre, en directo |

**Ninguna foto a pie de calle está en el repositorio ni se usa como textura.** Salen personas y matrículas, así que sólo se miran para copiar forma, medida y color. Tampoco se ha usado Google Street View ni Google Maps, porque sus condiciones no lo permiten.

## Rehacer los datos

Se hizo con Python 3.13 y Node 22, en una máquina de 4 núcleos y 16 GB.

```bash
python3 -m venv venv && . venv/bin/activate
pip install numpy scipy shapely pyproj pyarrow pyogrio rasterio duckdb pillow mapbox_earcut pmtiles aiohttp requests matplotlib certifi
mkdir -p data/raw shots
```

Las alturas de TUM se bajan a mano (316 MB):

```bash
curl -o data/raw/gba.parquet https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/tge-labs/globalbuildingatlas-lod1/w005_n40_e000_n35.parquet
```

Desde la raíz del repositorio, el orden es:

1. **Descargas:** `01` → `02` → `03`, `03b` → `04` → `06` → `07_pnoa`. Aparte, si se quieren fotos: `08_calle`, `08b_objetos`, `07_fachadas`.
2. **Calles y relieve:** `10` → `11` → `12` (lanza `12b`) → `13`.
3. **Edificios, árboles y suelo:** `31` → `20` → `24_vegetacion` → `arbolado` → `21`.
4. **Navegación, mobiliario y autovías:** `22` → `node tools/nivel.mjs` → `24_street` → `26` → `27 mide`.
5. **Lo que queda:** `22b`, `23_pnoa`, `25`, `30`, `32`.

Avisos para quien lo intente:

- **La cadena no se ha ejecutado nunca entera desde cero.** Se fue construyendo por partes, así que puede faltar algún paso intermedio o fallar el orden en algún punto.
- La versión de Overture va escrita en `01_download.py`. Las antiguas se retiran; si falla, pon la más reciente. Las posiciones cambian un poco entre versiones y algunos arreglos a mano pueden dejar de coincidir.
- `08_calle.py`, `08b_objetos.py`, `09_vistas.py` y `tools/calle.py` **no envían la clave de Mapillary**: aquí la añadía la red. Hay que incluir la cabecera `Authorization: OAuth TU_CLAVE` en las peticiones a `graph.mapillary.com`.
- Los datos de `app/data` son anteriores a los últimos cambios de `20_buildings.py`. Al regenerar, los edificios no saldrán exactamente iguales.

### Llevarlo a otra ciudad

Cambia el origen en `pipeline/geo.py`, los recuadros de `01`, `02`, `03`, `04` y `06`, y los nombres de las teselas descargadas. Vacía lo hecho a mano para Murcia: `avenidas*`, `autovias*`, `fichas*`, `medidas_alberca.json`, `suelos_alberca.json`, `huellas.json`, `plantados.json`, `arreglos_calles.json`, `sin_cercas.json`, `31_singulares.json` y los ficheros `app/js/lm_*.js`. Fuera de España hay que sustituir el Catastro y el PNOA.

## Cómo se decide cada cosa

- **Calles.** El callejero da el eje, pero no un ancho fiable. Se cortaron unas 36.000 secciones de la foto aérea para leer bordillos, líneas y aparcamiento, y con eso se corrige el eje y el ancho (`anchos.py`). Las avenidas se midieron una a una y se escribieron como fichas de texto (`avenidas_notas.txt`).
- **Cuestas y puentes.** Todas las rasantes se calculan juntas: siguen el relieve, son suaves, casan en los cruces y dejan altura bajo los puentes. Después el terreno se adapta a la calle, y no al revés (`12_clearance.py`).
- **Edificios.** Planta, año, uso y altura son reales. El estilo se deduce de ellos: un bloque de 1970 no se dibuja como uno de 2008. Donde hubo fotos, se anotaron rasgos de la fachada real (`fichas.json`).
- **Mobiliario.** Donde hay fotos, señales, semáforos y farolas van donde Mapillary los detectó, con un error típico de 1 a 4 m, y se ajustan a la acera. Donde no las hay, se siguen reglas.
- **Árboles.** Salen uno a uno de cruzar la altura de copas con la foto aérea. La especie se estima.
- **Monumentos.** Están modelados con código a partir de fotos y de su planta real (`app/js/lm_*.js`).

## Cómo se comprueba

Con capturas sueltas no basta: los fallos aparecen donde no estás mirando. La mayoría de las pruebas funcionan sin tarjeta gráfica y usan el mismo código que el juego.

| Orden | Qué comprueba |
|---|---|
| `node tools/ruta.mjs coche:umu` | Hace el viaje entero con tráfico y apunta golpes, caídas, saltos y atascos |
| `node tools/calzadas.mjs` | Que nada invada autovías ni puentes; con `--todo`, el resto de calles |
| `node tools/barrido.mjs` | Mira la ruta desde arriba y busca huecos y estorbos |
| `node tools/finitos.mjs` | Construye las 2.400 teselas y busca valores imposibles |
| `node tools/pulsa.mjs` | Pulsa las teclas de verdad y comprueba el cambio de vehículo |
| `node tools/medir.mjs media lugares` | Llamadas de dibujo y triángulos en cada sitio |
| `node tools/play.mjs` | Capturas en el punto y a la hora que se pida (necesita Playwright) |
| `tools/contraste.sh` | Hojas con la foto real y el juego lado a lado, en puntos al azar |

## Qué haríamos distinto

- **Mirar primero la cobertura de fotos.** Es lo que marca el techo de calidad. El centro y las avenidas mejoraron mucho; hay barrios sin una sola foto a menos de 500 m, y ahí todo es suposición.
- **Medir los anchos de calle antes de poner nada encima.** Se hizo tarde. Al corregirlos, vallas, setos y casas que antes estaban en su sitio quedaron dentro de la calzada.
- **Preparar las pruebas automáticas desde el principio.** Un repaso de todo el mapa encontró en una tarde más de 1.800 defectos que nadie había visto.
- **Arreglar la regla antes que el caso.** Un cambio general mejora miles de sitios; lo hecho a mano se rompe al regenerar.
- **Comparar siempre con la foto.** Sin ella es fácil acabar con algo bonito que no se parece a la ciudad.

## Por dónde seguir

1. **Casas que pisan la calzada**, el defecto más común. El Catastro y el callejero no coinciden en las calles estrechas: hay que recortar la planta en `20_buildings.py`.
2. **Más fotos.** Subir recorridos a Mapillary mejora el mapa para todo el mundo y da base para los barrios que hoy son inventados.
3. **Medir la fluidez** con tarjetas gráficas reales y quitar el tirón que aparece al rehacer las sombras (`sky.js`).
4. **Automatizar la lectura de fachadas**, que ahora se anota a ojo.

La lista de fallos con sus coordenadas está en [defectos.md](defectos.md) y `defectos.json`.
