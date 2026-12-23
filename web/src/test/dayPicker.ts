import { fireEvent, screen } from '@testing-library/react'

/** Opens the custom Planning day dropdown and clicks the option for `date` (YYYY-MM-DD). */
export function pickPlanningDay(date: string) {
  const trigger = screen.getByRole('combobox', { name: 'Planning day' })
  if (trigger.getAttribute('aria-expanded') !== 'true') fireEvent.click(trigger)
  const option = screen.getByRole('option', { name: new RegExp(date) })
  fireEvent.click(option)
}
