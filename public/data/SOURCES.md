# Sources of the area data

The areas inside big Talukas (`areaId` features in `geo/subdistricts/*.geojson`, `areas` in `india-catalog.json`) are made from:

- **WorldPop**, India population counts 2020, 1 km, UN adjusted. CC BY 4.0. https://www.worldpop.org
- **GeoNames**, India postal codes. CC BY 4.0. https://www.geonames.org
- **DataMeet**, pincode boundaries of Mumbai, Ahmedabad, Bengaluru, Chennai, Hyderabad and Kolkata. CC BY-SA 2.5 IN. https://github.com/datameet

They were changed: cut along Taluka boundaries, joined, simplified, and scaled to the population used in this app.
Because of the DataMeet licence, the area boundaries are shared under CC BY-SA 2.5 IN (https://creativecommons.org/licenses/by-sa/2.5/in/).
Outside the six cities the lines are estimates from population, not official boundaries.
