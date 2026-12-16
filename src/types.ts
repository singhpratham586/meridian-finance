export type Row = Record<string, number | string | null>
export type Dataset = { id:string; name:string; currency:string; rows:Row[]; demo?:boolean }
export type Grain = 'month'|'quarter'|'year'
export type Theme = 'dark'|'light'
export type Metrics = Record<string, number>
export type Insight = {title:string;detail:string;evidence:string;kind:'neutral'|'positive'|'negative'}
export type Projection = {period:string;value:number;low:number;high:number}
export type Result = {
  sites?:Metrics
  trend?:{start:string;end:string;value:number}[]
  totals:Metrics
  changes:Metrics
  periods:Array<{period:string} & Record<string,string|number>>
  stats:Record<string,{mean:number;median:number;variance:number;stddev:number;[name:string]:number}>
  insights:Insight[]
  forecast:Record<string,Projection[]>
  assumptions:string
  summary:string
  warnings:string[]
  anomalies:{index:number;metric:string;value:number;score:number}[]
  breakdowns:Record<string, Array<{label:string} & Record<string,string|number>>>
}
export type Answer = {answer:string;table?:Row[];chart?:{label:string;value:number}[];metric?:string}
export type Page = 'globe'|'overview'|'analytics'|'forecast'|'explorer'|'copilot'|'reports'|'settings'|'upload'

