// Money is stored in paise. The services are whole rupees, so no decimals are shown ("₹299").
const INR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })

export function formatInr(paise: number): string {
  return INR.format(paise / 100)
}

/** "Asha" from "Asha Rao", for a friendlier greeting. Falls back to the whole name. */
export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || fullName
}
