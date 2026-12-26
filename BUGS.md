# Fallos reproducibles de Murcia 3D

Revisión del 26 de diciembre de 2026 sobre [`ed5de44`](https://github.com/Fedeparg/murcia-3d/commit/ed5de4449255d0a3990276d6e3844628e0289361). Los números de línea corresponden a ese commit. La revisión describe el comportamiento observado antes de aplicar correcciones.

**33 incidencias, 9 de prioridad alta.** Empezaría por la llegada falsa de casi 5 km en la Circunvalación (B01), los cambios de destino (B04–B05) y los sectores que no se recuperan tras un corte de red (B08). Para quien trabaja con los generadores, B31 puede dejar una descarga incompleta marcada como correcta.

La prioridad mide el impacto. Una incidencia alta puede impedir el viaje, cambiarlo, perder el renderizado o comprometer los datos regenerados. Una media altera una función o su verificación. Una baja tiene alcance limitado y recuperación sencilla.

| Área | Casos | Prioridad alta |
| --- | --- | --- |
| [Navegación y lugares](#navegación-y-selección-de-lugares) | B01–B07 | B01–B06 |
| [Mundo, tráfico y calles](#carga-del-mundo-tráfico-y-calles) | B08–B11 | B08 |
| [Partidas y recuperación](#partidas-y-recuperación) | B12–B15 | B14 |
| [Plano, teclado y mandos](#plano-teclado-y-mandos) | B16–B20 | — |
| [Física a pie](#física-a-pie) | B21–B23 | — |
| [Meteorología y hora](#meteorología-y-hora) | B24–B27 | — |
| [Comprobadores del mapa](#comprobadores-del-mapa) | B28–B30 | — |
| [Regeneración de datos](#regeneración-de-datos) | B31–B33 | B31 |

[Alcance de las pruebas](#alcance-de-las-pruebas) · [Cobertura geográfica](#cobertura-geográfica) · [Plan de mejoras](MEJORAS.md)

## Cómo repetir las pruebas

Desde la raíz, ejecutar `python3 -m http.server 8000 --directory app` y abrir [la aplicación local](http://localhost:8000/?de=circular&a=umu&modo=bici&hora=manana&tiempo=despejado&calidad=baja). Usar un perfil de prueba para no sobrescribir una partida. Salvo indicación contraria, partir de Plaza Circular con destino a la Universidad. Los ejemplos de consola usan la API de diagnóstico que el juego ya expone como `window.__m`. Las coordenadas son metros de mapa, con X hacia el este e Y hacia el norte.

Para las pruebas por pasos se puede añadir `&manual=1&foto=1` al enlace, pulsar **Salir** y ejecutar lo siguiente en la consola. Con `manual=1` el reloj solo avanza cuando se llama a `step`.

```js
const m = window.__m
const avanzar = n => { for (let i = 0; i < n; i++) m.step(1 / 30, false) }
```

## Navegación y selección de lugares

### B01 · Alta · Se puede llegar a la meta sin salir de la calzada contraria

Iniciar una partida en **coche** en modo por pasos. Fijar un punto en cada calzada de la Circunvalación de Murcia.

```js
m.salida = { x: -862.3, y: -4245.3, nombre: 'Salida' }
m.destino = { x: -859.8, y: -4253.7, nombre: 'Otra calzada' }
m.volverSalida()
console.log(m.nav.left, m.me.x, m.me.y)
avanzar(2)
console.log(m.resumen, m.nav.left)
```

El juego sitúa el coche en `(-862.83, -4243.52)` y calcula **4.783,42 m por carretera**. Sin acelerar, en dos pasos de simulación muestra la llegada con «0,0 km» recorridos y borra la ruta. El destino queda a solo 10,6 m en línea recta, en el otro sentido de la autovía.

[Nav.update](app/js/nav.js#L37) permite terminar por proximidad de menos de 14 m incluso con todo el itinerario pendiente. También puede finalizar lejos de la meta si restan menos de 16 m sobre la proyección. Verificar que se está en el acceso correcto al destino, con progreso compatible y en el nivel adecuado. Mantener el margen para el ancho de la calle. Probar también un trayecto corto legítimo en la misma acera.

### B02 · Alta · El GPS traza itinerarios fuera de la zona jugable

Probar en la consola después de cargar el juego.

```js
for (const modo of ['coche', 'bici', 'pie']) {
  const r = window.__m.G.route(-4829.9, -6669.8, -4649.5, -5399.9, modo)
  console.log(modo, Math.min(...r.pts.map(p => p[0])))
}
```

Los tres recorridos llegan a X = −5220,2 m. Ambos extremos están dentro, pero el mundo termina en −5000 m y la recuperación del jugador empieza en −4995 m. La ruta manda seguir por donde el juego intenta devolver al usuario a la calzada. En una muestra deliberadamente próxima a los bordes, salieron del límite de recuperación 10 de 72 rutas en coche, 15 en bici y 13 a pie. Estas proporciones solo describen esa muestra.

Para repetir el muestreo, usar ambos signos de X = 4650 con Y de −7200 a 6000 cada 600 m y destinos 1200 m al norte. Añadir ambos signos de Y = 7150 con X de −4200 a 3000 cada 600 m y destinos 1200 m al este. Ajustar los dos extremos con `ajusta` en cada modo y omitir los que queden a menos de 20 m del límite de recuperación.

**Causa y comprobación del arreglo.** [Graph.route](app/js/graph.js#L77) admite aristas del [margen de 250 m](pipeline/22_graph.py#L16) y [perdido](app/js/main.js#L79) aplica un límite más estrecho. Comprobar la polilínea completa de cada ruta, incluidos los puntos intermedios. Para el ejemplo debe ofrecer un camino jugable o informar de que no lo hay.

### B03 · Alta · Una ficha válida puede acabar fuera del mapa

En bici, ejecutar `window.__m.ajusta(4930, -7400)`. El resultado es Senda Bonita en `(4544.6, -7633.2)`, con `movido: 450` y **`fuera: false`**. El punto propuesto queda 133 m al sur del terreno. En coche, `(-4930, -5000)` se ajusta a `(-5048.9, -4836.8)`.

[ajusta y fija](app/js/main.js#L59) comprueban la ficha original y luego buscan una vía sin validar dónde acaba la proyección. [El plano](app/js/ui.js#L32) habilita la confirmación según el primer resultado. Validar también la posición final, descartar candidatos exteriores y enseñar el desplazamiento antes de guardar. Repetir como salida y destino, y recargar la partida.

### B04 · Alta · Elegir otra Calle Mayor cambia la salida

1. Dejar la Universidad como destino y elegir **Calle Mayor 5, Espinardo** como salida.
2. Elegir **Calle Mayor 5, Los Dolores** como destino.
3. La salida pasa a ser la Universidad. Se pierde Espinardo, aunque los dos portales están separados por varios kilómetros.

Reproducido en Chromium. [elige](app/js/ui.js#L21) intercambia los campos al coincidir solo el nombre. El buscador sí distingue ambos registros. Comparar la identidad del lugar, incluido el barrio y las coordenadas originales. Al terminar la prueba deben seguir seleccionados los dos portales y el botón de intercambio debe seguir funcionando.

### B05 · Alta · El piloto cambia un destino inalcanzable por otro al azar

En bici desde Plaza Circular, introducir en la consola `window.__m.destino = {nombre: 'Ronda Norte', x: 29.9, y: 840.9}`. El juego acepta la ficha sin moverla y avisa de que no encuentra camino. Pulsar **G** y consultar `[__m.destino, __m.nav.dest, __m.paseo]`.

El destino elegido sigue siendo Ronda Norte, pero el GPS toma un punto al azar y el piloto anuncia «Paseo automático: tú mira». En una ejecución fue `(2187.8, -2664.5)`. En coche también se puede probar con Calle Vicente Aleixandre en `(2061.5, -994)`.

[enRed](app/js/graph.js#L107) es una aproximación y no garantiza que haya una ruta válida con los giros y sentidos permitidos. [Pilot.arranca](app/js/pilot.js#L113) llama a `azar` también cuando ha fallado una petición explícita y [piloto](app/js/main.js#L116) elige el mensaje antes del cambio. Con destino explícito, mantenerlo y dejar el piloto parado si falla el cálculo. Reservar la selección aleatoria para **Sin destino**.

### B06 · Alta · El GPS conserva maniobras antiguas y puede lanzar una excepción

- **Al fallar.** Hacer B05 sin pulsar G. `__m.nav.route` vale `null`, pero `__m.nav.next()` aún indica girar a la derecha por el carril bici de la Plaza Circular. En coche conserva una rotonda de la ruta anterior.
- **Al llegar.** En una partida nueva fijar `m.destino = {nombre: 'Meta corta', x: m.me.x, y: m.me.y}` y ejecutar `avanzar(6)`. Cerrar el resumen con **Seguir por aquí**. Sin ruta activa sigue visible «Ahora» y `m.nav.next()` continúa devolviendo la meta.

Para reproducir la excepción en una sesión nueva por pasos, ejecutar estas líneas seguidas antes del siguiente refresco de las indicaciones.

```js
m.swap('coche')
m.setDest(-2655, 3585, 'UMU')
m.setDest(2061.5, -994, 'Vicente Aleixandre')
avanzar(6)
```

En Chromium se obtuvo `TypeError: Cannot read properties of null (reading 'edges')` en [info](app/js/ui.js#L95). La excepción depende de que la placa tenga que procesar la maniobra pendiente. Si ya estaba dibujada puede verse solo la indicación obsoleta.

[Nav.to](app/js/nav.js#L10) solo reconstruye los pasos si hay ruta. [llegada](app/js/main.js#L94) borra dos campos a mano y [next](app/js/nav.js#L48) recorre los pasos anteriores. Limpiar pasos y progreso al invalidar la ruta, conservando aparte un destino que se quiera reintentar. En ambos casos `next()` debe devolver `null` y ocultarse la placa.

### B07 · Baja · El buscador descarta un portal si se añade «bajo»

Comparar `await __m.buscar('Calle Mayor 5')` con `await __m.buscar('Calle Mayor 5, bajo')`. La primera búsqueda devuelve varios portales, entre ellos el de Espinardo. La segunda queda vacía pese a ser un ejemplo del propio [analizador](app/js/lugares.js#L30). Además, `Calle Mayor 05` avisa de que no encuentra el 05 y propone el 5.

Tras extraer el número, [la búsqueda](app/js/lugares.js#L44) trata «bajo» como parte de la calle o del barrio. Separar los datos de piso o puerta y comparar los números sin ceros iniciales. Conservar sufijos válidos de portal y los números que sí pertenecen al nombre de la calle, como en «Plaza 2 de Mayo».

## Carga del mundo, tráfico y calles

### B08 · Alta · Un corte temporal deja teselas sin recuperar

En un Web Worker recién creado, simular cuatro respuestas HTTP 503 para `data/s/5_8.bin` y después permitir la descarga. Pedir la tesela `(23,32)` dos veces y la vecina `(23,33)` una vez en ese mismo Worker. La primera petición agota los intentos. Las otras dos fallan inmediatamente con el mismo 503. El contador de peticiones HTTP se queda en cuatro.

<details>
<summary>Reproducción desde la raíz con Node.js 24, sin cortar la conexión real</summary>

```bash
node --input-type=module <<'JS'
import { readFile } from 'node:fs/promises'
import { loadPack } from './app/js/pack.js'
import { Terrain } from './app/js/terrain.js'
let intentos = 0, respuesta
globalThis.fetch = async ruta => {
  if (String(ruta).endsWith('/s/5_8.bin') && ++intentos <= 4)
    return new Response('Prueba', {status: 503})
  return new Response(await readFile(new URL(ruta, new URL('./app/js/', import.meta.url))))
}
globalThis.onmessage = null
globalThis.postMessage = m => { respuesta = m }
await import('./app/js/worker.js')
const terreno = Terrain.decode(await loadPack('../data/terrain.bin'))
await onmessage({data: terreno.mensaje()[0]})
for (const [id, ty] of [32, 32, 33].entries()) {
  await onmessage({data: {id: id + 1, type: 'tile', tx: 23, ty, lod: 1}})
  console.log(ty, respuesta.type, intentos)
}
JS
```

El tercer valor que imprime cada línea es el contador de peticiones al paquete. En la versión revisada da 4, 4 y 4.

</details>

Hay dos causas que se refuerzan.

- [cached](app/js/worker.js#L11) retiene la promesa rechazada de [region](app/js/worker.js#L67) hasta que la caché la expulse.
- [World.onMsg](app/js/world.js#L42) libera el trabajo y registra el error. La entrada `ready: false` permanece en `tiles`. [update](app/js/world.js#L87) solo pide entradas ausentes y solo expulsa las que ya están listas. La clase de suelo provisional sigue siendo 0 y faltan obstáculos.

Eliminar la promesa fallida, asociar el trabajo a sus coordenadas y reintentar con espera limitada. La prueba pasa cuando vuelve a haber solicitudes después del cuarto fallo y ambas teselas llegan a estar listas sin recargar la página.

### B09 · Media · «Tráfico y gente → Nada» sigue generando coches y peatones

Elegir **Nada** antes de empezar en Plaza Circular. Tras cargar los alrededores, consultar `[__m.traffic.density, __m.traffic.cars.length, __m.traffic.peds.length]`. Se observó `[0, 4, 2]`. Son actores de la simulación, independientes de los coches aparcados. También se reproduce sin navegador con `node tools/ruta.mjs coche:umu --trafico=nada --semilla=1 --hasta=0.01`, que informó de tres coches de media.

[Traffic.update](app/js/traffic.js#L256) suma cuatro coches y dos peatones incluso con densidad cero. Al pasar de normal a nada tampoco retira los existentes por el mero cambio de opción. Verificar tanto el inicio en vacío como el cambio en marcha y la posterior vuelta a normal. Definir expresamente si el tranvía mantiene su servicio.

### B10 · Media · Hay carriles de 70 cm y obstáculos que invaden la trayectoria del coche

En la consola, con la ciudad cargada, comprobar la sección de la avenida del Palmar.

```js
const g = window.__m.G
const e = 16205
console.log(g.names[g.name[e]], g.w[e] / 10, g.lf[e], g.lb[e], g.lw[e] / 20)
console.log([0, 1].flatMap(sentido => [0, 1].map(c => g.laneOff(e, sentido, c))))
```

El tramo mide 53,1 m de largo. Tiene 2,8 m de ancho total, dos carriles por sentido y 0,70 m por carril. Sus centros están a −1,05, −0,35, +1,05 y +0,35 m del eje. El coche del jugador mide 1,78 m de ancho. Otro ejemplo con esa misma sección es el tramo 8723 de la avenida Primero de Mayo, de unos 170 m.

Para separar los avisos de proximidad de los contactos efectivos, reproduje los siguientes con [las dimensiones del coche](app/js/vehicles.js#L1069) y [su prueba de colisión](app/js/physics.js#L87-L88). En cada caso, usar `G.pointAt(tramo, d)`, desplazar el centro según `G.laneOff(tramo, 0, 0)` y consultar `W.obstacles` a la altura del suelo con la zona cargada. Aplicar `rectSeg` o `rectCircle` con semiancho 0,85 m, semilargo 2,04 m y el rumbo de la vía.

| Vía | Tramo y distancia desde su inicio | Centro del coche (m) | Contacto con el vehículo centrado |
| --- | --- | --- | --- |
| Avenida del Palmar | 16205, d = 16 m | (−246.28, −2224.05) | Poste de radio 0,5 m, penetración de 7 cm |
| Calle Virgen de Loreto | 29903, d = 14 m | (1820.70, 2546.27) | Pared, 21 cm |
| Camino de Funes | 6837, d = 8 m | (−1678.04, −729.54) | Pared, 5 cm |

Se puede inspeccionar la geometría con `node tools/ruta.mjs paredes:-246.3,-2224.1 paredes:1820.7,2546.3 paredes:-1678,-729.5`. Véase B30 para interpretar la primera línea de cada caso. [El tráfico](app/js/traffic.js#L63) ya trata algunas calles como angostas. Estos contactos corresponden al centro de carril calculado para el jugador. No demuestran que sea imposible pasar por otro punto.

Revisar el ancho libre y el número de carriles antes de exportar, especialmente tras [repartir el ancho disponible](pipeline/anchos.py#L104-L106). En calles de paso alterno calcular una trayectoria practicable. Repetir con el coche centrado y comprobar que el contorno queda libre.

### B11 · Media · El piloto a pie se recoloca tres veces seguidas cerca de Nueva Condomina

```bash
node tools/ruta.mjs pie:condomina --desde=0.90 --hasta=0.93 --semilla=1 --trafico=nada
```

Se reprodujeron tres eventos `SALTO` entre los km 6,21 y 6,23, cerca de `(-563, 5702)`, `(-574, 5713)` y `(-581, 5721)`. El peatón estaba parado antes de cada salto. El recorrido completo con tráfico normal también necesitó las tres recolocaciones en esa zona.

[La recuperación](app/js/pilot.js#L165-L167) está prevista para poder continuar. El problema es que el piloto vuelve a pararse y recolocarse varias veces en unos 20 m de recorrido. El registro apunta a obstáculos, pero por sí solo no identifica cuál es la causa. Revisar la trayectoria y el margen lateral con `--traza=6.15-6.24` y validar el tramo con tráfico reducido y normal sin recolocaciones sucesivas. El recorrido corto termina en `fin` por el límite `--hasta`.

## Partidas y recuperación

### B12 · Media · Se vuelve a guardar una partida mientras se lee el resumen de llegada

Repetir la «Meta corta» de B06. Sin cerrar el resumen, pulsar W durante unos segundos (en modo por pasos, enviar la tecla y avanzar la simulación) y consultar `JSON.parse(localStorage.murcia3d).partida` tras más de seis segundos de juego o al abandonar la página.

[llegada](app/js/main.js#L91) borra el guardado, pero [tick](app/js/main.js#L166) sigue aceptando controles y [sigueViaje](app/js/main.js#L90) crea otro viaje al siguiente paso. En una prueba la bici avanzó unos 19 m en cuatro segundos con la ventana de llegada abierta. Apareció un guardado sin destino, con el nombre de la meta anterior y 12 m recorridos. El intervalo de guardado ya llevaba parte del tiempo consumido.

Al mostrar el resumen, suspender los mandos de conducción y el guardado periódico y por `pagehide`. Hasta elegir una acción de llegada no debería crearse otra partida, aunque se pulse W, se cambie de pestaña o se recargue.

### B13 · Media · Continuar recupera los kilómetros pero pierde la máxima y las calorías

En bici, anotar la distancia, las kcal y la velocidad máxima antes de pausar y recargar. Pulsar **Continuar** y terminar el viaje a velocidad baja. Como prueba corta, en una sesión por pasos se pueden simular 400 m y 32 kcal, disparar el guardado y llamar al mismo botón desde la consola.

```js
m.bike.dist += 400
m.bike.kcal += 32
window.dispatchEvent(new Event('pagehide'))
document.getElementById('continuar').click()
m.destino = { nombre: 'Meta', x: m.me.x, y: m.me.y }
avanzar(6)
console.log(m.resumen)
```

Con los contadores simulados, el resumen incluyó 0,4 km y 0 kcal. También repetí la prueba con una recarga real tras 30 segundos de piloto automático. Había 128 m guardados y el ciclista ya había gastado más de 4 kcal en ese viaje. Al continuar y fijar una meta inmediata, el resumen mostró 0,1 km, 0 kcal y 0 km/h de máxima.

[guardaPartida](app/js/main.js#L96) y [continuar](app/js/main.js#L99) conservan tiempo y metros, pero pierden energía, caídas, choques, máxima y la indicación de si todo el trayecto fue automático. [La media](app/js/main.js#L92) se limita además por la nueva máxima.

Guardar acumulados independientes del vehículo y restaurarlos sin duplicar la parte ya recorrida. Contrastar el resumen de un mismo itinerario con y sin recarga y comprobar que siguen abriéndose las partidas en formato v1.

### B14 · Alta · El aviso de pérdida de WebGL queda oculto durante el juego

En una partida desechable ya iniciada, simular la pérdida del contexto en un navegador que ofrezca la extensión de prueba. Recargar al terminar.

```js
window.__m.r.getContext().getExtension('WEBGL_lose_context')?.loseContext()
```

Tras el evento, `document.getElementById('aviso').hidden` da `false` pero `document.getElementById('aviso').getClientRects().length` da `0`. El jugador pierde la imagen sin poder leer cómo recuperarse.

[El manejador](app/js/main.js#L29) llama a [fail](app/js/main.js#L40) y rellena [un aviso del menú](app/index.html#L134). [El CSS de juego](app/index.html#L32) oculta el panel completo. Pausar la simulación y mostrar el mensaje y una acción para recuperar la partida en una capa visible también durante el juego. Probar pérdida durante carga, juego y pausa.

### B15 · Media · Cambiar a pie durante la carga provoca una excepción

Abrir la página de cero, ralentizar la descarga de la vista aérea y seleccionar **A pie** cuando se lea «Descargando la vista aérea y el horizonte». En Chromium, con una ventana de 1280 × 800, el botón estaba visible. Al activarlo en esa fase se registró `Cannot read properties of undefined (reading 'x')`. El arranque pudo continuar hasta el menú.

[El control de modo](app/js/main.js#L181) comprueba que exista `W`. [boot](app/js/main.js#L32-L36) ya lo ha creado, pero aún no ha construido los vehículos ni ha asignado `me`. [swap](app/js/main.js#L83) intenta acceder a `me.x`. Mientras el estado sea `carga`, guardar únicamente la preferencia y aplicarla al inicializar al jugador. Probar cambios consecutivos y verificar que se aplica el último sin excepciones.

## Plano, teclado y mandos

### B16 · Media · El plano se deforma al girar la pantalla y el toque marca otro punto

Abrir el plano en una ventana de 850 × 560 y cambiarla a 560 × 850 sin cerrarlo. Ejecutar `const plano = document.getElementById('plano')` y comparar `[plano.width, plano.height]` con `plano.getBoundingClientRect()`. A escala de píxel 1 el lienzo conservó 850 × 560 en una caja de 560 × 850. En la prueba táctil de 390 × 844 a 844 × 390, al tocar la ubicación visible de la Universidad se seleccionó «Punto del plano».

[BigMap.draw](app/js/nav.js#L70) actualiza las dimensiones al pintar, pero [el controlador de resize](app/js/ui.js#L153) solo pide el dibujo del menú y el perfil. [La conversión del toque](app/js/nav.js#L66) ya emplea el nuevo tamaño. Redibujar al redimensionar el plano abierto y comprobar que la ficha cae en el mismo cruce antes y después de girar el dispositivo, sin necesitar un primer toque de reajuste.

### B17 · Media · El marcador del plano se queda atrás mientras el piloto avanza

En bici desde Plaza Circular, activar el piloto con **G**, abrir el plano con **M** y mantenerlo abierto. En la prueba por pasos, ejecutar `avanzar(180)` y comparar `m.big.p` con `[m.me.x, m.me.y]`.

El indicador conservó la posición inicial `(828.44, 731.75)` mientras la bici ya estaba en `(844.89, 735.05)`, unos 17 m más lejos. [mapa](app/js/main.js#L111) pasa una copia de la posición a [BigMap.open](app/js/nav.js#L69) y [tick](app/js/main.js#L167) mantiene activa la simulación. Decidir entre detener el viaje mientras se elige un punto o actualizar el marcador y el rumbo respetando el zoom y el encuadre del usuario.

### B18 · Media · El foco sale de «Controles» y alcanza el menú de fondo

Desde el menú inicial abrir **Controles**. El foco va a **Volver**. Pulsar Tab varias veces sin cerrar el diálogo. En Chromium el foco pasó por la interfaz del navegador y llegó a **Salir**, al campo **Salida** y a **En el plano**, mientras la ayuda seguía abierta. Puede comprobarse mediante `document.activeElement`.

[Los diálogos](app/index.html#L163-L166) tienen `role="dialog"`. [libro](app/js/ui.js#L81) mueve el foco inicial y lo devuelve al cerrar, pero permite que se mueva a la capa de detrás. Usar un diálogo modal nativo o dejar el fondo inerte mientras esté abierto. Probar Tab, Mayús+Tab, Intro y Esc tanto en **Controles** como en **Fuentes**.

### B19 · Baja · La pausa reactiva el audio silenciado

Durante el juego pulsar **N**, **Esc** y **Esc**. La secuencia de estados de silencio observada en Chromium fue `true → true → false`, aunque no se volvió a pulsar N.

[pausa](app/js/main.js#L110) intenta restaurar `snd.muted0`, que nunca se asigna. [Sound.mute](app/js/audio.js#L32) solo escribe `muted`. Separar el silencio elegido del temporal. Probar también el ciclo de ocultar la pestaña y reanudar con volumen positivo.

### B20 · Media · A pie, el eje vertical del mando se lee y luego se ignora

Con modo a pie, mover la palanca izquierda al máximo hacia delante sin tocar gatillos ni teclado. En Chromium, con un mando simulado de ejes `[0, -1, 0, 0]`, tras tres pasos se obtuvo `inp.gy = 1`, `inp.my = 0` y velocidad cero. La dirección lateral sí se recoge.

[controls](app/js/main.js#L127) guarda el eje vertical en `gy`, pero calcula `my` exclusivamente con acelerador y freno. [Walker.step](app/js/physics.js#L135) consume `mx` y `my`. Incorporar el eje con zona muerta y probar avance, retroceso, diagonales y desconexión del mando.

## Física a pie

Los tres casos siguientes aíslan [Walker.step](app/js/physics.js#L135) con suelo y obstáculos sintéticos. Ejecutar esta preparación una vez en la consola con la ciudad cargada. No modifica la partida activa.

```js
const peatón = (paredes = []) => {
  const mundo = {
    ground: () => ({ c: 0, h: 0 }),
    obstacles: () => ({ walls: paredes, posts: [], cars: [] })
  }
  const p = new window.__m.walk.constructor(mundo)
  p.place(0, 0, 0)
  return p
}
const paso = (p, my, coches = [], jump = false) => p.step(1 / 30, { mx: 0, my, jump }, coches)
```

### B21 · Media · Un coche en otra planta bloquea al peatón

```js
for (const z of [0, 5]) {
  const p = peatón()
  const coche = { x: 0, y: 2.5, z, hx: 1, hy: 2, fx: 0, fy: 1 }
  for (let i = 0; i < 60; i++) paso(p, 1, [coche])
  console.log(z, p.y)
}
```

En dos segundos el peatón avanza solo 0,22 m aun con el coche 5 m por encima. Sin el coche recorre 3,36 m. Con un coche inmóvil lateral en `(0.8, 0)` el peatón se desplaza 48 cm aunque el vehículo esté 6 m más arriba o más abajo.

[Traffic.bodies](app/js/traffic.js#L245) entrega cuerpos próximos en planta con su cota. El peatón comprueba X e Y y omite Z. Aplicar una prueba de solape vertical como ya hacen [el coche](app/js/physics.js#L89) y [la bici](app/js/physics.js#L124). Debe seguir habiendo contacto en el mismo nivel y paso libre en un cruce a desnivel.

### B22 · Media · Andar contra una pared aumenta el cuentakilómetros

```js
const contraMuro = peatón([[-5, 0.28, 5, 0.28]])
for (let i = 0; i < 300; i++) paso(contraMuro, 1)
console.log(contraMuro.y, contraMuro.speed, contraMuro.dist)
```

Tras diez segundos, el desplazamiento efectivo es prácticamente cero, la velocidad es 1,75 m/s y la distancia registrada es 17,36 m. El código corrige la posición al chocar y suma al viaje la velocidad previa a la corrección. Calcular el avance efectivo después de resolver el contacto. Con un muro oblicuo debe contar únicamente lo que se avanza a lo largo de él.

### B23 · Baja · La caída de un salto anterior se conserva al volver al suelo

```js
const salto = peatón()
for (let i = 0; i < 80; i++) paso(salto, 0, [], i === 0)
console.log(salto.z, salto.vz)
salto.w.ground = () => ({ c: 0, h: -1 })
paso(salto, 0)
console.log(salto.z)
```

Al terminar el salto, la altura ya es prácticamente cero y `vz` sigue en −2,159 m/s. Al pasar a un suelo un metro más bajo cae 8,29 cm en el primer paso. Un peatón que estaba en reposo cae 1,09 cm. La rama que suaviza los últimos 30 cm hasta el suelo no pone `vz` a cero. Cancelar la velocidad vertical al aterrizar y comparar las dos caídas.

## Meteorología y hora

### B24 · Media · El aviso de desconexión promete sol mientras sigue lloviendo

En una sesión sin observación real previa, seleccionar **Lluvia**, dejar sin conexión el servicio meteorológico y pulsar **El de ahora**. Para reproducirlo localmente se puede simular una consulta fallida con `m.wx.real = null` y `m.wx.direct = async () => null` en el servidor local del proyecto. Recargar al terminar la prueba.

El texto pasa a «Sin conexión con el servicio de meteorología: de momento, cielo despejado», pero `m.wx.now.name` sigue siendo `Lluvia`. [wxPick](app/js/main.js#L51) solo aplica el despejado inicial al arrancar. [wxSay](app/js/main.js#L52) da por hecho que se aplicó siempre. Mantener el estado actual y nombrarlo correctamente o aplicar el tiempo anunciado. Verificar además que **Reintentar** recupera los datos cuando vuelve la conexión.

### B25 · Media · Una temperatura nula se presenta como 0 °C reales

Desde la raíz, probar la función que normaliza las lecturas externas.

```bash
node --input-type=module -e "import {normal} from './app/js/weather.js'; console.log(normal({temp:null},'Prueba'), normal({temp:22,vis:null},'Prueba'))"
```

El primer objeto devuelve `temp: 0` y `real: true`. El segundo produce una visibilidad de 50 m en vez de usar el valor por defecto de 25.000 m. Son casos sintéticos de datos ausentes. [num y normal](app/js/weather.js#L16) convierten `null` con `Number` antes de validar. Distinguir dato ausente de un cero válido. Rechazar la observación sin temperatura y usar valores por defecto para los campos opcionales.

### B26 · Baja · La hora cero se convierte en las diez de la mañana

Abrir la aplicación con `?hora=0&tiempo=despejado` y empezar. El reloj marca las 10:00 y `__m.traffic.hour` empieza en 10. La [guía técnica](docs/TECNICO.md#L15) admite horas numéricas. [hourSet](app/js/main.js#L44) sustituye el cero por el valor por defecto mediante `+opt.hora || 10`. Validar explícitamente el número y probar 0, 0,5, 23,99 y una cadena inválida.

### B27 · Media · Una opción de tiempo desconocida introduce valores no numéricos

```bash
node --input-type=module -e "import {Weather} from './app/js/weather.js'; const w = new Weather(); w.manual('otro'); console.log(w.update(1/30, true))"
```

Nubes, lluvia, viento y visibilidad pasan a `NaN`. El parámetro `?tiempo=otro` puede llegar desde [las opciones de inicio](app/js/main.js#L15) a [wxPick](app/js/main.js#L51) y [Weather.manual](app/js/weather.js#L27) copia un perfil inexistente. [go](app/js/main.js#L86) también guarda la elección. Validar la clave antes de usarla y al leer ajustes anteriores. La prueba debe entregar un perfil definido y solo valores finitos.

## Comprobadores del mapa

### B28 · Media · El barrido de bici omite los 5.036 tramos que añade

```bash
node tools/calzadas.mjs --edges=3195,6534,6126,6047 --todo=bici
```

Resultado reproducido con los datos del repositorio, `4 tramos, 0 muestras, 0 avisos`. Para extender la comprobación a todo el grafo, con la ciudad ya cargada se puede ejecutar el siguiente recuento.

```js
const red = window.__m.G
for (const clase of ['cycleway', 'track', 'path', 'pedestrian']) {
  const ids = Array.from(red.cls.keys()).filter(i => red.meta.cls[red.cls[i]] === clase)
  console.log(clase, ids.length, ids.filter(i => !red.lf[i] && !red.lb[i]).length)
}
```

| Clase | Seleccionados | Sin ninguna muestra por falta de carriles de motor |
| --- | ---: | ---: |
| cycleway | 1.680 | 1.680 |
| track | 1.119 | 1.119 |
| path | 925 | 925 |
| pedestrian | 1.312 | 1.312 |

[La selección](tools/calzadas.mjs#L26) admite estas clases, pero [el cálculo transversal](tools/calzadas.mjs#L32) salta el tramo si no hay posiciones de carril de coche. Usar el eje y el ancho transitable para vías sin carriles de motor. Mostrar por separado seleccionados, muestreados y omitidos con motivo. Los cuatro ejemplos interiores deben producir muestras.

### B29 · Media · El barrido inventa pendientes extremas en el borde

```bash
node tools/calzadas.mjs --todo --edges=12557
```

Aparece una `CUESTA` de `72.63` en la Carretera Altorreal cerca de `(-2076, 7489)`. La primera muestra admitida tiene índice 47, con cota 181,480 m. Consultando `G.zAt` en la anterior se obtienen 181,430 m. Son unos 5 cm en 2,5 m, una pendiente de aproximadamente el 2 %.

[El recorrido](tools/calzadas.mjs#L34-L37) inicializa `zv` a cero. Cuando se descarta una posición exterior, invalida las alturas transversales pero deja `zv` intacta. Al reentrar divide 181,480 m entre el paso. Usar un centinela de muestra inválida y exigir dos muestras consecutivas para medir el desnivel. Probar también un tramo que sale y vuelve a entrar.

### B30 · Baja · El diagnóstico de paredes pierde el nombre, la clase y el ancho

```bash
node tools/ruta.mjs paredes:1820.7,2546.3
```

La primera línea muestra `vía undefined cls undefined ancho NaN` junto al objeto que identifica el tramo 29903. En el grafo corresponde a Calle Virgen de Loreto, clase `living_street` y ancho 2,6 m. [El comando](tools/ruta.mjs#L152) lee `e.edge ?? e.e` y [nearest](app/js/graph.js#L63) escribe `e.i`. Leer ese campo y contemplar un resultado nulo si no hay ninguna vía en 60 m.

## Regeneración de datos

### B31 · Alta · Una descarga parcial puede reemplazar una capa completa sin señalar fallo al proceso padre

**Prueba aislada con PyArrow, sin consultar S3.** En una carpeta temporal, preparar una salida `data/raw/segment.parquet` con dos filas. Sustituir en la prueba el listado de S3 por dos objetos Parquet con una fila de Murcia cada uno. Hacer que `open_input_file` lance un error en todos los intentos para uno o ambos objetos y ejecutar `01_download.py segment`.

| Fallo simulado | Salida en consola tras los reintentos | Fichero final | Código de salida |
| --- | --- | --- | ---: |
| Uno de dos objetos | `FALLO` y después `segment 1 filas 2 ficheros` | Solo la fila disponible, se pierde la otra | 0 |
| Los dos objetos | Dos veces `FALLO` y después `segment 0 filas 2` | Las dos filas de la versión anterior | 0 |

[job](pipeline/01_download.py#L28-L30) devuelve `None` tanto si el fichero no contiene Murcia como si no se ha podido leer. [La concatenación](pipeline/01_download.py#L34-L36) ignora los dos casos por igual. Distinguir vacío y fallo, abortar la capa incompleta con código distinto de cero y publicar el resultado únicamente tras validar todos los fragmentos. Verificar que se conserva intacta la última salida válida y que un fragmento legítimamente vacío sigue siendo admisible.

### B32 · Media · El generador de firme presupone una carpeta que falta

Partir de la estructura de [la guía](docs/METODOLOGIA.md#L50-L54) con `roads.pkl` y `blds2.pkl` ya disponibles. Ejecutar `python pipeline/27_firme.py mide` sin una carpeta `data/raw/lab` previa. En una copia temporal con una calle residencial y un polígono se obtuvo `FileNotFoundError: data/raw/lab/firme.pkl`.

[El script](pipeline/27_firme.py#L42) declara la ruta y [abre el fichero](pipeline/27_firme.py#L68) sin crear el directorio. Tras crear la carpeta, la misma muestra terminó y produjo `firme.bin`. Crear el directorio dentro del generador. La prueba cubre la escritura, sin validar la calidad de una ortofoto real.

Además, en la muestra sin imágenes de zoom 19 se midieron **0 de 1** tramos y aun así se generó el binario. [07_pnoa](pipeline/07_pnoa.py#L7) descarga zoom 18 por defecto. Añadir [`27_firme.py baja`](pipeline/27_firme.py#L2) antes de `mide` y avisar si falta la cobertura necesaria.

### B33 · Media · La receta omite parámetros y productos requeridos para reconstruir el mundo

La [guía](docs/METODOLOGIA.md#L62-L75) ya avisa de que la cadena no se ha ejecutado entera desde cero. Estos son los puntos concretos comprobados.

- `python pipeline/03_rasters.py` sin argumentos termina con `IndexError: list index out of range` en [la línea 33](pipeline/03_rasters.py#L33). Indicar expresamente `s2` para generar `s2_near.npy` y `s2_far.npy` y documentar qué generador de alturas de vegetación se usará.
- La lista incluye `23_pnoa` y omite [23_ortho](pipeline/23_ortho.py#L46-L47), único productor de `app/data/o/far.jpg`. [World.loadFar](app/js/world.js#L28) espera esa textura al arrancar. Una copia que mantenga los datos publicados reutilizará la anterior. En una salida vacía faltará el archivo. Ejecutar `23_ortho` con sus entradas antes de `23_pnoa`, ya que ambos escriben `base.jpg`.
- Tras cambiar el agua o el grafo, la receta tampoco renueva [agua.json](tools/ui_datos.py#L1) y [rutas.json](tools/ui_datos.mjs#L1). Incluir los dos generadores de la interfaz.

**Criterio de cierre.** Regenerar en una carpeta de salida vacía y cargar el menú y una ruta sin apoyarse en ningún producto antiguo. No se descargó el conjunto geográfico completo para esta revisión.

## Alcance de las pruebas

Revisión de la versión publicada, con Node.js 24.22.3, Python 3.12 y Chromium 156 en Linux. Para WebGL se usó SwiftShader. Se probaron vistas de escritorio, pantalla pequeña, orientación horizontal y vertical, controles táctiles emulados y un mando simulado. Los errores de red y la pérdida del contexto gráfico se provocaron en local. Este informe no certifica el rendimiento de una GPU real, móviles físicos, otros navegadores ni la disponibilidad de los servicios externos.

### Datos y código

- **Integridad básica.** Se comprobó la sintaxis de 98 archivos JavaScript propios, tres scripts de shell y 58 archivos Python. Se analizó `tools/modo.js` dentro de una función asíncrona, como lo ejecuta la herramienta de pruebas. Se leyeron 23 JSON y se decodificaron 54 imágenes. En 331 paquetes binarios se verificaron cabeceras, alineación y límites de 13.193 bloques de datos.
- **Grafo.** 42.405 tramos y 29.835 nodos. Las longitudes de los dos vectores de `firme.bin` y del vector de `altos.bin` coinciden con el número de tramos y sentidos. Las 110 parejas ordenadas de sitios distintos de `G.meta.places` se calcularon en cada modo, con 330 rutas encontradas. Son búsquedas de camino, distintas de las seis simulaciones completas de abajo.
- **Construcción.** `node tools/finitos.mjs` terminó las 2.400 teselas, 26 bloques de estructuras y 94 de autovía con cero errores y cero teselas con valores numéricos anómalos. Esta prueba admite geometría finita que esté mal colocada.
- **Generadores.** Se ejecutó `pipeline/30_textures.py` en una copia de trabajo. Se probaron B31, B32 y la llamada sin argumentos de B33. Para las demás dependencias de B33 se siguió el código de lectura y escritura. El repositorio distribuye el mundo procesado y no todas sus entradas. No se regeneró la ciudad completa desde las fuentes originales.

### Viajes simulados

Desde la raíz, conservar el orden de las rutas y la semilla para repetir la sesión.

```bash
node tools/ruta.mjs bici:umu coche:condomina pie:umu coche:umu bici:condomina pie:condomina --semilla=1
```

| Desde Plaza Circular | Modo | Ruta calculada | Resultado del simulador |
| --- | --- | ---: | --- |
| Universidad | Bici | 6,00 km | Llegó sin incidencias registradas |
| Nueva Condomina | Coche | 7,75 km | Llegó con un aviso de suelo y un golpe |
| Universidad | A pie | 5,59 km | Llegó sin incidencias registradas |
| Universidad | Coche | 7,35 km | Llegó con una recolocación |
| Nueva Condomina | Bici | 7,41 km | Llegó con una recolocación |
| Nueva Condomina | A pie | 6,80 km | Llegó con cinco recolocaciones |

`SALTO` indica que el piloto recolocó al viajero. En coche hacia la Universidad ocurrió cerca de `(-169, 863)` y en bici hacia Nueva Condomina en `(786, 1330)`. Los avisos de suelo y golpe del coche hacia Nueva Condomina fueron en `(406, 3420)` y `(-749, 5464)`. Se conservan como pistas para repetir las pruebas. Un incidente de tráfico por sí solo no prueba un defecto del mapa.

### Avisos geométricos pendientes de inspección

```bash
node tools/suelo.mjs --n=200 --semilla=1 --v
node tools/rendijas.mjs
```

El primero muestreó 4.726 tramos, 218,4 km en 200 teselas. Marcó 62 tramos por proximidad a una pared, dos por postes y 25 por cambios bruscos de altura en vías de vehículos. B10 incluye las comprobaciones adicionales de contacto. El segundo hizo 36.000 muestras y señaló 51 parejas de tableros, unos 105 m de borde en total. Una de ellas, 11365 y 11383 cerca de `(-4213, -5227)`, presenta un hueco de 1,0 a 1,2 m en unos 8 m. Conviene distinguir las separaciones reales entre estructuras de los huecos en una ruta transitable.

Estos avisos no se suman a las 33 incidencias. [El inventario anterior](docs/defectos.md) describe otra versión y no se ha contabilizado de nuevo.

## Cobertura geográfica

**Los 28 barrios del casco urbano tienen representación en el callejero y acceso en el grafo.** El juego cubre además parte de las pedanías, de la huerta y de dos municipios vecinos. Hay dos porcentajes útiles y miden cosas distintas.

| Qué se mide | Resultado | Cómo se obtuvo |
| --- | ---: | --- |
| Barrios del casco urbano con direcciones | 28 de 28, **100 %** | Se cruzaron los nombres de la tabla municipal con los registros de portal del juego |
| Superficie del término municipal dentro del mapa | Aproximadamente **16 %** | Intersección de unos 141,7 km² con un término de unos 886 km² según la geometría de Eurostat |

**Comprobación de los barrios.** Se usó la [tabla 1 de la memoria municipal de abril de 2025, con datos de 2021](https://medioambiente.murcia.es/sites/default/files/2025-05/Ag_MUR_10_Memoria_v4_Def_2_FIRMADA.pdf#page=5). Se normalizaron artículos y abreviaturas y se agruparon las entradas de [lugares.json](app/data/lugares.json) por `zonas[iz]`, siguiendo [el formato del generador](pipeline/25_lugares.py#L2). En esos 28 barrios hay 1.504 entradas de calle y 10.157 registros de portal, con 9.968 posiciones distintas en 224 teselas. Todos esos puntos caen dentro del terreno.

Para comprobar acceso se escogió en cada barrio el portal más próximo a la media de sus coordenadas y se llamó a `G.route` desde `(831, 740)` en los tres modos. Se obtuvieron 84 rutas de 84 posibles. El motor las termina en una vía cercana. La separación máxima observada entre el acceso y el portal fue de unos 46 m. El cálculo no garantiza que estén incluidas todas las calles, que se llegue exactamente a cada puerta ni que las fachadas sean fieles. [El README explica cómo se aproximan los edificios](README.md#qué-esperar).

**Comprobación de superficie.** Se decodificó `terrain.bin` y se verificó la [cuadrícula de 40 × 60 teselas de 250 m](app/js/world.js#L10). Se proyectaron los polígonos [GISCO LAU 2024 de Eurostat](https://gisco-services.ec.europa.eu/distribution/v2/lau/lau-2024-files.html) con [la proyección local del juego](pipeline/geo.py#L4-L8) y se recortaron al rectángulo de X entre −5000 y 5000 e Y entre −7500 y 7500 m. De los 150 km², 141,66 corresponden a Murcia (ES_30030), 7,99 a Molina de Segura y 0,35 a Alcantarilla. La escala 1:1.000.000 de la fuente aconseja redondear el porcentaje. El margen de descarga del generador y el horizonte lejano se excluyeron del área jugable.
