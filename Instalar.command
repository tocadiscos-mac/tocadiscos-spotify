#!/bin/bash
# Instala el diseño Tocadiscos en Spotify para Mac. Se quita con Quitar.command.
set -u
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
VERSION_SPICETIFY="2.46.7"
PROBADO="1.3.14"
ESTADO="$HOME/Library/Application Support/Tocadiscos"
REGISTRO="$ESTADO/registro.txt"

di() { printf '%s\n' "$*"; }
fin() { di ""; di "No se pudo: $*"; exit 1; }
pregunta() { local r; printf '%s (s/n) ' "$1"; read -r r || return 1; case "$r" in s|S|si|SI|Si|sí|Sí|SÍ) return 0;; *) return 1;; esac; }
spice() { "$SPICE" -n "$@" >>"$REGISTRO" 2>&1 </dev/null; }
valor() { "$SPICE" config "$1" 2>/dev/null </dev/null | tail -1; }
corriendo() { pgrep -f "^$APP/Contents/MacOS/Spotify" 2>/dev/null; }
abrir() { /usr/bin/open -a "$APP" 2>>"$REGISTRO" || di "Abre Spotify tú mismo para ver el cambio."; }

[ "$(uname -s)" = "Darwin" ] || fin "este paquete es solo para Mac."
[ "$(id -u)" -ne 0 ] || fin "no lo ejecutes con sudo."
for f in color.ini user.css theme.js; do [ -s "$AQUI/tema/$f" ] || fin "falta el archivo tema/$f. Descomprime otra vez el paquete completo."; done
mkdir -p "$ESTADO" || fin "no pude crear la carpeta $ESTADO"
: >"$REGISTRO"

di "TOCADISCOS: un diseño de tornamesa para Spotify"
di ""

# 1. Buscar Spotify
APP=""
for a in "$HOME/Applications/Spotify.app" "/Applications/Spotify.app"; do [ -d "$a/Contents/Resources/Apps" ] && { APP="$a"; break; }; done
[ -n "$APP" ] || fin "no encontré Spotify. Instálalo desde spotify.com/download y vuelve a intentarlo."
[ -f "$HOME/Library/Application Support/Spotify/prefs" ] || fin "abre Spotify una vez, inicia sesión y vuelve a intentarlo."
V="$(/usr/bin/defaults read "$APP/Contents/Info" CFBundleShortVersionString 2>/dev/null)"
di "Spotify encontrado: versión $V"
case "$V" in "$PROBADO"|"$PROBADO".*) ;; *) di "Aviso: el diseño se probó con la versión $PROBADO. En otra puede verse mal."; di "Si pasa, usa Quitar.command y todo vuelve a la normalidad.";; esac

di ""
di "Voy a hacer esto:"
di "  - Usar Spicetify, un programa gratuito y no oficial que cambia el aspecto de Spotify."
di "  - Guardar una copia para poder regresar al Spotify normal."
di "  - Cerrar Spotify unos segundos y abrirlo con el diseño nuevo."
di "No se piden contraseñas ni se envía información tuya."
di ""
pregunta "¿Continuar?" || { di "Cancelado. No se cambió nada."; exit 0; }

# 2. Permiso para cambiar la app
if ! { touch "$APP/Contents/Resources/.tocadiscos" && rm -f "$APP/Contents/Resources/.tocadiscos"; } 2>>"$REGISTRO"; then
  di ""
  di "Tu Mac no deja que Terminal cambie Spotify. Para permitirlo:"
  di "  1. Abre Ajustes del Sistema > Privacidad y seguridad > Gestión de apps."
  di "  2. Activa Terminal."
  di "  3. Cierra Terminal por completo, ábrela y ejecuta otra vez este instalador."
  fin "falta ese permiso. No se cambió nada."
fi

