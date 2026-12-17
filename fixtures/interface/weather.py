"""Summarize a week of readings at North Pier."""

from statistics import mean

temperatures = [20, 23, 18, 14, 16, 19, 21]

print("Warmest day", max(temperatures))
print("Weekly mean", round(mean(temperatures), 1))
