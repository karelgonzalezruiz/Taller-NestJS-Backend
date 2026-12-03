# Álbum de Fotos API con NestJS y PostgreSQL

API REST para gestionar fotos y álbumes, con persistencia en PostgreSQL mediante TypeORM, validación de entradas con DTOs, autenticación JWT y permisos por rol. El proyecto está organizado en módulos, controladores, servicios y entidades, y todas las rutas comienzan con `/api`.

## Desarrollo del proyecto

El desarrollo comenzó con la API de fotos: se definieron los datos de cada imagen, la conexión a PostgreSQL y las operaciones para crear, listar, consultar, actualizar y eliminar registros. Con ello, las fotos pasaron a guardarse en la base de datos y a conservarse al reiniciar el servidor. Las comprobaciones de este avance están en [Pruebas del backend](Pruebas%20-%20Taller_NestJS-Backend.pdf).

Después se incorporaron los álbumes y las etiquetas para organizar las fotos. Se estableció la relación de un álbum con muchas fotos y la asociación de muchas fotos con muchas etiquetas. A partir de esas relaciones se añadieron la consulta de fotos de un álbum, el filtro por etiqueta, la búsqueda por título, el rango de calificación, la paginación y el orden de los resultados. Estos cambios se comprobaron en [Pruebas de relaciones](Pruebas%20-%20Taller_NestJS-Backend-Relaciones.pdf).

Sobre esa base se añadieron los DTOs y la validación global para revisar los datos antes de llegar a los servicios. La API ahora rechaza campos desconocidos, títulos vacíos, calificaciones fuera de rango, direcciones de imagen inválidas y parámetros de consulta incorrectos, con mensajes en español. La actualización parcial reutiliza las reglas de creación y conserva los valores que no se envían.

La creación y edición de fotos también se ampliaron para recibir `albumId` y etiquetas como texto. Las etiquetas se normalizan, se reutilizan cuando ya existen y se crean cuando son nuevas, sin duplicarlas. Estas operaciones usan transacciones para revertir sus cambios si ocurre un error.

Luego se completó el CRUD de álbumes con nombres únicos y se incorporó el manejo de errores de PostgreSQL: un nombre duplicado devuelve `409` y una referencia inexistente devuelve `400`. Al eliminar un álbum, sus fotos permanecen con `album: null`. Las validaciones, las operaciones con relaciones y este comportamiento están documentados en [Pruebas de CRUD, validación y errores](Pruebas%20-%20Taller_NestJS-Backend-CRUD.pdf).

Después se incorporaron usuarios, registro, inicio de sesión y consulta del perfil autenticado. Las contraseñas se guardan como hashes bcrypt y el login entrega un JWT con el identificador, correo y rol del usuario. Los guards globales comprueban primero la autenticación y después los permisos: las consultas de fotos son públicas, crear y editar exige sesión, y eliminar requiere el rol `admin`. El seed incorpora un administrador de prueba y las pruebas E2E verifican el flujo completo con PostgreSQL.

El avance más reciente relaciona cada foto con su autor. Al crear una foto, la API la asigna al usuario que inició sesión, tomando su identificador del token. La edición quedó reservada al autor de la foto y a los administradores; cualquier otro usuario recibe `403`. Para obtener el usuario autenticado en los controladores se añadió el decorador `@UsuarioActual()`, y las pruebas E2E comprueban estos permisos con PostgreSQL.

## Tecnologías

- Node.js, NestJS 12 y TypeScript 6.
- PostgreSQL, TypeORM y el controlador `pg`.
- class-validator, class-transformer y @nestjs/mapped-types para validar los DTOs.
- @nestjs/jwt y bcryptjs para tokens y hashes de contraseñas; @nestjs/config para cargar la configuración desde `.env`.
- ES Modules: las importaciones relativas utilizan la extensión `.js`.
- Vitest y Supertest para pruebas; Oxlint y Prettier para revisión y formato.

## Estructura

