# West Bengal district suggestions

[Indian District Boundaries, Guneet Narula](https://github.com/guneetnarula/indian-district-boundaries/blob/d0347469bf845b96dd98fc61e80a28a8235190eb/topojson/state-wise/westbengal.json) provides 23 districts in its 2019 collection under the included MIT license. The upstream project credits the DataMeet community. We decoded the TopoJSON arcs, grouped polygons by district and rounded coordinates to six decimals. Each district contains polygons, then closed rings of longitude/latitude pairs.

This simplified visualization map is approximate. The app declines matches within the reported accuracy radius plus a precautionary 500 metres of an edge. This buffer cannot guarantee accuracy. Check the station district before saving. Purba Bardhaman uses the model’s legacy Bardhaman input and its Purba crop prior. Paschim Bardhaman requires manual review because its crop prior differs. Siliguri is a manual model option with no separate district polygon.

The India-time calendar follows the main seasons in the backend climate lookup. June through October suggests Kharif, November through March suggests Rabi and April through May suggests Summer. March and June overlap Summer. Growers can override all suggestions. District matching runs locally. For the forecast, the browser sends latitude and longitude rounded to two decimal places to Open-Meteo.
