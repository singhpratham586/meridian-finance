export const ratios = ['margin','gross_margin','roi','expense_ratio']
export function label(id:string) {
  return ({expense:'Expenses',cogs:'Cost of goods',opex:'Operating expenses',profit:'Net profit',roi:'ROI',margin:'Net margin'} as Record<string,string>)[id] || id.replaceAll('_',' ').replace(/^./, s=>s.toUpperCase())
}
const cache = new Map<string, Intl.NumberFormat>()
export function format(value:number|null|undefined,metric:string,currency:string,compact = false){
  if (value == null || !Number.isFinite(value)) return '—'
  const pct = ratios.includes(metric)
  const money = !pct && /^[a-z]{3}$/i.test(currency) && !['value','count'].includes(metric)
  const key = [currency,pct,money,compact].join('-')
  if (!cache.has(key)) cache.set(key,new Intl.NumberFormat('en-US', {
    ...(money ? {style:'currency',currency,currencyDisplay:'narrowSymbol'} : {}),
    notation:compact?'compact':'standard',minimumFractionDigits:0,
    maximumFractionDigits:compact || pct ? 1 : 2
  }))
  return cache.get(key)!.format(value) + (pct?'%':'')
}
