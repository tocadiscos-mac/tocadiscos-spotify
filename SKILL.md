---
name: tocadiscos-spotify
description: Instala o quita Tocadiscos, un diseño de tornamesa para la app de Spotify en Mac. Úsala cuando alguien pida personalizar Spotify, ponerle el diseño Tocadiscos, volver a ponerlo tras una actualización o dejar Spotify como estaba.
---

# Tocadiscos Spotify

Cambia el aspecto de Spotify para Mac con Spicetify. Los archivos están en esta misma carpeta.

## Antes de empezar

1. Comprueba que sea una Mac y que Spotify esté instalado desde spotify.com/download, abierto al menos una vez y con la sesión iniciada.
2. Explica a la persona qué va a pasar y espera su sí:
   - se descarga Spicetify de su GitHub oficial, si no lo tiene;
   - se modifica la app de Spotify, algo que sus términos podrían no permitir;
   - Spotify se cierra unos segundos y la música se detiene.

## Instalar

Solo después de su sí, ejecuta esto desde esta carpeta:

```bash
echo s | bash Instalar.command
```

## Quitar

También con su permiso, porque cierra Spotify:

```bash
echo s | bash Quitar.command
```

## Si algo falla

- Lee el mensaje del instalador y cuéntaselo a la persona en palabras sencillas. Los detalles quedan en `~/Library/Application Support/Tocadiscos/registro.txt`.
- Si falta el permiso de Gestión de apps, lo activa la persona en Ajustes del Sistema > Privacidad y seguridad > Gestión de apps. No intentes saltarte ese permiso ni uses `sudo`.
- Si Spotify volvió a verse normal, se actualizó: instala otra vez.
- Está probado con Spotify 1.3.14 en una Mac con chip de Apple. En otras versiones, avisa que puede verse distinto.

No digas que quedó instalado hasta que el instalador termine con "Listo".
