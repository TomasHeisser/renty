import {
  type Icon,
  IconArrowBackUp,
  IconBolt,
  IconBuildingBank,
  IconCar,
  IconDots,
  IconDroplet,
  IconFlame,
  IconGavel,
  IconHeart,
  IconHome,
  IconKey,
  IconShield,
  IconTool,
  IconWifi,
} from '@tabler/icons-react'
import type { CSSProperties } from 'react'
import styles from './Icono.module.css'

/** El dibujo de cada categoría y su matiz. Todos tienen el mismo brillo: cambia solo el tono. */
const CATEGORIAS: Record<string, [Icon, matiz: number]> = {
  Alquiler: [IconKey, 155],
  'Reintegro servicios': [IconArrowBackUp, 190],
  Luz: [IconBolt, 85],
  'Luz deptos': [IconBolt, 85],
  Gas: [IconFlame, 50],
  Agua: [IconDroplet, 230],
  Internet: [IconWifi, 210],
  'Tasa urbana': [IconBuildingBank, 255],
  API: [IconBuildingBank, 275],
  Mantenimiento: [IconTool, 25],
  Auto: [IconCar, 300],
  Seguro: [IconShield, 280],
  'Sucesión y abogados': [IconGavel, 325],
  Abuela: [IconHeart, 0],
  'Alquiler SF': [IconHome, 130],
}

/** Un dibujo de un solo tono en un cuadrado de color suave. El nombre ya está al lado. */
export function Icono({ de: Dibujo, matiz }: { de: Icon; matiz: number }) {
  return (
    <span className={styles.icono} style={{ '--matiz': matiz } as CSSProperties} aria-hidden="true">
      <Dibujo size={20} stroke={1.8} />
    </span>
  )
}

/** Lo que devuelve un inquilino lleva el dibujo del servicio, que es la primera palabra. */
export function IconoCategoria({ de: categoria, concepto }: { de: string; concepto?: string }) {
  const servicio = concepto?.split(' ')[0] ?? ''
  const de = categoria === 'Reintegro servicios' && servicio in CATEGORIAS ? servicio : categoria
  const [dibujo, matiz] = CATEGORIAS[de] ?? [IconDots, 250]
  return <Icono de={dibujo} matiz={matiz} />
}
