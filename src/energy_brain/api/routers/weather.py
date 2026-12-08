from datetime import date

from fastapi import APIRouter

from energy_brain.api.deps import ServiceDep
from energy_brain.api.models import WeatherResponse
from energy_brain.api.weather import weather_for

router = APIRouter(tags=["weather"])


@router.get("/weather/{day}", response_model=WeatherResponse, summary="Observed weather for a day")
def weather(day: date, service: ServiceDep) -> WeatherResponse:
    """Hourly observed cloud cover and humidity for the campus view's sky (presentation only; the planner
    never reads it). `available` is false when the weather history has no data for the date (e.g. after
    2024)."""
    return weather_for(service.settings.data_dir, day)
