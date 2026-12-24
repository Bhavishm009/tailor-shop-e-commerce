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

export type SpecialRequirementItem = {
  id: string
  name: string
  description?: string | null
  category?: string | null
  extraPrice: number
  isActive?: boolean
}

export type StitchingServiceItem = {
  id: string
  key: string
  name: string
  category: string
  image?: string | null
  customerPrice: number
  measurementType?: string | null
  measurementGuideImage?: string | null
  measurementFields?: Array<{ key: string; label: string; unit?: string; image?: string | null }>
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
  label?: string | null
  street: string
  city: string
  state: string
  postalCode: string
  country: string
  latitude?: number | null
  longitude?: number | null
  isDefault: boolean
}

export type MeasurementItem = {
  id: string
  name: string
  isVerified?: boolean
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
  specialRequirements?: Array<{ id?: string; name: string; extraPrice?: number }> | null
  clothType: string
  clothSource: string
  clothName?: string | null
  fabricImage?: string | null
  completedImage?: string | null
  cutterName?: string | null
  status: string
  price: number
  createdAt: string
  assignment?: {
    tailor?: { name: string } | null
  } | null
}
