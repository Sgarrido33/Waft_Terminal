# Mediciones en Windows

Salvo la primera sección, son máquinas virtuales de GitHub con Windows, sin tarjeta gráfica real, PowerShell 7
y pantalla de 60 Hz. Cada ejecución puede tocar otra máquina: solo se comparan
cifras de la misma ejecución. En un PC con tarjeta gráfica pueden ser distintas.

Los datos completos están en la rama `ci-results`. Se miden desde fuera del
programa con `scripts/windows/measure.ps1`: teclas reales y los píxeles que
muestra Windows.

## Comparación con otras terminales en un PC real

25 de diciembre de 2026. Portátil con Windows 11 (26300), Ryzen 7 5700U con su
gráfica integrada, 13,8 GB de memoria, 60 Hz, enchufado y en modo equilibrado.
Había otras aplicaciones abiertas, como en un uso normal. No se comparan con las
cifras de las máquinas virtuales de más abajo.

| Programa | Memoria | Tras 200 000 líneas | Ventana con contenido | Letra, rondas 2 y 3 | 200 000 líneas, rondas 1 y 2 |
|---|---|---|---|---|---|
| Waft 1.0.1 (26 de diciembre) | 120 a 122 MB | 132 a 137 MB | 1034 a 1044 ms | 23,5 a 25,0 (p90 30,5 a 31,5) | 24,8 a 26,4 s |
| Waft 1.0.0 | 145 a 147 MB | 164 a 170 MB | 919 a 957 ms | 24,8 (p90 31,4) y 23,4 (p90 30,6) | 23,5 y 23,4 s |
| Windows Terminal 1.25.3551.0 | 21 MB | 25 MB | 620 a 670 ms | 17,6 (p90 25,8) y 18,0 (p90 26,2) | 22,5 y 22,1 s |
| Alacritty 0.17.0 | 54 a 61 MB | 81 MB | 310 a 335 ms | 29,5 (p90 40,2) y 28,8 (p90 39,2) | 26,0 y 25,7 s |
| WezTerm 20240203-110809 | 72 MB | 92 a 93 MB | 594 a 615 ms | 47,7 (p90 58,8) y 47,5 (p90 56,9) | 24,8 y 24,5 s |
| Terax 1.0.1 | 157 a 165 MB | 176 a 180 MB | 875 a 900 ms | 46,2 (p90 82,2) y 47,9 (p90 84,9) | 27,1 y 27,5 s |
| Tabby 1.0.238 | 339 a 342 MB | 389 a 490 MB | 1819 a 1856 ms | 32,9 (p90 42,5) y 33,2 (p90 42,6) | 38,9 y 35,7 s |
| Wave 0.14.5 | 428 a 431 MB | 384 a 388 MB | 2132 a 2304 ms | 49,3 (p90 58,4) y 47,9 (p90 56,2) | 41,3 y 40,4 s |
| Warp 0.2026.12.16.08.18 | 265 a 267 MB | 279 a 283 MB | 893 a 996 ms | 19,6 (p90 27,3) y 18,6 (p90 26,3) | 22,7 y 22,9 s |
| Consola de Windows | 2 MB | 6 MB | 323 a 327 ms | 31,1 (p90 41,4) y 30,5 (p90 38,2) | 23,1 y 23,0 s |

- Tres rondas, un programa cada vez, con la sonda de `bench/latency-2`: 90 teclas
  por ronda, en milisegundos, mediana hasta ver la letra. No se perdió ninguna.
- La latencia de la ronda 1 se descartó para todos: en Waft y Terax el texto
  saltaba de línea y se perdían teclas. Las rondas 2 y 3 usan `>` como prompt.
- La memoria es el conjunto de trabajo privado de todos los procesos del programa,
  incluido WebView2, sin el shell ni su consola. Una pestaña con Windows
  PowerShell 5.1, ventana de 960 x 640 (Wave no baja de 1000 de ancho).
