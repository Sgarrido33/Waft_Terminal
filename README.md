# Warp_Alt

Terminal ligera para Windows, pensada para trabajar con agentes de código como Claude Code y Codex. No tiene IA propia, ni cuenta, ni telemetría, ni funciones de pago.

## Qué trae

- Pestañas, paneles divididos y espacios de trabajo por carpeta.
- Bloques: cada comando y su salida quedan agrupados, y se pueden copiar, buscar y repetir.
- Carpeta actual siempre a la vista, para moverse sin escribir `cd`.
- Historial con búsqueda, temas y atajos configurables.
- Lista de agentes abiertos, con su estado, y avisos cuando uno termina o te necesita.
- PowerShell por defecto, con opción de cmd, Git Bash y WSL.

## Descargar

Cada compilación deja el instalador en la pestaña **Actions** del repositorio, en el artefacto `Warp_Alt-windows`. El instalador no está firmado, así que Windows puede mostrar un aviso la primera vez.

## Desarrollo

Hace falta Node 24, pnpm, Rust y las herramientas de C++ de Visual Studio.

```sh
pnpm install
python scripts/provision-native-vt.py   # descarga y verifica Ghostty y Zig
pnpm tauri dev
```

Pruebas: `pnpm check-types`, `pnpm lint`, `pnpm test` y, dentro de `src-tauri`, `cargo test`.

## Origen y licencia

Warp_Alt parte de [Terax](https://github.com/crynta/terax-ai) 1.0.1, con licencia Apache 2.0. Los cambios están en [NOTICE](NOTICE) y la licencia en [LICENSE](LICENSE). No tiene relación con Warp, Terax ni Crynta.
