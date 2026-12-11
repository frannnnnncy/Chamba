import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { api } from '../services/api';

interface Insumo {
  id: number;
  area: string;
  nombre: string;
  unidad: string;
  cantidad_actual: number | string;
  umbral_minimo: number | string | null;
  compra_id?: number | null;
}
interface Compra {
  id: number;
  descripcion: string;
  cantidad: number | string;
  unidad: string;
  precio: number | string | null;
  frecuencia: string;
  categoria: string;
  proxima_alerta: string | null;
  stock_id?: number | null;
  activo: number;
}

const AREA = { limpieza: 'Limpieza', recepcion: 'Recepción', lavanderia: 'Lavandería' } as Record<string, string>;
const FREQ = { dias_5: 'Cada 5 días', '2x_semana': '2 veces por semana', mensual: 'Cada mes', semestral: 'Cada 6 meses', anual: 'Cada año' } as Record<string, string>;
const num = (v: number | string | null | undefined) => Number(v ?? 0);
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
const dia = (s: string | null) => (s ? new Date(s.slice(0, 10) + 'T00:00:00').toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' }) : 'sin fecha');

export interface ListaCompras {
  fecha: string;
  insumos: Array<{ nombre: string; area: string; hay: number; minimo: number; comprar: number; unidad: string; enCompras: boolean }>;
  programadas: Array<{ descripcion: string; cantidad: number; unidad: string; frecuencia: string; cuando: string; vencida: boolean; precio: number | null; total: number | null }>;
  totalEstimado: number;
}

/** Arma la lista: lo que falta en el almacén + las compras programadas que ya tocan (hoy, vencidas o en 7 días) */
export async function armarListaCompras(): Promise<ListaCompras> {
  const [stock, compras] = await Promise.all([
    api.get<Insumo[]>('/almacen/stock'),
    api.get<Compra[]>('/compras-insumos/compras').catch(() => [] as Compra[]),
  ]);
  const hoy = new Date();
  const limite = new Date(hoy);
  limite.setDate(limite.getDate() + 7);

  const faltan = stock
    .filter((s) => num(s.cantidad_actual) < num(s.umbral_minimo ?? 0) || num(s.cantidad_actual) === 0)
    .sort((a, b) => num(a.cantidad_actual) - num(b.cantidad_actual) || a.nombre.localeCompare(b.nombre));
  const insumos = faltan.map((s) => {
    const minimo = num(s.umbral_minimo ?? 5);
    return {
      nombre: s.nombre,
      area: AREA[s.area] ?? s.area,
      hay: num(s.cantidad_actual),
      minimo,
      comprar: Math.max(1, Math.ceil(minimo * 2 - num(s.cantidad_actual))),
      unidad: s.unidad,
      enCompras: !!s.compra_id,
    };
  });

  // Compras programadas que tocan pronto (las ligadas a un insumo que ya está arriba no se repiten)
  const yaArriba = new Set(faltan.map((s) => s.id));
  const programadas = compras
    .filter((c) => c.activo === 1 && !(c.stock_id && yaArriba.has(c.stock_id)))
    .filter((c) => !c.proxima_alerta || new Date(c.proxima_alerta.slice(0, 10) + 'T00:00:00') <= limite)
    .map((c) => ({
      descripcion: c.descripcion,
      cantidad: num(c.cantidad),
      unidad: c.unidad,
      frecuencia: FREQ[c.frecuencia] ?? c.frecuencia,
      cuando: c.proxima_alerta ? dia(c.proxima_alerta) : 'Toca ya',
      vencida: !!c.proxima_alerta && new Date(c.proxima_alerta.slice(0, 10) + 'T00:00:00') < new Date(hoy.toDateString()),
      precio: c.precio == null ? null : num(c.precio),
      total: c.precio == null ? null : num(c.precio) * num(c.cantidad), // el precio es por unidad
    }));
  const totalEstimado = programadas.reduce((a, c) => a + (c.total ?? 0), 0);
  return { fecha: hoy.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), insumos, programadas, totalEstimado };
}

export function listaComprasPDF(l: ListaCompras) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(20, 30, 50);
  doc.rect(0, 0, 210, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('LISTA DE COMPRAS', 14, 14);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(l.fecha, 14, 20);
  doc.setTextColor(0, 0, 0);

  let y = 32;
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`1. Insumos que faltan en el almacén (${l.insumos.length})`, 14, y);
  autoTable(doc, {
    startY: y + 3,
    head: [['', 'Insumo', 'Área', 'Hay', 'Mínimo', 'Comprar', 'En Compras']],
    body: l.insumos.length
      ? l.insumos.map((i) => ['☐', i.nombre, i.area, `${fmt(i.hay)} ${i.unidad}`, fmt(i.minimo), `${fmt(i.comprar)} ${i.unidad}`, i.enCompras ? 'Sí' : '—'])
      : [['', 'Nada por reponer', '', '', '', '', '']],
    theme: 'striped',
    headStyles: { fillColor: [20, 30, 50], fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    columnStyles: { 0: { cellWidth: 8 } },
    margin: { left: 14, right: 14 },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`2. Compras programadas que tocan (${l.programadas.length})`, 14, y);
  autoTable(doc, {
    startY: y + 3,
    head: [['', 'Artículo', 'Cantidad', 'Frecuencia', 'Cuándo', 'Costo aprox.']],
    body: l.programadas.length
      ? l.programadas.map((c) => ['☐', c.descripcion, `${fmt(c.cantidad)} ${c.unidad}`, c.frecuencia, c.vencida ? `${c.cuando} (vencida)` : c.cuando, c.total != null ? `S/ ${c.total.toFixed(2)}` : '—'])
      : [['', 'Nada programado para esta semana', '', '', '', '']],
    theme: 'striped',
    headStyles: { fillColor: [20, 30, 50], fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    columnStyles: { 0: { cellWidth: 8 } },
    margin: { left: 14, right: 14 },
  });
  const fin = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  if (l.totalEstimado > 0) {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text(`Total estimado de las compras programadas: S/ ${l.totalEstimado.toFixed(2)}`, 14, fin);
  }
  doc.save(`lista_de_compras_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function listaComprasExcel(l: ListaCompras) {
  const hojaInsumos = XLSX.utils.json_to_sheet(
    l.insumos.map((i) => ({ '✓': '', Insumo: i.nombre, Área: i.area, Hay: i.hay, Mínimo: i.minimo, Comprar: i.comprar, Unidad: i.unidad, 'Ya en Compras': i.enCompras ? 'Sí' : 'No' }))
  );
  const hojaProg = XLSX.utils.json_to_sheet(
    l.programadas.map((c) => ({ '✓': '', Artículo: c.descripcion, Cantidad: c.cantidad, Unidad: c.unidad, Frecuencia: c.frecuencia, Cuándo: c.cuando, Vencida: c.vencida ? 'Sí' : 'No', 'Precio unitario (S/)': c.precio ?? '', 'Costo aprox. (S/)': c.total ?? '' }))
  );
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hojaInsumos, 'Insumos que faltan');
  XLSX.utils.book_append_sheet(libro, hojaProg, 'Compras programadas');
  XLSX.writeFile(libro, `lista_de_compras_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
