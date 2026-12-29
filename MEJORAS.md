# Mejoras propuestas para Murcia 3D

Plan para la versión [`ed5de44`](https://github.com/Fedeparg/murcia-3d/commit/ed5de4449255d0a3990276d6e3844628e0289361), revisada el 26 de diciembre de 2026. Las referencias B01–B33 remiten a [fallos, pruebas y resultados](BUGS.md). Las propuestas siguientes están pendientes de implementar.

**Primer cambio recomendado.** Convertir la llegada falsa de la Circunvalación, el cambio de destino en Ronda Norte y el aviso de giro obsoleto en tres pruebas cortas de navegación. Después corregirlas juntas. Ninguna necesita renderizar la ciudad entera.

| Orden | Objetivo | Entregable verificable |
| --- | --- | --- |
| 1 | [Conservar el itinerario elegido](#conservar-el-itinerario-elegido) | Llegada correcta, ruta jugable y destino explícito |
| 2 | [Recuperar la sesión](#recuperar-la-sesión) | Volver de un corte de red, una pausa o una recarga sin perder el viaje |
| 3 | [Evitar regresiones](#evitar-regresiones) | Pruebas que detectan cambios en rutas y datos |
| 4 | [Mejorar la conducción y los controles](#mejorar-la-conducción-y-los-controles) | Coches y peatones que caben en la vía y controles utilizables en móvil y teclado |
| 5 | [Medir y ampliar la calidad visual](#medir-y-ampliar-la-calidad-visual) | Comparaciones repetibles de fluidez, cobertura y fidelidad por barrio |

El orden prioriza el efecto sobre una partida y las dependencias entre cambios. Si se van a regenerar los datos, conviene adelantar M07 y M08 antes de lanzar las descargas.

## Conservar el itinerario elegido

### M01 · Separar el destino solicitado, el acceso y la ruta

**Problema que resuelve.** Un portal del buscador, la vía a la que se ajusta y el itinerario que acaba siguiendo el piloto pueden ser tres puntos distintos. Véanse [B01–B07](BUGS.md#navegación-y-selección-de-lugares).

- Guardar un identificador de lugar con nombre, barrio y coordenadas originales. Para una ficha libre bastan las coordenadas. Mantener el acceso a la vía por separado para poder cambiar entre bici, coche y pie sin degradar la posición inicial con cada ajuste.
- Hacer que [el menú](app/js/ui.js#L43), [la partida](app/js/main.js#L84) y [el piloto](app/js/pilot.js#L113) compartan el resultado del cálculo. Distinguir **sin destino**, **calculando**, **ruta activa**, **sin camino** y **llegada**. Al invalidar la ruta, limpiar placa, maniobras, distancia y trayectoria del piloto en una sola operación.
- Si no hay camino, mostrar el destino y ofrecer **Mover la ficha** o **Elegir otro destino**. Iniciar un paseo aleatorio solo al pedirlo. Al cambiar de modo, recalcular el acceso desde la ubicación original.

**Validación.** Enlazar Espinardo y Los Dolores con sus dos portales de Calle Mayor 5 sin intercambiar la salida. Intentar llegar a Ronda Norte, pulsar G y comprobar que el piloto permanece parado. Elegir después una ruta válida sin recargar y verificar la primera maniobra.

### M02 · Comprobar que se puede recorrer y terminar cada ruta

Unificar los límites de [la cuadrícula](app/js/world.js#L10), [el ajuste de puntos](app/js/main.js#L59), la búsqueda en [el grafo](app/js/graph.js#L77) y la recuperación del jugador. Los márgenes para leer datos y para circular tienen finalidades distintas. Documentarlos y derivarlos de una misma extensión de terreno.

1. Precalcular qué tramos atraviesan el borde jugable. Para conservar accesos válidos, recortar en los puntos de cruce o aislar los intervalos exteriores antes de buscar camino.
2. Considerar varios accesos cercanos cuando el más próximo sea inalcanzable en el sentido elegido. Puntuar distancia, sentido de marcha y nivel del suelo. Mostrar la distancia a pie desde el último acceso si el portal está separado de la vía.
3. En [la llegada](app/js/nav.js#L35-L38), combinar tramo final, progreso, distancia real al acceso y altura. Conservar tolerancia lateral en calles anchas. Evitar completar el viaje desde la calzada opuesta, un puente o un túnel.
4. Recortar [la trayectoria suave](app/js/nav.js#L40-L45) a la parte utilizada del primer y último tramo, dejando solo el margen que necesite el controlador. En el tramo 3357, entre las distancias 30 y 80 m, el itinerario mide 50 m y `nav.path().C.at(-1)` mide unos 490 m. El piloto ya busca puntos cercanos en esa trayectoria. Medir el efecto antes de cambiar la maniobra de incorporación.

**Validación.** Repetir B01–B03, incluir un cruce en dos niveles y una meta a cinco metros en la misma acera. Conservar las 330 consultas entre sitios conocidos y verificar todos los puntos de la polilínea, además de los extremos.

### M03 · Hacer que el buscador explique qué ha encontrado

En [lugares.js](app/js/lugares.js#L28) separar portal, letra, piso y barrio antes de comparar palabras. Enseñar siempre el barrio cuando coincidan los nombres. Distinguir portal exacto, número más cercano, calle sin número y vía accesible más próxima. En el plano, dibujar la ficha original y el acceso con dos símbolos y una línea cuando difieran de manera apreciable.

**Validación.** Probar «Calle Mayor 5», «05», «5, bajo», «5A», «Plaza 2 de Mayo» y una dirección sin portal disponible. Una sustitución debe ser visible antes de confirmar. En un teléfono estrecho se deben poder distinguir y seleccionar dos resultados homónimos mediante teclado y toque.

## Recuperar la sesión

### M04 · Reintentar una zona fallida sin reiniciar la ciudad

Coordinar [worker.js](app/js/worker.js#L11) con [World.onMsg](app/js/world.js#L42) y [la cola de carga](app/js/world.js#L87). Conservar las coordenadas, la generación de la petición y su número de intento. Si una promesa compartida falla, retirarla solo si sigue siendo la entrada actual. Descartar respuestas tardías de trabajos ya reemplazados.

La espera entre intentos debe crecer hasta un máximo. Al salir del radio visible se puede cancelar el reintento. Si sigue faltando terreno cercano, ofrecer **Reintentar zona** y evitar que el jugador entre en una zona aún sin colisiones. Para [la pérdida de WebGL](app/js/main.js#L29) guardar el progreso y mostrar la opción de recarga fuera del panel oculto.

**Validación.** Provocar los cuatro fallos de B08, restablecer la conexión y comprobar que las dos teselas se recuperan, sin duplicar grupos de escena. Repetir con conexión caída de forma continua y comprobar que el número de solicitudes está limitado. En B14 se debe poder leer el aviso y retomar el viaje.

### M05 · Guardar un viaje completo y cerrar la llegada una sola vez

Centralizar las transiciones entre carga, menú, juego, plano, pausa y resumen en [main.js](app/js/main.js#L86-L111). Definir por estado si avanzan el vehículo, la cámara, el reloj y el autoguardado. Mientras se lee la llegada, inmovilizar la partida hasta que se elija una de las tres acciones.

- Versionar el guardado y asociar el perfil de elevación de [ui.js](app/js/ui.js#L109-L115) al identificador del viaje. Incluir máxima, energía, choques, caídas, tiempo automático y posición con cota. El nivel importa al volver a un puente.
- Acumular etapas cuando el jugador cambia de modo. En la prueba con 2.000 m simulados en bici, pasar al coche dejó el siguiente guardado en 0 m. Proponer un resumen por etapa y un total, con un botón explícito para reiniciar.
- Conservar los guardados v1. Cuando falte una métrica anterior, identificarla como parcial en vez de presentar un cero medido.

**Validación.** Completar el mismo recorrido seguido, con recarga y con cambio de modo. Comparar metros, segundos y estadísticas dentro del redondeo del guardado. Abrir la llegada, esperar más de seis segundos y recargar. El viaje finalizado no debe reaparecer como pendiente. Véanse [B12–B15](BUGS.md#partidas-y-recuperación).

## Evitar regresiones

### M06 · Separar las pruebas cortas de los recorridos completos

Las utilidades existentes permiten crear una batería reproducible sin cambiar cómo se sirve el juego. [ruta.mjs](tools/ruta.mjs#L157) termina con `process.exit(0)` después de procesar los argumentos. [finitos.mjs](tools/finitos.mjs#L20) imprime recuentos y [play.mjs](tools/play.mjs#L9) convierte excepciones de los pasos en texto. Si se automatizan, hay que comprobar también los resultados.

| Cuándo | Comprobación propuesta | Condición de fallo |
| --- | --- | --- |
| En cada cambio de lógica | B01, B05, B06, B21–B23 y B25–B27 con Node y pruebas aisladas | Excepción inesperada, resultado incorrecto o número no finito |
| En cambios de interfaz | Arranque, búsqueda, mapa, pausa y llegada con navegador de escritorio y táctil | Error de página, control inaccesible o partida incoherente |
| En cambios de datos | 330 consultas entre lugares, 84 para los 28 barrios y la muestra de bordes | Desconexión nueva, ruta exterior o incompatibilidad entre capas |
| Antes de publicar | 2.400 teselas, seis viajes completos y barridos de suelo | Fallo de construcción o viaje que antes llegaba y ya no termina |

Añadir una salida JSON a cada herramienta con semilla, modo, versión y coordenadas del primer fallo. Separar avisos de errores. En el simulador, distinguir un corte deliberado con `--hasta` de un atasco. Hacer que cada ruta pueda repetir su propia secuencia aleatoria independientemente del orden de ejecución.

**Validación.** Provocar un error en una copia de prueba y comprobar que el proceso devuelve un código distinto de cero. Conservar un ejemplo de advertencia tolerada y otro de ejecución limpia. [Los resultados de referencia](BUGS.md#viajes-simulados) incluyen siete recolocaciones en seis recorridos. Conviene reducirlas a partir de esa base.

### M07 · Construir los datos en una carpeta nueva y publicar el conjunto validado

El [orden actual](docs/METODOLOGIA.md#L46-L75) presupone productos creados en ejecuciones anteriores. Añadir una orden que muestre las tareas pendientes, los archivos requeridos y los que se van a escribir. Permitir repetir solo una parte cuando se conserva una entrada válida.

| Entrada o tarea | Qué comprobar antes de continuar |
| --- | --- |
| [Descarga de Overture](pipeline/01_download.py#L12) | Versión, número de fragmentos leídos, vacíos y fallidos por capa. Un fallo sin recuperar detiene el proceso |
| [Rásteres](pipeline/03_rasters.py#L15) | Parámetros de ejecución, dimensiones y extensión de los dos ficheros Sentinel y el modelo de elevación |
| [Anchos](pipeline/anchos.py#L26) | Presencia de `secciones.npz`. Si falta, señalar que se han usado anchos por clase y a cuántos tramos afecta |
| [Firme](pipeline/27_firme.py#L2-L3) | Directorio de trabajo, cobertura de zoom 19 y fracción de tramos medidos frente a estimados |
| [Horizonte](pipeline/23_ortho.py#L47) e interfaz | Existencia y fecha de `far.jpg`, `base.jpg`, sectores cercanos, `agua.json` y `rutas.json` |

**Validación.** En una carpeta temporal con una muestra pequeña, interrumpir una descarga, repetirla y comprobar que nunca se publica una capa parcial. Incluir en la documentación una ejecución limpia verificada y otra que reutilice datos ya descargados. Mantener el arranque con un servidor HTTP estático.

### M08 · Identificar las capas que pertenecen a la misma versión del grafo

[El material de calzada](app/js/calzada.js#L14-L15) comprueba el número de tramos de `firme.bin`. [El arranque](app/js/main.js#L31-L32) asigna `altos.bin` si está disponible. Si cambia el orden de las aristas y se conserva el tamaño, una acera o una línea de detención puede acabar asociada a otra calle.

Generar con `graph.bin` un identificador de versión basado en la geometría y el orden de los tramos. Incluirlo en los productos indexados por arista y en un manifiesto de la versión. [El nivelado anterior](app/js/nivel.js#L40-L44) ya muestra cómo verificar la correspondencia de los datos. Comparar también la extensión y el paso del terreno con los de las teselas.

**Validación.** Intercambiar dos aristas en una copia de prueba manteniendo 42.405 filas. La validación debe detectar el desajuste. Si falla una capa opcional, usar un valor genérico identificable. Si falla la red principal, indicar qué archivos se deben regenerar.

### M09 · Hacer que los barridos indiquen su cobertura real

Para cada clase de vía, publicar cuántos tramos se seleccionaron, cuántos dieron muestras, cuántos quedaron fuera y por qué. En [calzadas.mjs](tools/calzadas.mjs#L26-L39) elegir la sección transversal según el modo. Reiniciar las diferencias de cota al saltar una muestra. Vincular cada aviso a una versión del mapa, una coordenada, una clase, un sentido y una distancia sobre la vía.

En [el inventario de defectos](docs/defectos.md), distinguir **detectado**, **reproducido**, **corregido** y **descartado**. Una coordenada estable y una pequeña prueba de paso permiten repetir el caso aunque cambie la numeración de las aristas.

**Validación.** Los cuatro tramos de B28 deben generar muestras. El tramo 12557 de B29 no debe producir la pendiente artificial. El comando de B30 debe informar del nombre y ancho correctos. Conservar un desnivel sintético de control para comprobar que la herramienta sigue detectando pendientes reales.

## Mejorar la conducción y los controles

### M10 · Validar el espacio que ocupa cada vehículo y cada peatón

En [el ajuste de anchos](pipeline/anchos.py#L94-L106), comprobar el conjunto formado por calzada útil, aparcamiento y carriles. Si es imposible mantener dos sentidos simultáneos, representar el paso alterno y centrar al jugador en la parte practicable. Probar el volumen del vehículo durante el giro además del eje de la vía recta.

Para [las colisiones a pie](app/js/physics.js#L135), separar el movimiento solicitado del efectivo y usar la altura de los dos cuerpos. Descomponer el paso en movimiento, apoyo, contacto horizontal y acumulación de distancia para poder verificar cada operación.

**Validación.** Usar los puntos de B10 con el coche del juego y con la furgoneta del tráfico. En B21–B23 verificar por separado el cruce a desnivel, los diez segundos contra el muro y la velocidad al aterrizar. Repetir a 30 y 60 pasos por segundo para detectar resultados dependientes del tiempo de simulación.

### M11 · Dar al piloto una alternativa antes de recolocar al jugador

En [pilot.js](app/js/pilot.js#L165-L184), registrar el obstáculo, la anchura disponible a cada lado y el progreso efectivo desde el último intento. Si vuelve a bloquearse en el mismo sitio, buscar un acceso lateral o evitar ese tramo al recalcular. Al recolocar, comprobar también varios metros por delante para evitar otra parada inmediata. Mantener una vía de recuperación si ninguna alternativa funciona.

Separar los presupuestos de vehículos en movimiento, ciclistas, peatones y tranvía en [traffic.js](app/js/traffic.js#L256). Que la opción **Nada** permita aislar los problemas geométricos. Aclarar en el menú el tratamiento de coches aparcados y transporte público.

**Validación.** Con el tráfico desactivado no deben aparecer nuevos actores de las categorías deshabilitadas. Repetir el último tramo de Nueva Condomina de B11 y el recorrido completo con la misma semilla. Registrar si se ha cambiado de ruta y cuántas veces hubo que reposicionar.

### M12 · Hacer predecibles el plano y las ventanas superpuestas

Observar el tamaño real del lienzo con `ResizeObserver` y compartir la transformación que pinta el mapa con la que interpreta el toque. Al abrir el plano, conservar la pausa si ya existía. Durante una partida activa, detener el viaje mientras se elige el punto o actualizar el marcador al ritmo del mapa. Mantener el centro manual tras arrastrar.

En los diálogos de controles, fuentes y llegada, contener el foco y devolverlo al botón que abrió la ventana. Conservar los atajos de conducción solo en el estado que los admite. En [los mandos](app/js/main.js#L126-L132), normalizar los ejes antes de decidir el modo. Separar volumen elegido, silencio elegido y silencio por pausa.

**Validación.** Ejecutar [B16–B20](BUGS.md#plano-teclado-y-mandos). Repetir con teclado, emulación táctil y un mando real cuando esté disponible. En 320 × 568 y en horizontal, verificar que se puedan confirmar y cancelar las fichas y que el zoom no obligue a volver a buscar el lugar.

### M13 · Explicar la hora y la procedencia del tiempo

Validar las opciones de URL y las preferencias guardadas con la misma lista de valores que ofrece el menú. Mantener el cero como hora válida. En [Weather](app/js/weather.js#L18-L29) distinguir lectura ausente, última observación válida y selección manual. Mostrar la hora local de la observación y un mensaje ajustado a lo que se está viendo. Por ejemplo, «Sin conexión. Se mantiene la lluvia elegida. Reintentar».

**Validación.** Ejecutar [B24–B27](BUGS.md#meteorología-y-hora) con respuestas simuladas. Probar también una respuesta tardía después de pasar al modo manual y que la recuperación de red no cambie una elección posterior.

## Medir y ampliar la calidad visual

### M14 · Medir la carga y los tirones en recorridos repetibles

[El arranque](app/js/main.js#L25) estima la descarga en 31,5 MB y limita la barra mientras construye el mundo. Separar bytes de red, preparación del barrio y compilación de sombreadores. Marcar los tiempos desde la navegación hasta que se puede elegir destino, empezar a conducir y ver las teselas cercanas completas.

- Repetir Plaza Circular → Universidad y Plaza Circular → Nueva Condomina con [calidad baja, media y alta](app/js/quality.js#L2-L5), primero sin caché y después con caché.
- Registrar mediana y percentiles 95 y 99 del tiempo por fotograma, pausas largas, memoria, tamaño de las colas de teselas y recalculado de sombras. Anotar dispositivo, navegador, resolución y clima.
- Probar cambios por separado en [la carga de geometría](app/js/gpu.js), [los niveles de detalle](app/js/lod.js) y [las sombras](app/js/sky.js). Mantener puntos de comparación visual en el mismo sitio y a la misma hora.

**Validación.** Comparar varias pasadas en el mismo equipo y publicar resultados por dispositivo. Comprobar que la memoria se estabiliza tras repetir el trayecto. Las mediciones realizadas con renderizado por software no establecen una tasa de fotogramas para los teléfonos.

### M15 · Priorizar el detalle por barrio y publicar el alcance del mapa

[Los 28 barrios tienen direcciones y rutas de muestra](BUGS.md#cobertura-geográfica). Para explicar qué partes se parecen más a Murcia, publicar por barrio la cantidad de portales disponibles, vías medidas, edificios singulares modelados y fachadas con referencia fotográfica. Separar en la leyenda la huella real, la altura estimada y la apariencia generada.

Crear puntos de comparación en la Catedral, una avenida principal, Espinardo y una calle residencial de la huerta. Guardar posición, rumbo, hora y versión con las capturas. Permitir copiar esos datos desde el plano para informar de un error concreto sin tener que describir todo el itinerario. Priorizar accesos bloqueados y anomalías que se repitan en muchas manzanas.

**Validación.** Un informe copiado debe permitir que otra persona llegue al mismo sitio en el mismo modo. Comprobar las mejoras de fachadas desde la calle, mantener las atribuciones y seguir [el criterio del proyecto para las fotos de referencia](docs/METODOLOGIA.md#L44).

### M16 · Facilitar cambios pequeños sin romper el arranque

Mantener los módulos de navegador y el servidor estático. Extraer de [main.js](app/js/main.js) las operaciones de estado de partida y navegación conforme se vayan cubriendo con pruebas. Sustituir las comprobaciones implícitas de elementos imprescindibles por mensajes que identifiquen qué control falta. Reservar los elementos ficticios para interfaces opcionales de diagnóstico.

Actualizar las órdenes de [la guía técnica](docs/TECNICO.md#L18), que remite a `tools/tiras.py`, ausente en esta versión. Documentar las dependencias de navegador y las versiones de Node compatibles con `registerHooks`. De los módulos opcionales de Three.js incluidos, algunos cargadores hacen referencias a archivos ausentes, como [FBXLoader](app/vendor/jsm/loaders/FBXLoader.js). Revisar qué utiliza realmente la aplicación antes de completar o reducir el conjunto, manteniendo las licencias. No se observó un fallo de arranque por esos cargadores.

**Validación.** Desde una copia limpia, otra persona debe poder iniciar el servidor, abrir una partida, tomar una captura de diagnóstico y ejecutar una ruta sin adivinar dependencias ni rutas locales. Verificar una escena de prueba, el juego normal y el modo por pasos tras cada extracción.
