import type { CatalogExercise } from "@pianio/content-schema";

// MIDI pitch to suggested finger. Both thumbs are 1, both little fingers are 5.
const positions: Record<string, Record<number, number>> = {
  right: { 60: 1, 62: 2, 64: 3, 65: 4, 67: 5 },
  left: { 48: 5, 50: 4, 52: 3, 53: 2, 55: 1 },
  lowG: { 43: 4, 48: 1 }
};

const reviewed: Record<string, string> = {
  "method-level-1a/single-c-pulse": "right",
  "method-level-1a/c-and-d": "right",
  "method-level-1a/three-steps-up": "right",
  "method-level-1a/step-and-hold": "right",
  "method-level-1a/skip-to-e": "right",
  "method-level-1a/c-position-climb": "right",
  "method-level-1a/quarter-rest-pause": "right",
  "method-level-1a/half-note-steps": "right",
  "method-level-1a/three-beat-walk": "right",
  "method-level-1a/two-beat-march": "right",
  "method-level-1a/bass-c-pulse": "left",
  "method-level-1a/bass-c-and-d": "left",
  "method-level-1a/bass-three-steps": "left",
  "method-level-1a/bass-skip": "left",
  "method-level-1a/bass-half-notes": "left",
  "method-level-1a/bass-rest-steps": "left",
  "method-level-1a/bass-c-position": "left",
  "method-level-1a/bass-whole-notes": "lowG",
  "method-level-1a/climb-and-return": "right",
  "method-level-1a/foundation-capstone": "right",
  "technique-level-1a/t1a-001": "right",
  "technique-level-1a/t1a-002": "right",
  "technique-level-1a/t1a-003": "right",
  "technique-level-1a/t1a-004": "right",
  "technique-level-1a/t1a-005": "right",
  "technique-level-1a/t1a-006": "right",
  "technique-level-1a/t1a-007": "right",
  "technique-level-1a/t1a-008": "right",
  "technique-level-1a/t1a-009": "right",
  "technique-level-1a/t1a-010": "right",
  "technique-level-1a/t1a-011": "left",
  "technique-level-1a/t1a-012": "left",
  "technique-level-1a/t1a-013": "left",
  "technique-level-1a/t1a-014": "left",
  "technique-level-1a/t1a-015": "left",
  "technique-level-1a/t1a-016": "left",
  "technique-level-1a/t1a-017": "left",
  "technique-level-1a/t1a-018": "left",
  "technique-level-1a/t1a-019": "left",
  "technique-level-1a/t1a-020": "left"
};

export function exerciseFingers(courseId: string, exercise: Pick<CatalogExercise, "slug" | "expectedNotes">) {
  const position = reviewed[courseId + "/" + exercise.slug];
  const fingers = positions[position];
  if (!fingers) return;
  const hand = position === "right" ? "right" : "left";
  const matches = exercise.expectedNotes.every(note =>
    note.hand === hand && !note.noteNumbers?.length && fingers[note.noteNumber] !== undefined
  );
  return matches ? fingers : undefined;
}
