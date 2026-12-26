# Defectos encontrados en la versión en pruebas

Lista de una versión algo anterior a la publicada: parte ya está corregido. Completa en `docs/defectos.json`, ordenada por estorbo × tránsito × zona (La Alberca, eje de la A-30 y centro pesan más).

Cobertura: obstáculos y suelo (como `calzadas.mjs --todo`), 160 de 160 zonas de 1 km²; barrido visual de la calzada entera, que vale para los dos sentidos, 204 de 600 zonas de 500 m (842 km de calle). El barrido visual cubre La Alberca, la A-30, el centro y sus alrededores; el de las afueras se detuvo a petición de la coordinación, así que allí faltan huecos, copas y toldos.

| tipo | graves | medias | leves |
|---|---|---|---|
| casa_en_calzada | 111 | 599 | 60 |
| escalon | 8 | 57 | 1 |
| suelo_bulto | 7 | 35 | 69 |
| seto_o_cerca_en_calzada | 6 | 2 | 23 |
| copa_baja_en_carril | 0 | 53 | 249 |
| talud_en_calzada | 4 | 0 | 3 |
| cuesta_fuerte | 0 | 36 | 115 |
| muro_en_calzada | 2 | 4 | 56 |
| seto_toldo_o_casa_dibujados_en_carril | 1 | 16 | 34 |
| calle_acaba_en_casa | 0 | 0 | 205 |
| poste_en_carril | 1 | 14 | 10 |
| suelo_hoyo | 1 | 4 | 24 |
| monumento_en_carril | 0 | 5 | 5 |
| ruta_salto | 0 | 5 | 0 |
| rendimiento | 0 | 4 | 4 |
| arista_en_mediana | 0 | 3 | 0 |
| coche_aparcado_en_carril | 0 | 3 | 0 |
| hueco_visible | 0 | 3 | 0 |
| objeto_en_carril | 0 | 0 | 15 |
| ruta_golpe_fijo | 0 | 2 | 1 |
| puente_en_carril | 0 | 1 | 0 |
| ruta_atasco | 0 | 0 | 4 |
| ruta_golpe_trafico | 0 | 0 | 2 |
| ruta_caida | 0 | 0 | 1 |

## Los 25 peores

1. **seto_o_cerca_en_calzada** (253, -991) (sin nombre), centro: El seto de la isleta se mete en el carril de entrada a la rotonda (visto)
2. **seto_o_cerca_en_calzada** (-373, 2363) Avenida Juan Carlos I, eje de la A-30: Una valla de barrotes cruza el ceda el paso y se mete en el carril derecho de la avenida (visto)
3. **casa_en_calzada** (155, 209) Calle del Doctor Jesús Quesada Sanz, centro: La esquina del edificio ocupa medio carril izquierdo durante 20 m (visto)
4. **casa_en_calzada** (2374, 6116) Avenida Ibn Mardanis, resto: Una caseta de hormigón en mitad de la avenida, encima de la raya: sólo queda un arcén por cada lado (visto)
5. **casa_en_calzada** (4860, -178) Avenida de Levante, resto: Una casa blanca de una planta ocupa entero el carril izquierdo de la avenida (visto)
6. **seto_o_cerca_en_calzada** (-494, 4335) Costera Norte, resto: Una valla de finca con cañizo corre por dentro del carril derecho y cierra una bocacalle (visto)
7. **talud_en_calzada** (-4220, -5242) (sin nombre), resto: Los taludes de los dos estribos caen dentro de la calzada bajo los puentes y dejan un embudo (visto)
8. **seto_o_cerca_en_calzada** (569, 735) (sin nombre), centro: El seto de la mediana cierra el paso del cruce: hay marcas viales debajo del seto (visto)
9. **casa_en_calzada** (-774, -77) (sin nombre), eje de la A-30: Un edificio de tres plantas ocupa entero el carril izquierdo (visto)
10. **casa_en_calzada** (-1200, 3269) (sin nombre), eje de la A-30: Una casa invade el carril derecho y tapa la banda de aparcamiento (visto)
11. **escalon** (-410, 464) (sin nombre), eje de la A-30: Bajo el puente, el talud del estribo sube por dentro del carril, con el firme pintado encima (visto)
12. **talud_en_calzada** (-1474, 1731) Carril Carrileros, eje de la A-30: El talud de la A-30 cae en montones sobre la vía de servicio (visto)
13. **seto_toldo_o_casa_dibujados_en_carril** (676, -5849) Calle de la Luz, La Alberca: Una caseta baja con teja invade el carril izquierdo (visto)
14. **casa_en_calzada** (800, -5727) Calle del Pino, La Alberca: La esquina de una casa de piedra ocupa el carril derecho de punta a punta (visto)
15. **casa_en_calzada** (1819, -1955) (sin nombre), ciudad: Un edificio de dos plantas tapa la banda de aparcamiento y parte del carril (visto)
16. **casa_en_calzada** (1208, -309) Calle Ánimas, centro: Una caseta cierra entera la entrada de la calle, justo tras el paso de cebra (visto)
17. **casa_en_calzada** (-757, 3593) Calle San Andrés, eje de la A-30: Un edificio cierra el cruce entero (la cámara queda dentro de él) (visto)
18. **suelo_bulto** (239, -1301) (sin nombre), ciudad: Bajo el viaducto de la A-30 el talud del estribo se come el carril derecho y vuelca los coches aparcados (visto)
19. **talud_en_calzada** (-1425, 1714) Carril Carrileros, eje de la A-30: El talud de la A-30 cae en montones sobre la vía de servicio (visto)
20. **casa_en_calzada** (1667, -1876) (sin nombre), ciudad: Un cobertizo de bloque ocupa el carril izquierdo (visto)
21. **casa_en_calzada** (3020, 852) Calle Belando, ciudad: Una casa invade el carril izquierdo y un coche aparcado está incrustado en ella (visto)
22. **casa_en_calzada** (-609, -2677) (sin nombre), eje de la A-30: Una caseta de bloque en medio del carril derecho, frente al bar (visto)
23. **talud_en_calzada** (-1502, 1740) Camino de la Almazara, eje de la A-30: El talud de la A-30 cae en montones sobre la vía de servicio (visto)
24. **casa_en_calzada** (-3132, -3238) Avenida de San Ginés, resto: Una casa asoma en el carril izquierdo justo antes del cruce (visto)
25. **seto_o_cerca_en_calzada** (255, 3621) Avenida Don Juan de Borbón, resto: Una valla metálica fina, casi invisible de lejos, corta la boca de la calle lateral y roza el carril derecho (visto)

