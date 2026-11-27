# CaféTrazable

Aplicación web para una asociación de caficultores de Timaná (Huila): registra las compras de café, liquida cada entrega según el peso, la humedad y el factor de rendimiento, abona automáticamente a los créditos de insumos, conforma lotes de venta y permite rastrear cada lote hasta las fincas de origen. Los asociados consultan sus entregas, pagos y saldos desde el celular.

Proyecto de la asignatura **Electiva: Desarrollo de Aplicaciones Web** (Corporación Universitaria Iberoamericana), Actividad 4. Las capturas de pantalla de la aplicación están en [`docs/capturas/`](docs/capturas/).

![Recepción de café con la liquidación calculada en línea](docs/capturas/03_recepcion.jpg)

## Funcionalidades

| Rol | Puede |
|---|---|
| **Recepción** | Buscar asociados, registrar entregas con vista previa de la liquidación, pagar, conformar lotes, consultar la trazabilidad y el resumen de compras |
| **Administración** | Todo lo anterior, más publicar el precio del día, registrar créditos de insumos, anular liquidaciones (con motivo) y registrar la venta de lotes |
| **Asociado** | Consultar solo su propia información: entregas, liquidaciones, fincas y saldo de créditos |

## Arquitectura

```
React 19 + React Router 7 + Axios  ──HTTP/JSON──▶  API REST Node.js 22 + Express 5  ──SQL──▶  PostgreSQL 16
   (SPA, carga diferida de páginas)                   (JWT, Zod, Helmet, Swagger UI)          (restricciones, disparador, vista)
```

- `backend/`: API REST. Reglas de negocio puras en `src/domain/liquidacion.js`; rutas por recurso en `src/modules/`; migraciones SQL en `src/db/migrations/`; especificación OpenAPI en `src/docs/openapi.yaml`.
- `frontend/`: aplicación React creada con Vite. Estado de sesión con Context API + `useReducer`; peticiones con Axios e interceptores; rutas protegidas por rol.
- En producción, Express sirve también el frontend compilado: un solo servicio que desplegar.

## Ejecución rápida con Docker

```bash
docker compose up --build
```

- Aplicación: <http://localhost:3000>
- Documentación interactiva de la API (Swagger UI): <http://localhost:3000/api/docs>

### Usuarios de demostración (datos ficticios)

| Rol | Correo | Contraseña |
|---|---|---|
| Administración | admin@cafetrazable.co | Admin*2027 |
| Recepción | recepcion@cafetrazable.co | Recepcion*2027 |
| Asociado | maria@cafetrazable.co | Asociada*2027 |

## Ejecución en modo desarrollo

Requisitos: Node.js 20.12 o superior y PostgreSQL 14 o superior.

```bash
# 1. Base de datos
createdb cafetrazable

# 2. API (puerto 3000)
cd backend
cp .env.example .env        # ajuste DATABASE_URL si es necesario
npm install
npm run migrate && npm run seed
npm run dev

# 3. Frontend (puerto 5173, redirige /api al puerto 3000)
cd ../frontend
npm install
npm run dev
```

## Pruebas

```bash
cd backend && npm test      # 24 pruebas: reglas de liquidación + API contra PostgreSQL (base cafetrazable_test)
cd frontend && npm test     # pruebas del reductor de sesión y de los formatos
```

Las pruebas de integración usan la base indicada en `DATABASE_URL_TEST` (por defecto `cafetrazable_test`) y la reinician en cada ejecución.

## Endpoints principales

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/auth/login` | Inicia sesión y devuelve un token JWT |
| POST | `/api/auth/logout` | Cierra la sesión y revoca el token en el servidor |
| GET | `/api/asociados` | Lista paginada con búsqueda |
| POST | `/api/asociados` | Registra un asociado (exige autorización de datos) |
| POST | `/api/asociados/:id/fincas` | Registra una finca con su ubicación |
| GET | `/api/precios/hoy` | Precio vigente por carga de 125 kg |
| POST | `/api/entregas/simular` | Calcula la liquidación sin guardarla |
| POST | `/api/entregas` | Registra y liquida una entrega (transacción con abonos a créditos) |
| POST | `/api/entregas/:id/pago` | Registra el pago |
| POST | `/api/entregas/:id/anular` | Anula una liquidación y revierte los abonos |
| POST | `/api/lotes` | Conforma un lote de venta |
| GET | `/api/lotes/:id/trazabilidad` | Lote → entregas → fincas → asociados |
| GET | `/api/portal/resumen` | Información del asociado autenticado |
| GET | `/api/reportes/resumen` | Totales y compras por semana |

La especificación completa está en Swagger UI (`/api/docs`) y en `/api/openapi.json`.

## Reglas de liquidación

- Precio por kilo = (precio por carga ÷ 125) × (factor base ÷ factor de rendimiento): un factor menor indica mejor calidad y paga más.
- Si la humedad supera el 12 %, el peso se corrige: kilos × (100 − humedad) ÷ 88. El café con más de 20 % de humedad no se recibe.
- El abono a créditos no supera el 30 % del valor bruto (configurable con `CREDIT_DISCOUNT_PCT`) y se aplica primero al crédito más antiguo.
- Una liquidación emitida no se puede modificar (lo impide un disparador de PostgreSQL); solo puede anularse dejando registro.

## Seguridad

- Contraseñas con bcrypt; sesión con JWT firmado (HS256), expiración de 8 horas y revocación en el servidor al cerrar sesión.
- Autorización por rol y por objeto: el portal toma el asociado del token, nunca de un parámetro.
- Límite de 10 intentos fallidos de inicio de sesión cada 15 minutos por IP y límite general de 100 peticiones por minuto; mismo mensaje para correo o contraseña incorrectos.
- La cabecera `X-Forwarded-For` solo se acepta si `TRUST_PROXY` está definido (despliegue detrás de un proxy inverso); así no se puede falsificar la IP para evadir los límites.
- Validación de todas las entradas con Zod y consultas SQL siempre parametrizadas.
- Cabeceras de seguridad con Helmet, CORS restringido, tamaño máximo de solicitud y errores sin detalles internos.
- Registro de auditoría de liquidaciones, pagos, anulaciones y lotes.

## Despliegue

La imagen del `Dockerfile` contiene la API y el frontend compilado. Para publicarla en un servicio en la nube (por ejemplo, Render, Railway o Fly.io):

1. Crear una base de datos PostgreSQL administrada y copiar su URL de conexión.
2. Crear un servicio web a partir de este repositorio con el `Dockerfile`.
3. Definir las variables `DATABASE_URL`, `JWT_SECRET` (aleatoria, de 32 caracteres o más), `MIGRATE_ON_START=true`, `CORS_ORIGINS` con el dominio del servicio, `TRUST_PROXY=1` (el proveedor pone un proxy delante) y, si no se quiere publicar la documentación, `API_DOCS=false`.
4. Verificar `https://<dominio>/api/salud` y entrar a la aplicación.

## Licencia

MIT. Los datos incluidos son ficticios y solo sirven para demostración.
