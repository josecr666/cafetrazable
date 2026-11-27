-- CaféTrazable: esquema inicial de la base de datos (PostgreSQL 14+)
-- Las reglas de negocio críticas se aseguran también en la base de datos (restricciones CHECK,
-- claves foráneas y un disparador que impide modificar los valores de una liquidación emitida).

CREATE TABLE asociados (
  id                 SERIAL PRIMARY KEY,
  documento          VARCHAR(20)  NOT NULL UNIQUE,
  nombre             VARCHAR(120) NOT NULL,
  telefono           VARCHAR(20),
  vereda             VARCHAR(80)  NOT NULL,
  autoriza_datos     BOOLEAN      NOT NULL,
  fecha_autorizacion TIMESTAMPTZ  NOT NULL DEFAULT now(),
  activo             BOOLEAN      NOT NULL DEFAULT TRUE,
  creado_en          TIMESTAMPTZ  NOT NULL DEFAULT now(),
  -- Ley 1581 de 2012: sin autorización para el tratamiento de datos no se registra al asociado
  CONSTRAINT asociados_autorizacion_chk CHECK (autoriza_datos)
);

CREATE TABLE usuarios (
  id            SERIAL PRIMARY KEY,
  nombre        VARCHAR(120) NOT NULL,
  email         VARCHAR(160) NOT NULL UNIQUE,
  password_hash TEXT         NOT NULL,
  rol           VARCHAR(20)  NOT NULL CHECK (rol IN ('admin', 'recepcion', 'asociado')),
  asociado_id   INTEGER      REFERENCES asociados (id),
  activo        BOOLEAN      NOT NULL DEFAULT TRUE,
  creado_en     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  -- un usuario con rol asociado siempre está vinculado a un asociado
  CONSTRAINT usuarios_asociado_chk CHECK (rol <> 'asociado' OR asociado_id IS NOT NULL)
);

CREATE TABLE fincas (
  id             SERIAL PRIMARY KEY,
  asociado_id    INTEGER      NOT NULL REFERENCES asociados (id) ON DELETE RESTRICT,
  nombre         VARCHAR(120) NOT NULL,
  vereda         VARCHAR(80)  NOT NULL,
  latitud        NUMERIC(9, 6) NOT NULL CHECK (latitud BETWEEN -90 AND 90),
  longitud       NUMERIC(9, 6) NOT NULL CHECK (longitud BETWEEN -180 AND 180),
  hectareas_cafe NUMERIC(6, 2) NOT NULL CHECK (hectareas_cafe > 0),
  UNIQUE (asociado_id, nombre)
);

-- Precio interno de referencia del café pergamino seco por carga de 125 kg
CREATE TABLE precios_dia (
  fecha          DATE PRIMARY KEY,
  precio_carga   NUMERIC(12, 0) NOT NULL CHECK (precio_carga > 0),
  factor_base    NUMERIC(5, 2)  NOT NULL DEFAULT 94 CHECK (factor_base > 0),
  registrado_por INTEGER REFERENCES usuarios (id),
  registrado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE SEQUENCE lotes_codigo_seq;

CREATE TABLE lotes (
  id         SERIAL PRIMARY KEY,
  codigo     VARCHAR(20)  NOT NULL UNIQUE,
  comprador  VARCHAR(120),
  estado     VARCHAR(12)  NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'vendido')),
  creado_en  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  creado_por INTEGER REFERENCES usuarios (id)
);

CREATE TABLE entregas (
  id                 SERIAL PRIMARY KEY,
  finca_id           INTEGER        NOT NULL REFERENCES fincas (id),
  fecha              TIMESTAMPTZ    NOT NULL DEFAULT now(),
  kilos              NUMERIC(8, 2)  NOT NULL CHECK (kilos > 0 AND kilos <= 5000),
  humedad            NUMERIC(4, 1)  NOT NULL CHECK (humedad BETWEEN 8 AND 20),
  factor_rendimiento NUMERIC(5, 2)  NOT NULL CHECK (factor_rendimiento BETWEEN 80 AND 120),
  precio_carga       NUMERIC(12, 0) NOT NULL,
  factor_base        NUMERIC(5, 2)  NOT NULL,
  kilos_corregidos   NUMERIC(8, 2)  NOT NULL,
  valor_bruto        NUMERIC(14, 0) NOT NULL CHECK (valor_bruto >= 0),
  descuento_credito  NUMERIC(14, 0) NOT NULL DEFAULT 0 CHECK (descuento_credito >= 0),
  valor_neto         NUMERIC(14, 0) NOT NULL,
  estado             VARCHAR(12)    NOT NULL DEFAULT 'liquidada' CHECK (estado IN ('liquidada', 'pagada', 'anulada')),
  lote_id            INTEGER        REFERENCES lotes (id),
  registrado_por     INTEGER        NOT NULL REFERENCES usuarios (id),
  CONSTRAINT entregas_neto_chk CHECK (valor_neto = valor_bruto - descuento_credito)
);
CREATE INDEX entregas_finca_idx ON entregas (finca_id);
CREATE INDEX entregas_lote_idx ON entregas (lote_id);
CREATE INDEX entregas_fecha_idx ON entregas (fecha DESC);
CREATE INDEX entregas_sin_lote_idx ON entregas (fecha) WHERE lote_id IS NULL AND estado <> 'anulada';

