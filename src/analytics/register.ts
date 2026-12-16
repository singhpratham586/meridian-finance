import { use } from 'echarts/core'
import { BarChart, HeatmapChart, LineChart, PieChart, ScatterChart } from 'echarts/charts'
import { DataZoomComponent, GridComponent, LegendComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'

use([BarChart, HeatmapChart, LineChart, PieChart, ScatterChart, GridComponent,
     LegendComponent, TooltipComponent, VisualMapComponent, DataZoomComponent])
