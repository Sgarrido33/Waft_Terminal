# Waft

Terminal ligera para Windows, pensada para trabajar con agentes de código como Claude Code y Codex. No tiene IA propia, ni cuenta, ni telemetría, ni funciones de pago.

## Qué trae

- Pestañas, paneles divididos y espacios de trabajo por carpeta.
- Bloques: cada comando y su salida quedan agrupados, y se pueden copiar, buscar y repetir.
- Carpeta actual siempre a la vista, para moverse sin escribir `cd`.
- Historial con búsqueda, temas y atajos configurables.
- Lista de agentes abiertos, con su estado, y avisos cuando uno termina o te necesita.
- Los agentes siguen trabajando al cerrar la ventana, y el equipo no se suspende mientras tanto. Un botón pasa la sesión de Claude Code al celular con Remote Control.
- Servidores SSH, propios o de `~/.ssh/config`, a un clic.
- Comandos guardados, con partes que se rellenan al usarlos.
- Escribir en varios paneles a la vez.
- Ventana con esquinas redondas o rectas, a elegir en Ajustes.
- PowerShell por defecto, con opción de cmd, Git Bash y WSL.

## Comparación

Según la documentación oficial de cada programa, en diciembre de 2026. «—» significa que no lo encontramos en ella, no que no lo tenga.

| | Waft | Warp | Windows Terminal | WezTerm | Tabby | Wave | Terax |
|---|---|---|---|---|---|---|---|
| Sistemas | Windows | Windows, macOS, Linux | Windows | Windows, macOS, Linux, BSD | Windows, macOS, Linux | Windows, macOS, Linux | Windows, macOS, Linux |
| Licencia | Apache 2.0 | AGPL 3.0 y MIT | MIT | MIT | MIT | Apache 2.0 | Apache 2.0 |
| Planes de pago | No | Sí, y uno gratis | — | — | — | — | — |
| Cuenta | No hay | Opcional | — | — | — | No hace falta | No hace falta |
| Telemetría | No | Sí, se puede apagar | — | No | — | Sí, se puede apagar | No |
| IA propia | No | Sí | — | — | — | Sí | Sí, con tu clave o un modelo local |
| Paneles divididos | Sí | Sí | Sí | Sí | Sí | Sí | Sí |
| Salida agrupada por comando | Bloques | Bloques | Marcas, con integración del shell | Zonas, con integración del shell | — | Bloques | Bloques |
| Servidores de `~/.ssh/config` | Sí | — | — | Sí | Gestor SSH propio | Sí | — |
| Escribir en varios paneles | Sí | — | Sí | — | — | — | — |
| Lista de agentes con su estado | Sí | — | — | — | — | — | Sí |
| Los programas siguen al cerrar la ventana | Sí, opcional | — | — | — | — | Solo en sesiones SSH duraderas | — |

Waft tiene sentido si usas Windows, trabajas con agentes como Claude Code o Codex y no quieres IA, cuenta ni telemetría en la propia terminal. Si necesitas macOS o Linux, o una IA integrada, otra de la tabla te sirve mejor.

### Tamaño y memoria

Frente a [T3 Code](https://github.com/pingdotgg/t3code), una app para usar agentes de código, medidos en la misma máquina virtual con Windows y sin tarjeta gráfica, con versiones de Waft anteriores a la 1.0.0:

| | Waft | T3 Code 0.1.17 |
|---|---|---|
| Instalador | 9,3 MB | 438 MB |
| Instalado | 27 MB | 989 MB |
| Memoria | unos 140 MB | unos 400 MB |
| De la tecla a la letra en pantalla | 41,5 ms | 45,7 ms, con un terminal más bajo |

Waft usa WebView2, que ya viene con Windows 11 y no cuenta en su tamaño. No hemos medido los programas de la primera tabla, salvo Terax. El método y el resto de cifras están en [docs/performance/windows.md](docs/performance/windows.md).

Fuentes: [Warp](https://docs.warp.dev), [Windows Terminal](https://learn.microsoft.com/windows/terminal/), [WezTerm](https://wezterm.org), [Tabby](https://github.com/Eugeny/tabby), [Wave](https://docs.waveterm.dev), [Terax](https://github.com/crynta/terax-ai).

## Descargar

Cada compilación deja el instalador en la pestaña **Actions** del repositorio, en el artefacto `Waft-windows`. El instalador no está firmado, así que Windows puede mostrar un aviso la primera vez.

Con Git 2.41 o posterior se pueden comparar los cambios de cada turno de un agente. Con uno anterior, el resto de la revisión de cambios funciona igual.

## Desarrollo

Hace falta Node 24, pnpm, Rust y las herramientas de C++ de Visual Studio.

```sh
pnpm install
python scripts/provision-native-vt.py   # descarga y verifica Ghostty, Zig y la consola de Microsoft
pnpm tauri dev
```

Pruebas: `pnpm check-types`, `pnpm lint`, `pnpm test` y, dentro de `src-tauri`, `cargo test`.

## Origen y licencia

Waft, que antes se llamaba Warp_Alt, parte de [Terax](https://github.com/crynta/terax-ai) 1.0.1, con licencia Apache 2.0. Los cambios están en [NOTICE](NOTICE) y la licencia en [LICENSE](LICENSE). No tiene relación con Warp, Terax ni Crynta.
