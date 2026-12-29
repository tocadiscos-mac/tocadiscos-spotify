# Tocadiscos Spotify

Una skill que convierte la app de Spotify para Mac en un tocadiscos.

| Antes | Después |
| --- | --- |
| ![Spotify normal, con una lista de canciones](imagenes/antes.png) | ![Spotify con el diseño Tocadiscos: un disco grande y la letra al lado](imagenes/despues.png) |

**[Descargar para Mac](../../releases/latest/download/Tocadiscos-para-Mac.zip)**

- El disco gira con la imagen del álbum en el centro.
- Pones pausa y la aguja se levanta.
- La letra va al lado y avanza con la canción.
- Tus listas se ven como vinilos.

Las canciones y portadas de las imágenes son inventadas.

## Instalar

Necesitas Spotify instalado desde [spotify.com/download](https://www.spotify.com/download), abierto al menos una vez y con tu sesión iniciada.

1. Descarga el paquete y descomprímelo.
2. Abre **Terminal** (Cmd + Espacio, escribe Terminal, Enter).
3. Escribe `bash` y un espacio. Todavía no presiones Enter.
4. Arrastra `Instalar.command` a la ventana de Terminal.
5. Presiona Enter, lee lo que va a hacer y contesta `s`.

Si falta un permiso, el instalador te dice cuál. Está explicado en [LEEME.txt](LEEME.txt).

## Usarlo como skill de Claude Code

```bash
git clone https://github.com/tocadiscos-mac/tocadiscos-spotify.git ~/.claude/skills/tocadiscos-spotify
```

Después pídele a Claude: "ponle el diseño Tocadiscos a mi Spotify".

## Quitar

Haz los mismos pasos con `Quitar.command`. Tu música, tus listas y tu cuenta no se tocan.

## Qué debes saber

- Está probado con Spotify 1.3.14 en una Mac con chip de Apple. En otras versiones puede verse distinto. No funciona en Windows ni en celular.
- Cuando Spotify se actualiza, puede volver a verse normal. Ejecuta otra vez el instalador.
- Usa [Spicetify](https://github.com/spicetify/cli), un proyecto independiente.
- No pide contraseñas ni envía datos tuyos.
- Este diseño no es oficial ni está relacionado con Spotify. Modifica la app de escritorio, algo que los términos de Spotify podrían no permitir. Úsalo bajo tu propia decisión.