## Causas y arreglo general

- **casa_en_calzada**: Causa principal con diferencia. La planta del Catastro (sobre todo cobertizos y casetas bajas) pisa la calzada dibujada. Arreglo general: en 20_buildings.py restar a cada planta de una altura la calzada de roads10 (dejando margen de 0,3 m) y, si es un edificio de verdad (2+ plantas), estrechar o mover el eje en 10_roads.py/centra.py.
- **calle_acaba_en_casa**: Fondos de saco cuyo eje entra en la fachada: recortar el final del eje.
- **copa_baja_en_carril**: Copas por debajo de 2 m sobre el carril. Arreglo general: altura libre mínima de copa (unos 3,5 m en calzada) para el arbolado a menos de un radio de copa del bordillo.
- **talud_en_calzada**: Estribos y terraplenes bajo los puentes de la A-30 y rondas que caen dentro del firme: el talud debe arrancar fuera de la calzada o acabar en muro.
- **suelo_bulto**: El relieve o un talud queda por encima de la rasante.
- **suelo_hoyo**: El suelo queda por debajo de la rasante.
- **arista_en_mediana**: Tramos del callejero viejo que siguen por dentro de la mediana de una avenida medida: quitarlos.
- **seto_o_cerca_en_calzada**: Vallas de finca que se quedaron en el sitio viejo al ensanchar la avenida (carril derecho y bocacalles de Costera Norte, Don Juan de Borbón y Juan Carlos I) y setos de mediana que no se cortan en el cruce: recortar todas las cercas con la calzada final.
- **seto_toldo_o_casa_dibujados_en_carril**: Malla de edificios vista dentro del carril: toldos por debajo de 2 m, aleros o casetas.
- **cuesta_fuerte**: Rampas por encima del 18 %. En las laderas de La Alberca pueden ser reales: contrastar con fotos.
- **muro_en_calzada**: Pretiles y muros de estribo que entran en la boca de una calle.
- **escalon**: Salto brusco de cota entre dos muestras.

## Rutas

180 recorridos enteros con `ruta.mjs`: 40 pares origen-destino en coche y en bici con dos semillas (mañana y tarde), más 20 recorridos con una tercera (noche). 635 km en coche y 545 km en bici.