La organización del código mantiene separados los módulos, los controladores, los servicios, los DTOs y las entidades:

```text
backend/
├── src/
│   ├── albumes/
│   │   ├── dto/                  # CreateAlbumDto y UpdateAlbumDto
│   │   ├── entities/album.entity.ts
│   │   ├── albumes.controller.ts
│   │   ├── albumes.service.ts
│   │   └── albumes.module.ts
│   ├── auth/
│   │   ├── dto/                  # RegistroDto y LoginDto
│   │   ├── auth.controller.ts     # Registro, login y perfil
│   │   ├── auth.service.ts        # Hash bcrypt y firma de JWT
│   │   ├── auth.module.ts         # Configuración de JWT y guards globales
│   │   ├── auth.guard.ts          # Verificación del token Bearer
│   │   ├── roles.guard.ts         # Autorización por rol
│   │   ├── decorators.ts          # @Public(), @Roles() y @UsuarioActual()
│   │   └── *.spec.ts              # Pruebas de autenticación, roles y rutas
│   ├── fotos/
│   │   ├── dto/                  # CreateFotoDto, UpdateFotoDto y QueryFotosDto
│   │   ├── entities/
│   │   │   ├── foto.entity.ts
│   │   │   └── etiqueta.entity.ts
│   │   ├── fotos.controller.ts
│   │   ├── fotos.controller.spec.ts # Permisos de las rutas de fotos y autor del token
│   │   ├── fotos.service.ts
│   │   └── fotos.module.ts
│   ├── usuarios/
│   │   ├── entities/usuario.entity.ts
│   │   ├── usuarios.service.ts
│   │   ├── usuarios.module.ts
│   │   └── seed-admin.ts          # Administrador de prueba con bcrypt
│   ├── common/typeorm-exception.filter.ts
│   ├── configure-app.ts           # Prefijo, validación global y filtro de errores
│   ├── app.controller.ts          # Controlador de ejemplo para la prueba unitaria
│   ├── app.controller.spec.ts
│   ├── app.service.ts
│   ├── app.module.ts              # Conexión a PostgreSQL y módulos de la API
│   ├── main.ts                    # Prefijo /api e inicio del servidor
│   └── seed.ts                    # Datos de ejemplo y administrador
├── test/app.e2e-spec.ts
├── test/auth.e2e-spec.ts           # Flujo real de autenticación, permisos y autoría
├── test/metadata-plugin.ts        # Metadatos de decoradores para Vitest
├── api.http                      # Peticiones para REST Client
├── auth.http                     # Registro, login, perfil y permisos de fotos
├── .env.example                  # Plantilla de configuración sin secretos reales
├── vitest.config.ts
├── vitest.config.e2e.ts
├── .gitattributes
├── .oxlintrc.json
├── .prettierrc
└── package.json
```

## Modelo de datos

La entidad `Foto` contiene `id`, `titulo`, `descripcion`, `calificacion`, `ruta`, `fotografo`, `creadoEn` y `actualizadoEn`, además de las relaciones `album`, `etiquetas` y `autor`. La descripción y el fotógrafo son opcionales. La base conserva el valor predeterminado `0` para la calificación, pero el DTO de creación exige enviarla entre `0` y `5`.

La entidad `Usuario` contiene `id`, `nombre` de hasta 80 caracteres, `email` único, `password`, `rol`, `createdAt` y la colección `fotos`. Los roles disponibles son `usuario` y `admin`; el registro asigna `usuario` de forma predeterminada. La contraseña usa un hash bcrypt con factor de costo `10`, se excluye de las consultas habituales mediante `select: false` y no se devuelve al registrar un usuario ni al consultar su perfil.

### Relaciones