- «Ventana con contenido» es el primer dibujo, no el shell listo. Son cuatro
  arranques en caliente; el primero de cada ronda no cuenta.
- Ajustes de fábrica, salvo la telemetría y la bienvenida de Tabby y Wave, y en
  Wave se cerraron los paneles que no son la terminal.
- Waft es el instalador de la ejecución 13 (`66c3b7f`), con el identificador
  cambiado en el ejecutable para no tocar los datos de la copia instalada.
- Waft 1.0.1 es el instalador de la ejecución 17, medido un día después con el mismo
  método, tres veces. Entre medias se repitió la 1.0.0 dos veces: 148 y 150 MB, 160 y
  179 MB tras el texto, 985 y 1070 ms, 23,2 y 24,5 ms, y 25,5 y 26,6 s. Ese día el PC iba más lento,
  y las 200 000 líneas no empeoran por la versión nueva. La apertura sí cuesta unos 70 ms
  más, medidos aparte en «Bajar la memoria».
- Tamaños: el instalador que ofrece winget (en Terax y Waft, el suyo) y la suma de
  los archivos instalados, en millones de bytes. En WezTerm, los del `.zip`.
- Warp se midió después que los demás, el mismo día, sin cuenta y con la analítica
  apagada. Su letra no es del todo comparable: se escribe en un editor propio, sin
  pasar por el shell, y Warp abre PowerShell sin PSReadLine.
- En Warp la sonda cambia en tres cosas. No sustituye el `prompt`, que Warp necesita.
  Busca la línea con la «q», porque la «x» traía una sugerencia que la movía. Y no
  mira las cinco filas de abajo: ahí sale, un fotograma después de la letra, el
  subrayado de comando desconocido, que contado como letra daba 35,5 ms.
- En Alacritty, Wave y Terax se comprobó con los fotogramas que el primer cambio es
  el cursor que se oculta y que la letra llega después. En Tabby no se comprobó.
- T3 Code no se midió en marcha: pide permiso en el cortafuegos.

## De la tecla a la pantalla

Media, en milisegundos. Ejecución 6 (`ccd221e`), 117 a 120 teclas por serie:

| Programa | Ronda 1 | Ronda 2 |
|---|---|---|
| Consola de Windows | 22,4 | |
| Página web mínima en Edge | 32,2 | 32,4 |
| Waft | no válida | 47,4 (máximo 75) |
| Terax 1.0.1 | 51,5 | 51,7 |

La ronda 1 de Waft no vale: el script midió otra fila de la ventana.

Una página que solo pinta la tecla ya necesita unos 32 ms. Quedan unos 15 ms
entre la app, el shell y ConPTY. No está demostrado que ese sea el mínimo.

Ejecución 10 (`62bae02`), mediana y percentil 90, 117 teclas por serie:

| Programa | Ronda 1 | Ronda 2 |
|---|---|---|
| Consola de Windows | 29,5 (p90 40,2) | |
| Página web mínima en Edge | 31,6 (p90 42,5) | 31,2 (p90 41,0) |
| Waft | 42,9 (p90 48,1) | 43,4 (p90 48,4) |
| Terax 1.0.1 | 45,8 (p90 52,2) | 45,6 (p90 51,1) |

Estas cifras tienen dos defectos. Las teclas de la prueba iban sin su código
físico, y la terminal las trataba por un camino más corto que el de un teclado.
Además se cronometraba el primer cambio en pantalla, que en PowerShell suele ser
el cursor que se oculta y no la letra. Sirven para comparar programas dentro de
una ejecución, no como la latencia real. La rama `bench/latency-2` corrige las dos.

### Hasta ver la letra

La rama `bench/latency-2` (`527adc2`) corrige los dos defectos: 120 teclas por
ronda en PowerShell, desde la tecla hasta que la letra aparece en pantalla.

