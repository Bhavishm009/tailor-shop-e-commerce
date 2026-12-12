export type CardStyle = "bordered" | "elevated" | "flat" | "glass"
export type InputStyle = "outlined" | "filled" | "underlined" | "blue" | "red"
export type ButtonStyle = "rounded" | "pill" | "sharp"
export type TableStyle = "bordered" | "striped" | "minimal" | "elevated"
export type SelectStyle = "outlined" | "filled" | "underlined" | "pill"

export type SiteAppearanceConfig = {
  brandName: string
  tagline: string
  primaryColor: string
  accentColor: string
  backgroundColor: string
  cardColor: string
  borderColor: string
  inputColor: string
  borderRadius: string
  cardStyle: CardStyle
  inputStyle: InputStyle
  buttonStyle: ButtonStyle
  tableStyle: TableStyle
  selectStyle: SelectStyle
}

export const DEFAULT_APPEARANCE: SiteAppearanceConfig = {
  brandName: "TailorHub",
  tagline: "Bespoke Atelier & Ready-Made Fashion",
  primaryColor: "#1C1917",
  accentColor: "#A16207",
  backgroundColor: "#FAFAF9",
  cardColor: "#FFFFFF",
  borderColor: "#E7E5E4",
  inputColor: "#D6D3D1",
  borderRadius: "0.75rem",
  cardStyle: "bordered",
  inputStyle: "outlined",
  buttonStyle: "rounded",
  tableStyle: "bordered",
  selectStyle: "outlined",
}