- **Álbum y fotos (1:N):** un `Album` tiene `id`, `nombre` único y la colección `fotos`. Cada foto puede pertenecer a un álbum o tener la relación en `null`. Al eliminar un álbum, sus fotos se conservan y la relación queda en `null`.
- **Fotos y etiquetas (N:M):** una `Etiqueta` tiene `id`, `texto` único y su colección `fotos`. Una foto puede tener varias etiquetas y una etiqueta puede estar asociada a varias fotos. La tabla intermedia `foto_etiquetas` registra estas asociaciones usando las columnas `fotoId` y `etiqueta_id`.
- **Usuario y fotos (1:N):** cada foto guarda a su autor en la columna `autorId` y un usuario puede ser autor de muchas fotos. El autor se asigna al crear la foto con el usuario del token. Al eliminar un usuario, sus fotos se conservan con `autor: null`.

El listado y la consulta individual de fotos cargan el álbum, las etiquetas y el autor. Como estas consultas son públicas, del autor solo se devuelven `id` y `nombre`; el correo no se muestra. La consulta de fotos de un álbum devuelve el objeto del álbum con su colección `fotos`.

## Rutas de la API

| Método | Ruta | Descripción | Acceso | Respuestas |
| --- | --- | --- | --- | --- |
| `POST` | `/api/auth/registro` | Registra un usuario sin devolver la contraseña | Público | `201`, `400`, `409` |
| `POST` | `/api/auth/login` | Valida credenciales y devuelve `access_token` | Público | `200`, `400`, `401` |
| `GET` | `/api/auth/perfil` | Consulta los datos del usuario autenticado | Sesión | `200`, `401` |
| `GET` | `/api/fotos` | Lista fotos con filtros y paginación | Público | `200`, `400` |
| `GET` | `/api/fotos/:id` | Consulta una foto con su álbum, etiquetas y autor | Público | `200`, `400`, `404` |
| `POST` | `/api/fotos` | Crea una foto con álbum y etiquetas opcionales; el autor es el usuario del token | Sesión | `201`, `400`, `401` |
| `PATCH` | `/api/fotos/:id` | Actualiza los campos enviados | Autor o `admin` | `200`, `400`, `401`, `403`, `404` |
| `DELETE` | `/api/fotos/:id` | Elimina una foto, sin cuerpo de respuesta | `admin` | `204`, `400`, `401`, `403`, `404` |
| `GET` | `/api/albumes` | Lista los álbumes ordenados por `id` | Público | `200` |
| `GET` | `/api/albumes/:id` | Consulta un álbum | Público | `200`, `400`, `404` |
| `GET` | `/api/albumes/:id/fotos` | Consulta un álbum con sus fotos | Público | `200`, `400`, `404` |
| `POST` | `/api/albumes` | Crea un álbum con nombre único | Público | `201`, `400`, `409` |
| `PATCH` | `/api/albumes/:id` | Actualiza el nombre de un álbum | Público | `200`, `400`, `404`, `409` |
| `DELETE` | `/api/albumes/:id` | Elimina un álbum y conserva sus fotos, sin cuerpo de respuesta | Público | `204`, `400`, `404` |

El controlador de álbumes tiene `@Public()` a nivel de clase, por lo que todas sus rutas mantienen el acceso público.

Los identificadores de ruta pasan por `ParseIntPipe`: un valor como `abc` devuelve `400`. Si la foto o el álbum solicitado no existe, la API devuelve `404`.

### Autenticación y roles

`AuthModule` registra `AuthGuard` y `RolesGuard` como `APP_GUARD`, en ese orden. `@Public()` permite omitir la verificación del token y `@Roles(Rol.ADMIN)` restringe una ruta a administradores. Las rutas protegidas reciben el JWT en la cabecera:

```http
Authorization: Bearer <access_token>
```

`AuthGuard` verifica la firma y la expiración, y guarda el payload en `request.usuario`. Este contiene `sub` (id del usuario), `email`, `rol`, `iat` y `exp`. La consulta del perfil usa `sub` para buscar al usuario en la base de datos. `RolesGuard` consulta el rol del payload para decidir si permite la operación.

