# Murcia 3D

La ciudad de Murcia en 3D, en el navegador y en primera persona. Se recorre en bici, en coche o a pie, desde donde quieras hasta donde quieras, con tráfico, semáforos, tranvía, gente por la calle y el tiempo que hace ahora mismo en Murcia.

Empezó como un reto por puro aburrimiento y se fue de las manos. Aquí se queda, por si a alguien le sirve de base para otra cosa.

![Plaza del Cardenal Belluga con la catedral](docs/catedral.jpg)
![Una calle de La Alberca](docs/calle.jpg)

## Probarlo

Necesitas un navegador con WebGL2 y servir la carpeta `app` (abrir el fichero directamente no funciona):

```bash
python3 -m http.server 8000 --directory app
```

Después abre http://localhost:8000. La salida y el destino se eligen escribiendo una dirección o poniendo la ficha en el plano. En pantalla el juego se llama «Murcia en bici», su primer nombre.

## Qué esperar

Está hecho sólo con fuentes abiertas, y se nota. Como base general funciona bien; como copia fiel de Murcia, no.

- Las calles, los edificios y los árboles están en su sitio, pero **la mayoría de las fachadas son inventadas** a partir del año, el uso y la altura del edificio. Sólo unos cuantos monumentos y edificios conocidos están modelados aparte.
- El centro y las avenidas principales son lo más parecido. En los barrios sin fotos libres a pie de calle, casi todo es aproximado.
- **Hay fallos.** Quedan casas que pisan la calzada, bordillos raros, muros o setos donde no tocan, algún escalón y algún atasco de tráfico. Hay una lista en `docs/defectos.md`, sacada de una versión algo anterior.
- La gente y el tráfico son inventados.
- La fluidez depende del equipo: no está medida de forma sistemática.
- No sirve para orientarse, medir ni tomar decisiones sobre el terreno real.

El proyecto se deja tal cual, sin mantenimiento previsto.

## Qué hay dentro

- `app/`: el juego (three.js, módulos ES, sin compilación) y sus datos ya generados en `app/data`.
- `pipeline/`: los guiones de Python que generan esos datos. Las descargas originales no están en el repositorio, así que regenerarlo todo exige volver a bajar las fuentes.
- `tools/`: capturas y pruebas automáticas.
- `docs/METODOLOGIA.md`: cómo se hizo, cómo repetirlo y qué mejoraríamos.
- `docs/TECNICO.md`: coordenadas, formatos y orden de los generadores.

## Cómo está hecho

**El código lo ha escrito Claude, la IA de Anthropic, con Claude Code**; una persona puso la idea, lo probó y fue diciendo qué estaba mal. En resumen:

1. **Reunir datos abiertos** de la ciudad: callejero, Catastro, relieve, foto aérea y fotos a pie de calle.
2. **Medir sobre la foto aérea** lo que el callejero no dice: anchos, carriles, aparcamientos, árboles y suelos.
3. **Generar la ciudad con reglas.** El año, el uso y la altura reales de cada edificio deciden su aspecto. Los monumentos se modelan aparte.
4. **Comparar con fotos reales** desde el mismo sitio, corregir la regla y repetir.
5. **Probar sin mirar**: programas que recorren rutas enteras y repasan el mapa buscando golpes, huecos y estorbos.

La [guía completa](docs/METODOLOGIA.md) explica cada fuente, el orden de los guiones, cómo llevarlo a otra ciudad, qué salió mal y por dónde seguir.

## Licencia

**El código y los modelos propios son de dominio público** ([Unlicense](LICENSE)): cópialos, cámbialos o véndelos. No hace falta pedir permiso ni citar a nadie.

**Los datos y las bibliotecas de otros conservan su licencia**, y eso no lo podemos cambiar. Si reutilizas `app/data`, ten en cuenta sobre todo que OpenStreetMap obliga a citar y a compartir igual, y que una de las fuentes de edificios no permite uso comercial.

| Qué | De dónde | Licencia |
|---|---|---|
| Calles y acequias | © colaboradores de OpenStreetMap, Overture Maps | ODbL |
| Edificios | Dirección General del Catastro, a través de EUBUCCO v0.1, y Overture Maps | ODbL |
| Alturas de edificios | TUM GlobalBuildingAtlas | CC BY-NC (no comercial) |
| Direcciones | OpenAddresses, a través de Overture Maps | CC BY 4.0 |
| Vista aérea y relieve | PNOA © Instituto Geográfico Nacional | CC BY 4.0 |
| Relieve e imagen de apoyo | Copernicus (Sentinel-2 y DEM), Mapterhorn | la de cada fuente |
| Árboles | Meta / WRI | la de la fuente |
| Meteorología en directo | Open-Meteo | la del servicio |
| Posición de señales, farolas y postes | © colaboradores de Mapillary | CC BY-SA 4.0 |
| Rasgos de fachadas y monumentos | Catastro, Mapillary y Wikimedia Commons | sólo consulta; no se incluye ninguna foto |
| Comercios | Overture Maps | la de cada fuente (CDLA Permissive 2.0 y otras) |
| three.js | `app/vendor` | MIT |
| earcut | `app/vendor` | ISC |
| Signika (letra) | `app/tipos` | SIL OFL |
