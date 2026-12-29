#!/bin/bash
# Quita el diseño Tocadiscos y deja Spotify como estaba.
set -u
ESTADO="$HOME/Library/Application Support/Tocadiscos"
REGISTRO="$ESTADO/registro.txt"
di() { printf '%s\n' "$*"; }
fin() { di ""; di "No se pudo: $*"; exit 1; }
corriendo() { pgrep -f "^$APP/Contents/MacOS/Spotify" 2>/dev/null; }
spice() { "$SPICE" -n "$@" >>"$REGISTRO" 2>&1 </dev/null; }

[ "$(uname -s)" = "Darwin" ] || fin "este paquete es solo para Mac."
[ "$(id -u)" -ne 0 ] || fin "no lo ejecutes con sudo."
mkdir -p "$ESTADO"; : >"$REGISTRO"
SPICE="$(command -v spicetify 2>/dev/null)"
for p in "$HOME/.spicetify/spicetify" /opt/homebrew/bin/spicetify /usr/local/bin/spicetify; do [ -n "$SPICE" ] || { [ -x "$p" ] && SPICE="$p"; }; done
APP=""
for a in "$HOME/Applications/Spotify.app" "/Applications/Spotify.app"; do [ -d "$a/Contents/Resources/Apps" ] && { APP="$a"; break; }; done
[ -n "$APP" ] || fin "no encontré Spotify."
if [ -z "$SPICE" ] && [ -f "$APP/Contents/Resources/Apps/xpui.spa" ]; then di "Spotify ya está normal. No hay nada que quitar."; exit 0; fi
[ -n "$SPICE" ] || fin "no encontré Spicetify. Para volver al Spotify normal, instálalo de nuevo desde spotify.com/download."

printf 'Voy a quitar el diseño Tocadiscos. Spotify se cerrará unos segundos. ¿Continuar? (s/n) '
read -r r || r=n
case "$r" in s|S|si|SI|Si|sí|Sí|SÍ) ;; *) di "Cancelado. No se cambió nada."; exit 0;; esac

if [ -n "$(corriendo)" ]; then
  corriendo | xargs kill -TERM 2>/dev/null
  for _ in $(seq 1 30); do [ -z "$(corriendo)" ] && break; sleep 0.5; done
  [ -z "$(corriendo)" ] || fin "Spotify no se cerró. Ciérralo con Cmd + Q y vuelve a intentarlo."
  sleep 1
fi

APPS="$APP/Contents/Resources/Apps"
[ -f "$APPS/xpui.spa" ] || spice restore
[ -f "$APPS/xpui.spa" ] || fin "no pude recuperar el original. Instala Spotify de nuevo desde spotify.com/download; tu música y tus listas no se pierden. Detalles en: $REGISTRO"

[ -f "$ESTADO/native-licenses.html" ] && [ ! -f "$APPS/native-licenses.html" ] && cp "$ESTADO/native-licenses.html" "$APPS/"

# Volver al diseño que hubiera antes, si lo había
ANTES=""; COLOR=""
[ -f "$ESTADO/tema-anterior" ] && { ANTES="$(sed -n 1p "$ESTADO/tema-anterior")"; COLOR="$(sed -n 2p "$ESTADO/tema-anterior")"; }
spice config current_theme "$ANTES" color_scheme "$COLOR"
if [ -n "$ANTES" ]; then spice backup apply; fi

# Borrar solo los archivos de este diseño, por su nombre
INI="$("$SPICE" path -c 2>/dev/null </dev/null | tail -1)"
case "$INI" in /*/config-xpui.ini)
  TEMA="$(dirname "$INI")/Themes/Tocadiscos"
  rm -f "$TEMA/color.ini" "$TEMA/user.css" "$TEMA/theme.js"; rmdir "$TEMA" 2>/dev/null ;;
esac
/usr/bin/osascript -l JavaScript -e 'function run(a){ObjC.import("AppKit");return $.NSWorkspace.sharedWorkspace.setIconForFileOptions($(),a[0],0)}' "$APP" >>"$REGISTRO" 2>&1
rm -f "$ESTADO/tema-anterior"

/usr/bin/open -a "$APP" 2>>"$REGISTRO" || di "Abre Spotify tú mismo para ver el cambio."
di ""
if [ -n "$ANTES" ]; then di "Listo. Volvió el diseño que tenías antes: $ANTES"; else di "Listo. Spotify volvió a la normalidad."; fi
[ -f "$ESTADO/spicetify-nuevo" ] && di "Spicetify sigue en la carpeta oculta .spicetify de tu usuario. Ya no hace nada y puedes borrarla."
exit 0