El decorador `@UsuarioActual()`, creado con `createParamDecorator`, entrega ese payload como parámetro de los métodos del controlador, sin repetir `request.usuario`. Lo usan la consulta del perfil y las rutas para crear y editar fotos. Al crear, el servicio asigna `autor: { id: usuario.sub }`. Al editar, compara el autor de la foto con `sub` y, si el usuario no es el autor ni tiene el rol `admin`, lanza `ForbiddenException` antes de aplicar cambios.

La ausencia del token produce `401` con `Token no proporcionado`; un token inválido o expirado produce `401` con `Token inválido o expirado`. El login con credenciales incorrectas devuelve `401` con `Credenciales incorrectas`. Si el token es válido pero el rol no alcanza, la respuesta es `403` con `No tienes permiso para esta acción`. Editar una foto ajena sin ser administrador devuelve `403` con `Solo el autor de la foto o un administrador puede editarla`.

### Validación de los cuerpos

`CreateFotoDto`, `UpdateFotoDto`, `CreateAlbumDto`, `UpdateAlbumDto`, `RegistroDto` y `LoginDto` definen los datos aceptados. El `ValidationPipe` global transforma las consultas, valida las reglas y rechaza campos desconocidos con `400`. Los mensajes de validación se devuelven como una lista; las reglas de fotos y álbumes tienen mensajes en español.

- Para crear una foto se necesitan `titulo` no vacío de hasta 100 caracteres, `calificacion` numérica entre `0` y `5` y `ruta` con una URL válida `http` o `https`.
- `descripcion` y `fotografo` son opcionales. `albumId` debe ser un entero positivo que corresponda a un álbum existente; se puede omitir o enviar `null` para una foto sin álbum. El autor no se envía en el cuerpo: `autor` o `autorId` se rechazan como campos no permitidos.
- `etiquetas` recibe un arreglo de textos no vacíos de hasta 30 caracteres. Se recortan los espacios, se convierten a minúsculas y se eliminan los duplicados. Las etiquetas existentes se reutilizan y las nuevas se crean.
- En `PATCH`, `PartialType` permite omitir campos sin modificar los valores guardados. Si se envían etiquetas, reemplazan las asociaciones anteriores; `[]` las vacía. `albumId: null` quita el álbum, y `null` permite vaciar la descripción o el fotógrafo. Título, calificación, ruta y etiquetas no aceptan `null`.
- Para un álbum se requiere un nombre no vacío de hasta 80 caracteres. Se recortan sus espacios y la base impide repetirlo, tanto al crear como al editar.
- Para registrar un usuario se necesitan `nombre` no vacío de hasta 80 caracteres, `email` válido y `password` de texto no vacío. El login requiere `email` y `password`; enviar un `rol` en el registro se rechaza como campo no permitido. Repetir un correo registrado devuelve `409`.

La creación y edición de fotos usan transacciones: un error de referencia revierte también las etiquetas creadas durante esa petición. El filtro de PostgreSQL responde `400` si el álbum no existe y `409` si se repite un nombre de álbum.

### Filtros del listado de fotos

| Parámetro | Valor predeterminado | Comportamiento |
| --- | --- | --- |
| `min` | `0` | Calificación mínima incluida, entre `0` y `5` |
| `max` | `5` | Calificación máxima incluida, entre `0` y `5` |
| `q` | Sin filtro | Busca una coincidencia parcial en el título, sin distinguir mayúsculas y minúsculas |
| `page` | `1` | Página solicitada, entero mayor que cero |
| `limit` | `10` | Cantidad de fotos por página, entero entre `1` y `50` |
| `etiqueta` | Sin filtro | Filtra por el texto exacto de una etiqueta |
| `orden` | Por `id` ascendente | Acepta `asc` o `desc` para ordenar por calificación, con desempate por `id` ascendente |

Los filtros se pueden combinar. Se eliminan los espacios al inicio y al final de `q` y `etiqueta`; si quedan vacíos, no se aplican. Un rango con `min > max`, calificaciones fuera de `0` a `5`, una página menor que uno, un límite fuera de `1` a `50`, un valor numérico inválido, un campo desconocido o un `orden` distinto de `asc` y `desc` devuelve `400`.

