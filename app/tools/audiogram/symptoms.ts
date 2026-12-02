// Case-history symptom checklist, shared by the audiogram form and the printable case history.
export const SYMPTOM_GROUPS: { label: string; key: string; opts: string[] }[] = [
  { label: "Ear block", key: "Ear Block", opts: ["R", "L", "B"] },
  { label: "Ear pain", key: "Ear Pain", opts: ["R", "L", "B"] },
  { label: "Ear discharge", key: "Ear Discharge", opts: ["R", "L", "B"] },
  { label: "Hearing loss", key: "Hearing Loss", opts: ["R", "L", "B"] },
  { label: "Tinnitus", key: "Tinnitus", opts: ["R", "L", "B"] },
  { label: "Aural fullness", key: "Aural Fullness", opts: ["R", "L", "B"] },
  { label: "Hyperacusis", key: "Hyperacusis", opts: ["R", "L", "B"] },
  { label: "Trauma", key: "Trauma", opts: ["R", "L", "B"] },
  { label: "Vertigo", key: "Vertigo", opts: ["+", "-"] },
  { label: "Difficulty in noise", key: "Speech in Noise", opts: ["+", "-"] },
  { label: "Difficulty in quiet", key: "Speech in Quiet", opts: ["+", "-"] },
]

export const symptomValue = (key: string, opt: string) => (opt === "+" || opt === "-" ? `${key}${opt}` : `${key}-${opt}`)

// The option picked for a group, or "" when the question was not answered.
export function symptomAnswer(symptoms: string[], g: { key: string; opts: string[] }) {
  return g.opts.find(o => symptoms.includes(symptomValue(g.key, o))) ?? ""
}
