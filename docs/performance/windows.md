# Mediciones en Windows

Máquinas virtuales de GitHub con Windows, sin tarjeta gráfica real, PowerShell 7
y pantalla de 60 Hz. Cada ejecución puede tocar otra máquina: solo se comparan
cifras de la misma ejecución. En un PC con tarjeta gráfica pueden ser distintas.

Los datos completos están en la rama `ci-results`. Se miden desde fuera del
programa con `scripts/windows/measure.ps1`: teclas reales y los píxeles que
muestra Windows.

## De la tecla a la pantalla

Media, en milisegundos. Ejecución 6 (`ccd221e`), 117 a 120 teclas por serie:

| Programa | Ronda 1 | Ronda 2 |
|---|---|---|
| Consola de Windows | 22,4 | |
| Página web mínima en Edge | 32,2 | 32,4 |
| Warp_Alt | no válida | 47,4 (máximo 75) |
| Terax 1.0.1 | 51,5 | 51,7 |

La ronda 1 de Warp_Alt no vale: el script midió otra fila de la ventana.

Una página que solo pinta la tecla ya necesita unos 32 ms. Quedan unos 15 ms
entre la app, el shell y ConPTY. No está demostrado que ese sea el mínimo.

Ejecución 10 (`62bae02`), mediana y percentil 90, 117 teclas por serie:

| Programa | Ronda 1 | Ronda 2 |
|---|---|---|
| Consola de Windows | 29,5 (p90 40,2) | |
| Página web mínima en Edge | 31,6 (p90 42,5) | 31,2 (p90 41,0) |
| Warp_Alt | 42,9 (p90 48,1) | 43,4 (p90 48,4) |
| Terax 1.0.1 | 45,8 (p90 52,2) | 45,6 (p90 51,1) |

Estas cifras tienen dos defectos. Las teclas de la prueba iban sin su código
físico, y la terminal las trataba por un camino más corto que el de un teclado.
Además se cronometraba el primer cambio en pantalla, que en PowerShell suele ser
el cursor que se oculta y no la letra. Sirven para comparar programas dentro de
una ejecución, no como la latencia real. La rama `bench/latency-2` corrige las dos.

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

| | Warp_Alt | Terax 1.0.1 |
|---|---|---|
| Memoria en reposo, sin el shell (ejecuciones 3 y 6) | 143 a 146 MB | 143 a 145 MB |
| Con cuatro pestañas (sin los shells) | 133 a 136 MB | 134 a 138 MB |
| Ventana visible (mediana, ejecución 6) | 1,1 a 1,3 s | 1,2 s |

Quitar la IA no bajó la memoria de forma medible: casi todo es WebView2, y la
app usa unos 26 MB. Cada pestaña más cuesta unos 39 MB, casi todos de PowerShell.

Con cuatro pestañas en la ejecución 10, la primera ronda dio 140,7 MB y
138,0 MB en Terax. La segunda no vale: el script sumó programas ajenos.

## Seguir con la ventana cerrada

Ejecución 10, una ventana con dos paneles y un programa que escribe dos veces por segundo:

| | Ventana abierta | Ventana cerrada |
|---|---|---|
| Memoria, sin los shells | 154,0 MB | 128,1 MB |
| CPU de un núcleo | 6,2 % | 0,6 % |

La ventana vuelve en 274 ms.

## 200 000 líneas

| | Warp_Alt | Terax 1.0.1 |
|---|---|---|
| Ejecución 6 | 35,5 s | 34,0 s |
| Ejecución 10, rondas 1 y 2 | 23,9 y 24,1 s | 25,3 y 23,9 s |

La consola de Windows tardó 22,7 s en la ejecución 10. La diferencia con Terax
cambia de signo entre ejecuciones, así que no hay una pérdida demostrada.

## Pendiente

- Medir en un PC real.
- Medir cada etapa entre la tecla y la pantalla.