Ejemplo:

```text
GET /api/fotos?min=3&max=5&q=Foto&page=1&limit=5&etiqueta=playa&orden=desc
```

El listado ya no devuelve un arreglo directamente. Su estructura es:

```json
{
  "data": [
    {
      "id": 1,
      "titulo": "Foto 1",
      "descripcion": null,
      "calificacion": 4.3,
      "ruta": "https://picsum.photos/id/10/600/400",
      "fotografo": null,
      "creadoEn": "2026-11-25T05:00:00.000Z",
      "actualizadoEn": "2026-11-25T05:00:00.000Z",
      "album": { "id": 1, "nombre": "Viajes" },
      "etiquetas": [{ "id": 1, "texto": "playa" }]
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 5
}
```

`total` es la cantidad de fotos que cumplen los filtros antes de aplicar la paginación.

## Ejecución

1. Instalar Node.js, npm y PostgreSQL, y crear la base de datos:

   ```sql
   CREATE DATABASE album;
   ```

2. Revisar la conexión en `src/app.module.ts`. Actualmente usa `localhost`, puerto `5432`, usuario `postgres` y base de datos `album`. Ajustar el usuario y la contraseña según la instalación local. La conexión está definida directamente en ese archivo; no se carga desde `.env`.

3. Instalar las dependencias:

   ```bash
   npm ci
   ```

4. Crear `.env` a partir de `.env.example` y reemplazar el valor de `JWT_SECRET` por una clave propia antes de iniciar:

   ```powershell
   Copy-Item .env.example .env
   ```

   | Variable | Uso |
   | --- | --- |
   | `JWT_SECRET` | Clave para firmar y verificar tokens; es obligatoria |
   | `JWT_EXPIRES_IN` | Duración de los tokens; usa `1h` si se omite |
   | `PORT` | Puerto HTTP; usa `3000` si se omite |

   `ConfigModule` carga estas variables desde `.env`. La conexión a PostgreSQL sigue definida en `src/app.module.ts`. El archivo `.env` está excluido de Git.

5. Iniciar el servidor:

   ```bash
   npm run start:dev
   ```

La API queda disponible en `http://localhost:3000/api/fotos` y `http://localhost:3000/api/albumes`. El puerto se puede cambiar mediante `PORT`. La raíz `/` responde `404`.

`autoLoadEntities: true` registra las entidades declaradas por los módulos. `synchronize: true` crea o ajusta las tablas al iniciar: esta configuración es para desarrollo, ya que puede modificar o eliminar datos. Las fotos, álbumes y relaciones se conservan al reiniciar el servidor.

### Datos de ejemplo

El proyecto incluye una carga de datos de ejemplo que se ejecuta con:

```bash
npm run seed
```

El script reinicia las tablas `foto_etiquetas`, `fotos`, `etiquetas` y `albumes`, incluidos sus identificadores. Después crea:

- 3 álbumes: Viajes, Guayaquil y Naturaleza.
- 6 etiquetas: playa, ciudad, noche, cielo, montaña y río.
- 20 fotos con calificación aleatoria entre `0` y `5`, imagen de Picsum, un álbum, una o dos etiquetas distintas y el administrador como autor.
- Un administrador de prueba con correo `admin@album.com`, contraseña `Admin12345` y rol `admin`. La contraseña se guarda con bcrypt. Si el correo ya existe, el seed actualiza esa cuenta sin duplicarla; los demás usuarios se conservan.

**Este comando elimina los datos existentes y debe usarse únicamente para reiniciar los datos de prueba.**

## Pruebas

### Peticiones HTTP

Abre los archivos `.http` locales en VS Code con la extensión REST Client y ejecuta cada petición con **Send Request**, manteniendo el servidor iniciado.

