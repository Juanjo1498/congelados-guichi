// Datos de partida: folio "Pedidos congelados" (mínimos) + recuento del 17/12/2026 (Word).
// Solo se usan la primera vez: después los datos viven en la hoja de Google (o en el móvil, en modo local).

window.FREEZERS = [
  { key: 'c1', name: 'Congelador 1', short: 'C1' },
  { key: 'c2', name: 'Congelador 2', short: 'C2' },
  { key: 'c3', name: 'Congelador 3', short: 'C3' },
];

// [nombre, mínimo, unidad, C1, C2, C3]
//  - mínimo null  = falta definirlo (no se pide automáticamente)
//  - congelador null = el producto no se guarda en ese congelador
window.SEED = [
  // Columna 1 del folio
  ['Bienmesabe',               6,    'bolsas',   2,    3,    null],
  ['Almejas',                  10,   'bolsas',   null, null, 15],
  ['Atún encebollado',         10,   'bolsas',   null, null, null],
  ['Merluza',                  6,    'bolsas',   null, null, null],
  ['Pimientos rellenos',       6,    'bolsas',   null, 8,    4],    // Piquillo (C2) + Pimientos (C3)
  ['Tortillitas de camarones', 12,   'bolsas',   5,    13,   null],
  ['Boquerones',               2,    'bolsas',   2.5,  1,    null],
  ['Acedias menú',             1,    'bolsas',   null, null, null],
  ['Gambas arrieras',          1,    'bolsas',   null, null, 1],
  ['Ortiguillas',              2,    'bolsas',   2,    1,    null],
  ['Croquetas de queso',       2,    'bolsas',   1,    1,    null],  // queso con nueces
  ['Croquetas de pringa',      4,    'bolsas',   1,    6,    null],  // = croquetas de cocido
  ['Croquetas de choco',       6,    'bolsas',   4,    11,   null],
  // Columna 2
  ['Pollo al ajillo',          8,    'bolsas',   null, null, 7],
  ['Muslitos',                 8,    'bolsas',   null, null, null],
  ['Cinta de lomo',            8,    'bolsas',   null, null, 9],
  ['Carne al toro',            8,    'bolsas',   null, null, null],
  ['Rabo de toro',             8,    'bolsas',   null, null, 6],
  ['Carrillera',               8,    'bolsas',   null, null, 3],
  ['Hamburguesas de atún',     6,    'bolsas',   6,    null, null],
  ['Hamburguesas de carne',    6,    'bolsas',   5,    null, null],
  ['Callos',                   10,   'bolsas',   null, null, 10],
  ['Huevos a la flamenca',     8,    'bolsas',   null, null, null],
  ['Pisto',                    6,    'bolsas',   null, null, 6],
  ['Carne mechá',              2,    'bolsas',   null, null, null],
  ['Chicharrones laminados',   2,    'bolsas',   null, null, null],
  ['Chicharrones fritos',      2,    'bolsas',   null, null, null],
  ['Chorizo de toro',          2,    'bolsas',   null, null, null],
  // Columna 3
  ['Tablas de queso',          5,    'unidades', null, null, null],
  ['Empanadillas',             1,    'bolsas',   2,    null, null],
  ['Rollitos mar y montaña',   1,    'bolsas',   2,    null, null],  // rollito carne 1 + rollito mar 1
  ['Lágrimas de mogote',       1,    'bolsas',   0.25, null, null],
  ['Carne de mogote',          1,    'bolsas',   1,    null, null],
  ['Tacos de pringa',          20,   'unidades', 7,    null, null],
  ['Berenjenas',               3,    'bolsas',   3,    null, null],
  ['Bravas de pulpo',          2,    'bolsas',   2,    null, 4],
  ['Brownie',                  10,   'bolsas',   null, null, null],
  ['Croquetas de rabo de toro',4,    'bolsas',   6,    4,    null],
  ['Croquetas de chuletón',    4,    'bolsas',   1,    6,    null],
  ['Puntillitas',              4,    'bolsas',   0.25, null, null],
  ['Calamares',                2,    'bolsas',   1,    null, null],  // anilla de calamar
  ['Chocos',                   2,    'bolsas',   null, null, null],
  ['Brochetas de marisco',     1,    'bolsas',   0.5,  null, null],
  ['Croquetas de gulas y gambas', 4, 'bolsas',   3,    null, null],
  ['Tiras de gallo',           1,    'bolsas',   1.5,  null, null],
  ['Chanquetes',               null, 'bolsas',   1.5,  9,    null],  // falta definir el mínimo
];