-- Créditos de insumos entregados al asociado y sus abonos (descuentos aplicados en las liquidaciones)
CREATE TABLE creditos (
  id          SERIAL PRIMARY KEY,
  asociado_id INTEGER        NOT NULL REFERENCES asociados (id),
  concepto    VARCHAR(160)   NOT NULL,
  valor       NUMERIC(14, 0) NOT NULL CHECK (valor > 0),
  saldo       NUMERIC(14, 0) NOT NULL,
  fecha       DATE           NOT NULL DEFAULT CURRENT_DATE,
  CONSTRAINT creditos_saldo_chk CHECK (saldo >= 0 AND saldo <= valor)
);
CREATE INDEX creditos_asociado_idx ON creditos (asociado_id) WHERE saldo > 0;

CREATE TABLE abonos_credito (
  id         SERIAL PRIMARY KEY,
  credito_id INTEGER        NOT NULL REFERENCES creditos (id),
  entrega_id INTEGER        NOT NULL REFERENCES entregas (id),
  valor      NUMERIC(14, 0) NOT NULL CHECK (valor > 0),
  fecha      TIMESTAMPTZ    NOT NULL DEFAULT now()
);
CREATE INDEX abonos_entrega_idx ON abonos_credito (entrega_id);

CREATE TABLE pagos (
  id             SERIAL PRIMARY KEY,
  entrega_id     INTEGER        NOT NULL UNIQUE REFERENCES entregas (id),
  valor          NUMERIC(14, 0) NOT NULL CHECK (valor >= 0),
  medio          VARCHAR(20)    NOT NULL CHECK (medio IN ('efectivo', 'transferencia')),
  fecha          TIMESTAMPTZ    NOT NULL DEFAULT now(),
  registrado_por INTEGER        NOT NULL REFERENCES usuarios (id)
);

-- Registro de auditoría de las operaciones sensibles (pagos, anulaciones, lotes)
CREATE TABLE auditoria (
  id         BIGSERIAL PRIMARY KEY,
  entidad    VARCHAR(30) NOT NULL,
  entidad_id INTEGER     NOT NULL,
  accion     VARCHAR(30) NOT NULL,
  usuario_id INTEGER     REFERENCES usuarios (id),
  detalle    JSONB,
  fecha      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Una liquidación emitida no se modifica: solo puede cambiar de estado o asignarse a un lote.
-- Así se conserva la integridad del comprobante electrónico (Ley 527 de 1999).
CREATE FUNCTION fn_entregas_inmutables() RETURNS trigger AS $$
BEGIN
  IF (NEW.finca_id, NEW.fecha, NEW.kilos, NEW.humedad, NEW.factor_rendimiento, NEW.precio_carga,
      NEW.factor_base, NEW.kilos_corregidos, NEW.valor_bruto, NEW.descuento_credito, NEW.valor_neto)
     IS DISTINCT FROM
     (OLD.finca_id, OLD.fecha, OLD.kilos, OLD.humedad, OLD.factor_rendimiento, OLD.precio_carga,
      OLD.factor_base, OLD.kilos_corregidos, OLD.valor_bruto, OLD.descuento_credito, OLD.valor_neto) THEN
    RAISE EXCEPTION 'Una liquidación emitida no se puede modificar; debe anularse y registrarse de nuevo'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER entregas_inmutables
  BEFORE UPDATE ON entregas
  FOR EACH ROW EXECUTE FUNCTION fn_entregas_inmutables();

-- Saldo de créditos por asociado
CREATE VIEW v_saldo_asociado AS
SELECT a.id AS asociado_id, COALESCE(SUM(c.saldo), 0)::NUMERIC(14, 0) AS saldo
FROM asociados a
LEFT JOIN creditos c ON c.asociado_id = a.id
GROUP BY a.id;