El archivo [auth.http](auth.http) comprueba el flujo de autenticación y permisos en orden. Usa respuestas con nombre para reutilizar el correo registrado, los tokens y el identificador de una foto creada para la prueba:

| Comprobación | Resultado esperado |
| --- | --- |
| Crear foto sin token | `401` |
| Registrar un usuario | `201`, sin contraseña en la respuesta |
| Registrar el mismo correo | `409` |
| Iniciar sesión | `200` con `access_token` |
| Consultar el perfil y crear una foto con sesión | `200` y `201`, con el usuario como autor |
| Editar la foto propia | `200` |
| Registrar e iniciar sesión con otro usuario | `201` y `200` |
| Editar la foto ajena con el otro usuario | `403` |
| Enviar `autor` en el cuerpo al crear | `400` |
| Eliminar la foto con el token del primer usuario | `403` |
| Iniciar sesión como administrador y editar la foto ajena | `200` y `200`, con el mismo autor |
| Eliminar esa foto como administrador | `204` sin cuerpo |
| Consultar la foto eliminada | `404` |

El administrador debe estar creado con el seed para las peticiones manuales. El archivo elimina únicamente la foto creada por la propia prueba.

El archivo [api.http](api.http) conserva las comprobaciones de validaciones, relaciones, filtros y CRUD de álbumes. Incluye un login de administrador para enviar el token en las operaciones protegidas de fotos. Sus peticiones también se ejecutan en orden.

### Consultas desde PowerShell

Con el servidor y PostgreSQL en ejecución, también se pueden realizar las consultas desde PowerShell:

```powershell
# Listado de fotos con su álbum y sus etiquetas
curl.exe http://localhost:3000/api/fotos

# Filtro por calificación y paginación
curl.exe "http://localhost:3000/api/fotos?min=3&max=5&page=1&limit=3"

# Búsqueda parcial por título
curl.exe "http://localhost:3000/api/fotos?q=Foto%201"

# Filtro por etiqueta y orden por calificación
curl.exe "http://localhost:3000/api/fotos?etiqueta=playa"
curl.exe "http://localhost:3000/api/fotos?orden=asc"
curl.exe "http://localhost:3000/api/fotos?orden=desc"

# Álbumes y sus fotos
curl.exe http://localhost:3000/api/albumes
curl.exe http://localhost:3000/api/albumes/1/fotos

# Combinar filtros, paginación y orden
curl.exe "http://localhost:3000/api/fotos?min=3&max=5&page=1&limit=5&etiqueta=playa&orden=desc"

# Ejemplos de errores 400 y 404
curl.exe -i "http://localhost:3000/api/fotos?min=abc"
curl.exe -i "http://localhost:3000/api/fotos?min=5&max=2"
curl.exe -i http://localhost:3000/api/fotos/abc
curl.exe -i http://localhost:3000/api/fotos/999999
```

El listado de fotos permite comprobar la carga de álbumes y etiquetas, los filtros y la paginación. La consulta `/api/albumes/1/fotos` devuelve el álbum con su colección de fotos. Los valores numéricos inválidos producen un error `400`, y una foto inexistente devuelve `404`.

Los resultados dependen de los datos existentes. El seed asigna calificaciones, álbumes y etiquetas aleatoriamente, por lo que los registros y los totales pueden variar entre cargas.

### Crear, actualizar y eliminar fotos

Para comprobar la creación, actualización y eliminación de fotos, inicia sesión con el administrador del seed y utiliza el identificador devuelto por la API:

```powershell
# Iniciar sesión como administrador para poder eliminar la foto al terminar
$credenciales = @{ email = 'admin@album.com'; password = 'Admin12345' } | ConvertTo-Json
$sesion = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/auth/login -ContentType 'application/json' -Body $credenciales
$headers = @{ Authorization = "Bearer $($sesion.access_token)" }

# Crear una foto
$foto = @{ titulo = 'Cerro'; calificacion = 4.5; ruta = 'https://picsum.photos/id/200/600/400' } | ConvertTo-Json
$creada = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/fotos -Headers $headers -ContentType 'application/json' -Body $foto

# Actualizar y eliminar únicamente la foto que se acaba de crear
Invoke-RestMethod -Method Patch -Uri "http://localhost:3000/api/fotos/$($creada.id)" -Headers $headers -ContentType 'application/json' -Body '{"calificacion":2}'
Invoke-RestMethod -Method Delete -Uri "http://localhost:3000/api/fotos/$($creada.id)" -Headers $headers
```