| Variante | Ronda 1 | Ronda 2 |
|---|---|---|
| Antes (`1aa8435`) | 71,2 (p90 81,7) | 72,4 (p90 83,3) |
| El dibujo se envía sin esperar a que la página lo pida (`e96f0e3`) | 56,8 (p90 64,8) | 54,7 (p90 67,0) |
| Además, espera hasta 16 ms a que vuelva el cursor y dibuja una sola vez | 46,8 (p90 54,9) | 46,8 (p90 54,5) |
| Lo mismo con la consola más nueva de Microsoft, que ahora trae el instalador | 41,5 (p90 47,2) | 41,7 (p90 47,3) |
| T3 Code 0.1.17, con un terminal más bajo | 45,7 (p90 52,4) | 46,3 (p90 54,9) |
| Página web mínima en Edge | 31,8 (p90 42,3) | 31,5 (p90 40,5) |

La tercera variante muestra el primer cambio unos 5 ms más tarde que la segunda
(46,8 frente a 41,6), porque ese cambio ya es la letra y no el cursor. También
limita la salida que no se detiene a 30 dibujos por segundo: 200 000 líneas
pasan de 26,5 a 20,3 s, y a 16,3 s con la consola nueva. La memoria baja de
unos 145 a 139 o 140 MB. La máquina no
tiene tarjeta gráfica, así que en un PC normal las cifras serán otras.

### Qué se probó

Ejecución 5 (`perf/echo`), tres rondas en la misma máquina, 702 teclas por variante:

| Variante | Media | Decisión |
|---|---|---|
| Espera de 4 ms con el reloj normal de Windows | 49,7 | |
| Espera de 4 ms con reloj preciso | 48,4 | Se adopta. La mejora es pequeña e incierta |
| Sin espera | 45,3 | Se adopta. Mejora de unos 3 ms en las tres rondas |
| Sin espera y sin sincronía vertical | 45,8 | Descartada |

En la ejecución 3, apagar servicios de WebView2 o unir el proceso gráfico no
cambió la latencia ni la memoria. No se adoptó.

## Memoria y arranque

| | Waft | Terax 1.0.1 |
|---|---|---|
| Memoria en reposo, sin el shell (ejecuciones 3 y 6) | 143 a 146 MB | 143 a 145 MB |
| Con cuatro pestañas (sin los shells) | 133 a 136 MB | 134 a 138 MB |
| Ventana visible (mediana, ejecución 6) | 1,1 a 1,3 s | 1,2 s |

Quitar la IA no bajó la memoria de forma medible: casi todo es WebView2, y la
app usa unos 26 MB. Cada pestaña más cuesta unos 39 MB, casi todos de PowerShell.

Con cuatro pestañas en la ejecución 10, la primera ronda dio 140,7 MB y
138,0 MB en Terax. La segunda no vale: el script sumó programas ajenos.

## Bajar la memoria

25 y 26 de diciembre de 2026, en el PC real de la primera sección. Conjunto de
trabajo privado en MB, sin el shell, ventana de 1200 x 760 y una pestaña de Windows PowerShell 5.1.
No se compara con la tabla de las otras terminales, que usa otra ventana.

| | 1.0.0 | Ahora |
|---|---|---|
| En reposo | 155 a 160 | 120 a 128 |
| 11 s después de 30 000 líneas | 174 y 182 | 136 y 140 |
| Minimizada, después de esas líneas | 174 y 182 | 117 y 121 |
| Con Ajustes abierto | 210 y 215 | 159 y 161 |
| Hasta ver contenido en la ventana (mediana) | 885 ms | 930 ms |

La memoria reservada en reposo baja menos: de unos 270 a 280 MB a unos 250 a 260. En reposo son medianas de varias tandas; en lo demás, dos arranques de cada una.
La columna «Ahora» se midió con la opción de los shaders puesta desde fuera, por
la variable de entorno de WebView2. Escribir va igual (5,3 ms de mediana dentro de la página,
frente a 5,5 y 6,3).

