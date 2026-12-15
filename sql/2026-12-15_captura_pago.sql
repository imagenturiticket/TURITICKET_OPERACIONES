-- Guarda toda la captura de la calculadora para poder volver a abrir un pago tal cual
alter table pagos_operador add column if not exists captura jsonb;