### Crear, actualizar y eliminar álbumes

Los álbumes aceptan un nombre único. Este ejemplo crea un álbum de prueba y utiliza el identificador devuelto para editarlo y eliminarlo:

```powershell
$datosAlbum = @{ nombre = 'Recuerdos ' + (Get-Date -Format 'yyyyMMddHHmmss') } | ConvertTo-Json
$album = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/albumes -ContentType 'application/json' -Body $datosAlbum

# Consultar y actualizar el álbum creado
Invoke-RestMethod -Uri "http://localhost:3000/api/albumes/$($album.id)"
$cambioAlbum = @{ nombre = $album.nombre + ' editado' } | ConvertTo-Json
Invoke-RestMethod -Method Patch -Uri "http://localhost:3000/api/albumes/$($album.id)" -ContentType 'application/json' -Body $cambioAlbum

# Eliminar únicamente el álbum de prueba
Invoke-RestMethod -Method Delete -Uri "http://localhost:3000/api/albumes/$($album.id)"
```

Repetir un nombre al crear o editar devuelve `409`. Eliminar un álbum devuelve `204`, conserva sus fotos y deja `album: null` en ellas.

### Pruebas automatizadas

| Comando | Uso |
| --- | --- |
| `npm test` | Ejecuta las pruebas unitarias y de integración HTTP con servicios o repositorios simulados |
| `npm run test:watch` | Ejecuta las pruebas en modo observación |
| `npm run test:cov` | Ejecuta las pruebas con cobertura |
| `npm run test:e2e` | Ejecuta las pruebas de extremo a extremo con PostgreSQL |
| `npm run test:e2e -- auth` | Ejecuta únicamente el seed de administrador y el flujo E2E de autenticación y roles |

Las pruebas de `src` comprueban el controlador de ejemplo, el filtro de errores, los servicios de autenticación, los guards globales, el decorador `@UsuarioActual()` y los permisos de las rutas reales de autenticación y fotos, incluido el uso del `sub` del token como autor. Cubren hashes bcrypt, JWT válidos, inválidos y expirados, prioridad de los metadatos y respuestas `401` y `403`.

Las E2E de `test/app.e2e-spec.ts` verifican validaciones, CRUD de fotos y álbumes, etiquetas, transacciones y regresiones de filtros, orden y paginación. Las de `test/auth.e2e-spec.ts` usan los módulos reales de autenticación y fotos con PostgreSQL: comprueban el seed de administrador sin duplicados, registro, correo duplicado, login, perfil sin contraseña, eliminación según el rol, autor asignado al crear y edición permitida solo al autor o a un administrador. Como `test/app.e2e-spec.ts` no carga `AuthModule`, simula la sesión de un administrador para probar el CRUD.

Las E2E usan un esquema temporal con un identificador único que se elimina al terminar; no usan las tablas de desarrollo. Por defecto se conectan a la misma instalación local de PostgreSQL. Se puede elegir otra conexión con `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER`, `TEST_DB_PASSWORD` y `TEST_DB_NAME`. El usuario de pruebas debe poder crear y eliminar su esquema temporal.

## Compilación y formato

| Comando | Uso |
| --- | --- |
| `npm run build` | Compila el proyecto |
| `npm run lint` | Revisa el código con Oxlint y análisis de tipos |
| `npm run format` | Aplica Prettier a `src` y `test` |

## Autor

Proyecto desarrollado como práctica de Node.js, NestJS y PostgreSQL.