# 3. Spicetify: el que ya exista, o el oficial con la huella comprobada
SPICE="$(command -v spicetify 2>/dev/null)"
for p in "$HOME/.spicetify/spicetify" /opt/homebrew/bin/spicetify /usr/local/bin/spicetify; do [ -n "$SPICE" ] || { [ -x "$p" ] && SPICE="$p"; }; done
if [ -z "$SPICE" ]; then
  case "$(uname -m)" in
    arm64)  TIPO=arm64; HUELLA=02a1ed41a18d4c858b82edf005ef478610274c9d356be728d6c9ee4a3b6f3838 ;;
    x86_64) TIPO=amd64; HUELLA=8b2556ae0deedbf24f862f5de37a42dc522b5cd87b95a48bc73bed0b90984336 ;;
    *) fin "este tipo de Mac no es compatible." ;;
  esac
  di "Descargando Spicetify $VERSION_SPICETIFY de su sitio oficial..."
  TMP="$(mktemp -d "${TMPDIR:-/tmp}/tocadiscos.XXXXXX")" || fin "no pude crear una carpeta temporal."
  trap 'rm -rf "$TMP"' EXIT
  curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 --max-time 180 -o "$TMP/spicetify.tar.gz" \
    "https://github.com/spicetify/cli/releases/download/v$VERSION_SPICETIFY/spicetify-$VERSION_SPICETIFY-darwin-$TIPO.tar.gz" 2>>"$REGISTRO" || fin "falló la descarga. Revisa tu internet."
  [ "$(shasum -a 256 "$TMP/spicetify.tar.gz" | cut -d' ' -f1)" = "$HUELLA" ] || fin "el archivo descargado no es el esperado. Por seguridad no se usó."
  mkdir -p "$HOME/.spicetify" && tar -xzf "$TMP/spicetify.tar.gz" -C "$HOME/.spicetify" || fin "no pude instalar Spicetify."
  SPICE="$HOME/.spicetify/spicetify"; chmod +x "$SPICE"
  echo si >"$ESTADO/spicetify-nuevo"
fi

# 4. Copiar el diseño y recordar el que había
INI="$("$SPICE" path -c 2>>"$REGISTRO" </dev/null | tail -1)"
case "$INI" in /*/config-xpui.ini) ;; *) fin "Spicetify no respondió como se esperaba. Detalles en: $REGISTRO";; esac
"$SPICE" config >>"$REGISTRO" 2>&1 </dev/null   # la primera vez crea su configuración
ANTES="$(valor current_theme)"; COLOR="$(valor color_scheme)"
[ "$ANTES" = "Tocadiscos" ] || printf '%s\n%s\n' "$ANTES" "$COLOR" >"$ESTADO/tema-anterior"
DESTINO="$(dirname "$INI")/Themes/Tocadiscos"
mkdir -p "$DESTINO" && cp "$AQUI/tema/color.ini" "$AQUI/tema/user.css" "$AQUI/tema/theme.js" "$DESTINO/" || fin "no pude copiar el diseño."

# 5. Cerrar Spotify
if [ -n "$(corriendo)" ]; then
  di "Cerrando Spotify..."
  corriendo | xargs kill -TERM 2>/dev/null
  for _ in $(seq 1 30); do [ -z "$(corriendo)" ] && break; sleep 0.5; done
  [ -z "$(corriendo)" ] || fin "Spotify no se cerró. Ciérralo con Cmd + Q y vuelve a intentarlo."
  sleep 1
fi

# Spicetify quita este archivo de licencias; se guarda para devolverlo al desinstalar
LIC="$APP/Contents/Resources/Apps/native-licenses.html"; [ -f "$LIC" ] && cp "$LIC" "$ESTADO/"

# 6. Aplicar; si falla, dejar Spotify como estaba
di "Poniendo el diseño (puede tardar un minuto)..."
spice config spotify_path "$APP/Contents/Resources" prefs_path "$HOME/Library/Application Support/Spotify/prefs" current_theme Tocadiscos color_scheme oscuro inject_css 1 replace_colors 1 inject_theme_js 1
if [ -f "$APP/Contents/Resources/Apps/xpui.spa" ]; then spice clear; spice backup apply; else spice apply; fi
XPUI="$APP/Contents/Resources/Apps/xpui"
if ! cmp -s "$DESTINO/user.css" "$XPUI/user.css" || ! cmp -s "$DESTINO/theme.js" "$XPUI/extensions/theme.js"; then
  spice restore
  [ -f "$ESTADO/native-licenses.html" ] && [ ! -f "$LIC" ] && cp "$ESTADO/native-licenses.html" "$LIC"
  spice config current_theme "$ANTES" color_scheme "$COLOR"
  abrir
  fin "el diseño no entró en esta versión de Spotify y lo dejé como estaba. Detalles en: $REGISTRO"
fi

# 7. Ícono (si no se puede, no pasa nada)
[ -f "$AQUI/tema/icono.png" ] && /usr/bin/osascript -l JavaScript -e 'function run(a){ObjC.import("AppKit");const i=$.NSImage.alloc.initWithContentsOfFile(a[0]);return $.NSWorkspace.sharedWorkspace.setIconForFileOptions(i,a[1],0)}' "$AQUI/tema/icono.png" "$APP" >>"$REGISTRO" 2>&1

abrir
di ""
di "Listo. Spotify se está abriendo con el diseño nuevo."
di "Si un día Spotify se actualiza y vuelve a verse normal, ejecuta otra vez este instalador."
