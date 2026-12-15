// ============================================================================
// importarProductos.ts — Leer y generar los Excel de productos
//   · leerArchivoProductos: lee el .xlsx / .xls / .csv que sube el administrador
//   · descargarPlantilla:   Excel vacío con ejemplos e instrucciones
//   · descargarCatalogo:    el catálogo actual en el mismo formato (se edita y se vuelve a subir)
// ============================================================================

import * as XLSX from 'xlsx';
import type { Producto } from '../types';

export interface FilaImportar {
  /** Número de fila en el Excel (para avisar "fila 7 tiene un error") */
  fila: number;
  nombre?: string | number | null;
  contenido?: string | number | null;
  categoria?: string | number | null;
  precio?: string | number | null;
  precio_compra?: string | number | null;
  stock?: string | number | null;
  stock_minimo?: string | number | null;
  unidad?: string | number | null;
}

type Campo = Exclude<keyof FilaImportar, 'fila'>;

/** Encabezados exactos de las descargas (el archivo que se sube puede traerlos parecidos) */
const ENCABEZADOS = ['Nombre', 'Contenido', 'Categoría', 'Precio de venta (S/)', 'Stock', 'Stock mínimo', 'Unidad', 'Precio de compra (S/)'];

const norm = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** A qué campo corresponde un encabezado (tolera "Precio", "precio venta", "Costo"…) */
function campoDe(encabezado: unknown): Campo | null {
  const h = norm(encabezado);
  if (!h) return null;
  if (h.includes('compra') || h.includes('costo')) return 'precio_compra';
  if (h.startsWith('precio')) return 'precio';
  if (h.includes('minimo')) return 'stock_minimo';
  if (h.startsWith('stock') || h === 'cantidad' || h === 'existencias') return 'stock';
  if (h.startsWith('nombre') || h === 'producto' || h === 'plato') return 'nombre';
  if (h.startsWith('contenido') || h.startsWith('presentacion')) return 'contenido';
  if (h.startsWith('categoria')) return 'categoria';
  if (h.startsWith('unidad')) return 'unidad';
  return null;
}

export async function leerArchivoProductos(archivo: File): Promise<FilaImportar[]> {
  const datos = await archivo.arrayBuffer();
  let libro: XLSX.WorkBook;
  try {
    if (/\.(csv|txt)$/i.test(archivo.name)) {
      // Los CSV no dicen su codificación: se prueba UTF-8 y, si no cuadra, el Excel en español (Windows-1252)
      let texto: string;
      try {
        texto = new TextDecoder('utf-8', { fatal: true }).decode(datos);
      } catch {
        texto = new TextDecoder('windows-1252').decode(datos);
      }
      libro = XLSX.read(texto.replace(/^\uFEFF/, ''), { type: 'string' });
    } else {
      libro = XLSX.read(datos, { type: 'array' });
    }
  } catch {
    throw new Error('No pude abrir el archivo. Usa un Excel (.xlsx) o un CSV.');
  }
  const hoja = libro.Sheets[libro.SheetNames[0] ?? ''];
  if (!hoja) throw new Error('El archivo no tiene hojas.');
  const matriz = XLSX.utils.sheet_to_json<unknown[]>(hoja, { header: 1, defval: null, blankrows: false });

  // El encabezado es la primera fila donde aparece una columna "Nombre"
  const filaEncabezado = matriz.findIndex((fila) => fila.some((c) => campoDe(c) === 'nombre'));
  if (filaEncabezado < 0) {
    throw new Error('No encuentro la columna "Nombre". Descarga la plantilla y llénala sin cambiar los títulos.');
  }
  const columnas = (matriz[filaEncabezado] ?? []).map(campoDe);

  const filas: FilaImportar[] = [];
  matriz.slice(filaEncabezado + 1).forEach((celdas, i) => {
    const fila: FilaImportar = { fila: filaEncabezado + i + 2 };
    let hayDatos = false;
    columnas.forEach((campo, c) => {
      const valor = celdas[c];
      if (!campo || valor === null || valor === undefined || String(valor).trim() === '') return;
      fila[campo] = typeof valor === 'number' ? valor : String(valor).trim();
      hayDatos = true;
    });
    if (hayDatos) filas.push(fila);
  });
  if (filas.length === 0) throw new Error('El archivo no trae productos debajo de los títulos.');
  return filas;
}

function guardar(libro: XLSX.WorkBook, nombre: string) {
  XLSX.writeFile(libro, `${nombre}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

function hojaProductos(filas: (string | number | null)[][]) {
  const hoja = XLSX.utils.aoa_to_sheet([ENCABEZADOS, ...filas]);
  hoja['!cols'] = [{ wch: 34 }, { wch: 12 }, { wch: 18 }, { wch: 20 }, { wch: 8 }, { wch: 13 }, { wch: 10 }, { wch: 20 }];
  return hoja;
}

export function descargarPlantilla(categorias: { value: string; label: string }[]) {
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    libro,
    hojaProductos([
      ['Coca Cola', '600ml', 'Bebidas', 3.5, 25, 5, 'unidad', 2.92],
      ['Lomo Saltado', null, 'Cafetería', 10, 25, 5, 'porción', null],
      ['Galletas Oreo', '54g', 'Galletas', 1.5, 25, 5, 'unidad', null],
    ]),
    'Productos'
  );
  const instrucciones = XLSX.utils.aoa_to_sheet([
    ['CÓMO LLENAR LA PLANTILLA'],
    [''],
    ['1. Borra las filas de ejemplo y escribe tus productos, uno por fila. No cambies los títulos de arriba.'],
    ['2. Nombre es obligatorio. Precio de venta es obligatorio solo para productos NUEVOS.'],
    ['3. Un producto se reconoce por Nombre + Contenido. Si ya existe, se actualiza solo lo que llenes; lo que dejes vacío no se toca.'],
    ['4. Stock deja el stock EN ese número (no lo suma). Déjalo vacío para no cambiarlo.'],
    ['5. Categoría debe ser una de las de abajo. Si la dejas vacía en un producto nuevo, va a "Otros".'],
    ['6. Antes de guardar nada, el sistema te muestra una vista previa de lo que va a crear o cambiar.'],
    [''],
    ['CATEGORÍAS VÁLIDAS'],
    ...categorias.map((c) => [c.label]),
  ]);
  instrucciones['!cols'] = [{ wch: 110 }];
  XLSX.utils.book_append_sheet(libro, instrucciones, 'Instrucciones');
  guardar(libro, 'plantilla_productos');
}

export function descargarCatalogo(productos: Producto[], categorias: { value: string; label: string }[]) {
  const etiqueta = new Map(categorias.map((c) => [c.value, c.label]));
  const filas = productos
    .filter((p) => p.activo)
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
    .map((p) => [
      p.nombre,
      p.contenido ?? null,
      etiqueta.get(p.categoria_pos ?? 'otros') ?? p.categoria_pos ?? 'Otros',
      Number(p.precio),
      p.stock === null || p.stock === undefined ? null : Number(p.stock),
      Number(p.stock_minimo ?? 5),
      p.unidad_medida,
      p.precio_compra === null || p.precio_compra === undefined ? null : Number(p.precio_compra),
    ]);
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hojaProductos(filas), 'Productos');
  guardar(libro, 'catalogo_productos');
}