| Cambio | Ahorro |
|---|---|
| Sin caché de shaders en disco (`--disable-gpu-shader-disk-cache`) | 15 MB del proceso gráfico, también con el uso. Cada arranque tarda unos 70 ms más |
| La red va dentro del proceso principal de WebView2 | 5 MB y un proceso menos. Un fallo de la red cerraría WebView2 entero |
| Las fuentes de iconos y cirílico se cargan cuando aparece el primer carácter | De 1 a 5 MB |
| La basura de la página se recoge cuando la terminal se calla | 4 MB en reposo y de 10 a 12 tras mucho texto. Para la página de 16 a 36 ms |
| Minimizada, la página se oculta y WebView2 pasa a su nivel bajo de memoria | Unos 19 MB. Antes, minimizar no ahorraba nada |

El proceso gráfico de la 1.0.0 cambia solo, entre 49 y 65 MB según el arranque.
Por eso una diferencia de menos de 10 MB en ese proceso no demuestra nada.

### Hasta dónde se puede bajar

Una ventana con WebView2 y una línea de texto, sin nada de Waft y con la misma
opción de shaders, ya ocupa 76 MB (tres veces: 75,7, 75,8 y 75,7):

| Proceso | Ventana mínima | Waft en reposo |
|---|---|---|
| Programa en Rust | 3 | 11 |
| WebView2: principal y red | 30 | 30 |
| WebView2: gráficos | 25 | 38 |
| WebView2: página | 14 | 37 |
| WebView2: almacenamiento y avisos de fallos | 4 | 5 |
| Total | 76 | 120 |

- Mientras Waft use WebView2, no puede bajar de esos 76 MB. Eso sí está demostrado.
- Los otros 44 MB son la interfaz y la terminal. No está demostrado que sean el
  mínimo, pero ninguna opción probada los baja sin perder algo. De ellos, unos 8 MB
  son objetos de JavaScript. Vaciar la página entera no devuelve el resto.
- Quitar toda la interfaz bajaba el proceso gráfico en unos 22 MB, pero ningún estilo
  por separado (iconos, sombras, máscaras, transparencias, fondos) lo explica.
- Bajar mucho más exige otra interfaz, sin WebView2.

### Qué se probó y no se adoptó

| Prueba | Resultado |
|---|---|
| Modo para equipos modestos (`--enable-low-end-device-mode`) | 15 MB menos, pero 30 000 líneas pasan de 3,7 a 5,5 s y JavaScript queda limitado a 259 MB |
| Sin rasterizado por GPU, sin Graphite, sin copia o sin composición directa | El proceso no baja y la memoria de la gráfica sube: de 172 a unos 193 MB en total |
| Gráficos dentro del proceso principal | Sin ahorro, y un fallo del controlador cerraría WebView2 |
| JavaScript en modo ligero (`--lite-mode`) | 3,5 MB menos, pero ejecuta JavaScript más despacio |
| Sin actualizar los componentes de WebView2 | 3 MB menos, pero sin sus listas de seguridad al día |
| Almacenamiento dentro del proceso principal, caché de disco pequeña, sin extensiones ni sincronización | Sin ahorro medible |
| Vaciar a la fuerza el conjunto de trabajo | Marca 3 MB, pero es engañoso: 44 MB vuelven en 25 s y la memoria reservada no cambia |

## Seguir con la ventana cerrada

Ejecución 10, una ventana con dos paneles y un programa que escribe dos veces por segundo:

| | Ventana abierta | Ventana cerrada |
|---|---|---|
| Memoria, sin los shells | 154,0 MB | 128,1 MB |
| CPU de un núcleo | 6,2 % | 0,6 % |

La ventana vuelve en 274 ms.

## 200 000 líneas

| | Waft | Terax 1.0.1 |
|---|---|---|
| Ejecución 6 | 35,5 s | 34,0 s |
| Ejecución 10, rondas 1 y 2 | 23,9 y 24,1 s | 25,3 y 23,9 s |

La consola de Windows tardó 22,7 s en la ejecución 10. La diferencia con Terax
cambia de signo entre ejecuciones, así que no hay una pérdida demostrada.

## Pendiente

- Medir cada etapa entre la tecla y la pantalla.
