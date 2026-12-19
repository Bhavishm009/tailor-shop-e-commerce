export type ProductItem = {
  id: string
  slug?: string | null
  name: string
  description?: string | null
  price: number
  category: string
  clothType?: string | null
  material?: string | null
  size?: string | null
  color?: string | null
  colors?: string[] | null
  stock: number
  image?: string | null
  images?: string[] | null
  colorImages?: Record<string, string[]> | null
}

export type StitchingServiceItem = {
  id: string
  key: string
  name: string
  category: string
  image?: string | null
  customerPrice: number
  measurementType?: string | null
  measurementFields?: Array<{ key: string; label: string; unit?: string }>
}

export type FabricOptionItem = {
  id: string
  name: string
  clothType: string
  sellRatePerMeter: number
  stockMeters: number
  image?: string | null
  description?: string | null
}

export type AddressItem = {
  id: string
  street: string
  city: string
  state: string
  postalCode: string
  country: string
  isDefault: boolean
}

export type MeasurementItem = {
  id: string
  name: string
  measurementType?: string | null
  chest?: number | null
  waist?: number | null
  hip?: number | null
  shoulder?: number | null
  sleeveLength?: number | null
  garmentLength?: number | null
  notes?: string | null
}

export type ReadyOrderItem = {
  id: string
  orderNumber: string
  status: string
  totalAmount: number
  createdAt: string
  items?: Array<{ id: string; quantity: number; price: number }>
}

export type CustomOrderItem = {
  id: string
  stitchingService: string
  clothType: string
  clothSource: string
  status: string
  price: number
  createdAt: string
  assignment?: {
    tailor?: { name: string } | null
  } | null
}
