"""Compare water temperatures along the Pacific coast."""

from csv import DictReader

with open("stations.csv") as source:
    stations = list(DictReader(source))

for station in stations:
    town = station["station"]
    temperature = station["water_c"]
    print(f"{town}: {temperature} °C")