- **Llegan los 180.** Medias: 32 km/h en coche y 18 km/h en bici.
- Coche: 25 golpes (2 contra paredes, 1 con un ciclista parado y el resto toques a otros coches, casi todos a menos de 3 m/s), 11 recolocaciones, 9 esperas de más de 40 s, ninguna caída.
- Bici: 43 golpes, 6 caídas, 12 recolocaciones, 9 esperas de más de 40 s. Lo que más se repite (16 de los 43 golpes, en sitios distintos) es tocar a otro ciclista casi parado; probablemente la distancia de parada tras otra bici se queda corta (`app/js/pilot.js`; propuesta: sumar medio metro de margen cuando el de delante es ciclista). No lo he probado.
- Tiempo parado: en coche, 69 min de 1.187 (6 %), casi todo detrás de otros coches; en bici, 64 min de 1.778 (4 %).
- Los sitios que fallan con más de una semilla o ruta están en la lista con tipo `ruta_…`; varios son consecuencia de defectos de la calzada ya apuntados.
## Rendimiento

Calidad media, 10 h, 36 sitios, a pie y en coche (cámara detrás), cuatro rumbos. Sólo llamadas y triángulos: aquí no hay tarjeta gráfica, no se miden fps.

- A pie nunca se pasa de 250 llamadas (máximo 250); triángulos por encima de 2,5 M sólo en la ladera de El Valle.
- En coche el pico pasa de 250 llamadas en 31 de 36 sitios y de 2,5 M de triángulos en 8. Pero es un fotograma suelto: al rehacer la caché de sombras fijas.

Con el piloto en marcha (70 fotogramas por sitio; mínimo / mediana / p95 / máximo):

| sitio | llamadas | M triángulos | llamadas de sombra, mediana y máx |
|---|---|---|---|
| (831,740) | 222 / 237 / 369 / 391 | 1.56 / 1.64 / 2.42 / 2.54 | 32 y 162 |
| (700,-500) | 233 / 244 / 369 / 381 | 1.83 / 1.98 / 2.68 / 2.73 | 33 y 173 |
| (-900,2300) | 205 / 205 / 207 / 293 | 1.44 / 1.44 / 1.45 / 1.93 | 29 y 117 |
| (925,-240) | 224 / 231 / 364 / 375 | 1.78 / 1.93 / 2.84 / 2.88 | 32 y 168 |
| ladera de El Valle | 177 / 177 / 177 / 248 | 1.82 / 1.82 / 1.82 / 2.83 | 27 y 98 |
| (1535,-25) | 222 / 222 / 222 / 326 | 1.6 / 1.6 / 1.6 / 2.19 | 37 y 141 |
| (1155,345) | 255 / 267 / 395 / 409 | 1.89 / 2.03 / 3.15 / 3.28 | 38 y 175 |
| (-950,-4990) | 219 / 225 / 308 / 311 | 1.91 / 1.97 / 2.35 / 2.37 | 22 y 106 |
| (-2655,3585) | 173 / 176 / 184 / 244 | 1.1 / 1.2 / 1.22 / 1.68 | 26 y 93 |

Qué lo causa y arreglo propuesto:

1. **Sombras fijas en un solo fotograma** (`sky.js`, `Sombras`): cada pocos metros de avance añaden unas 70-150 llamadas y 0,5-1,2 M de triángulos de golpe. Puede notarse como un tirón periódico (aquí no se puede medir en ms). Repartirlo: mapa cercano en un fotograma y lejano en el siguiente, o dibujar el nuevo por grupos en un mapa de reserva y cambiarlo al acabar. La catedral sola mete 0,19 M en ese paso: usar una malla simplificada para su sombra.
2. **El coche propio son 25 llamadas más 16 de sombra**: fundir las piezas fijas de la carrocería en una malla por material y proyectar la sombra con una silueta única.
3. **Casas lejanas** (`W.farB` y `W.far`): 0,5-0,75 M en el centro, 35-40 llamadas. Descartar por trozos lo que tapan las manzanas cercanas o bajar su alcance a pie de calle en el casco.
4. **Pinos de El Valle** ladera de El Valle: los árboles suman 0,72 M y su sombra otros 0,76 M. Sombra con el modelo lejano del árbol a partir de unos 30 m.
5. **La Merced** (1155,345) es el único de los nueve sitios medidos en marcha donde también la mediana pasa de 250 llamadas.

## Cómo leerlo

- `visto_en_captura`: comprobado a ojo. El resto sale del cálculo; en la muestra mirada, los avisos de casas acertaron casi siempre, pero la gravedad puede bajar un punto en calles muy estrechas donde se pasa pegado.
- `arista` y `metro` valen para el `graph.bin` de esta versión; si se regenera, usar `x`, `y`.
- Quitados como falsos positivos: contenedores (420) y coches aparcados que están en su banda y sólo rozan el borde del carril, barreras del arcén de los ramales, puntas de muro donde se separan dos calzadas y el borde del mapa.
- `barrido.mjs` va por rutas; para cubrir la red se usó una copia que recorre todas las aristas por tiras, a todo el ancho de los carriles.
