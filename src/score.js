export const GIFT_BONUS = 1000
export const CAR_POINTS = 1000
export const PUZZLE_POINTS = 1250
export const TOTAL_CARS = 7

// In the blood car both ends open onto the same next carriage.
// The optional gift changes the score, never which door works.
export function advancesCar(car, back) {
  return !back || car === 5
}

// Boarding starts the clock. The last correct crossing stops it.
export function timeBonus(seconds) {
  // After five minutes the time bonus drops more slowly.
  if(seconds<=300)return 250-Math.ceil(Math.max(0,seconds)/2)
  return Math.max(0,100-Math.ceil((seconds-300)/15))
}

// Cars 3 and 5 each pay once, on handover. Crossing them grants no
// additional points, even if a wrong turn replays the encounter.
export function scoreFor(mistakes, seconds, cleared = TOTAL_CARS, puzzles = 3, gift = false, garpit = false) {
  const cars = Math.min(TOTAL_CARS, Math.max(0, cleared))
  const solved = Math.min(3, Math.max(0, puzzles))
  const bonus = cars === TOTAL_CARS && solved === 3 ? timeBonus(seconds) : 0
  const earned = CAR_POINTS * (cars - Number(cars >= 3) - Number(cars >= 5)) + PUZZLE_POINTS * solved
  return Math.max(0, earned + bonus - 250 * Math.max(0, mistakes))
    + GIFT_BONUS * (Number(gift === true) + Number(garpit === true))
}
