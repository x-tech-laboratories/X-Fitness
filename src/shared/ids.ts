// Ids every device can make on its own without clashing.

// A new id for a row any device adds, such as a workout or a food.
export function new_id(): string {
  return crypto.randomUUID();
}
