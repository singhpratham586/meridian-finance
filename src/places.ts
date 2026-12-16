export const cities:Record<string,[number,number]>={
  'New York':[-74,40.71],London:[-.12,51.51],Singapore:[103.82,1.35],
  'São Paulo':[-46.63,-23.55],Dubai:[55.27,25.2],Tokyo:[139.69,35.69],
  Sydney:[151.21,-33.87],'San Francisco':[-122.42,37.77],Toronto:[-79.38,43.65],
  Paris:[2.35,48.86],Frankfurt:[8.68,50.11],Mumbai:[72.88,19.08],Delhi:[77.21,28.61],
  'Cape Town':[18.42,-33.92],Nairobi:[36.82,-1.29],Lagos:[3.38,6.52],
  'Hong Kong':[114.17,22.32],Berlin:[13.4,52.52],Shanghai:[121.47,31.23],
  'Los Angeles':[-118.24,34.05],Chicago:[-87.63,41.88],Amsterdam:[4.9,52.37],
  'North America':[-99,40],'Latin America':[-53,-14],'South America':[-57,-19],
  Europe:[10,48],Asia:[100,32],Africa:[19,4],Oceania:[134,-25],
  USA:[-98,39],'United States':[-98,39],Canada:[-106,56],Brazil:[-52,-12],
  Mexico:[-102,23],China:[105,35],India:[78,21],Australia:[134,-25],
  France:[2,46],Germany:[10,51],'United Kingdom':[-2,54],UK:[-2,54],Japan:[138,37]
}
export function locationOf(label:string){
  return cities[Object.keys(cities).find(k=>k.toLowerCase()===label.trim().toLowerCase()) || '']
}
