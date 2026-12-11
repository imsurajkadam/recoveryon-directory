import { providerCareItems, providerSpecialties, providerInsuranceLabels } from "@/lib/provider-display";
import type { Provider } from "@/lib/types";

// Plain-language descriptions of each kind of care, so a family member can tell at a glance what a
// listing's care types mean day to day. Time ranges are typical figures (ASAM levels of care and
// common program lengths); every card tells readers to confirm the program's own schedule.
const EXPECTATIONS: Record<string, { title: string; what: string; time: string; href?: string }> = {
  detox: { title: "Detox (withdrawal management)", what: "Doctors and nurses help you stop drinking or using safely and treat withdrawal symptoms. Detox is the first step, not the whole treatment, so ask what care comes next.", time: "Usually a few days to about a week", href: "/care/medical-detox" },
  inpatient: { title: "Inpatient care", what: "Round-the-clock medical and psychiatric care for people who need close monitoring, usually in a hospital unit.", time: "Often several days to a few weeks" },
  hospital: { title: "Hospital-based care", what: "Care given in or by a hospital, such as a psychiatric unit, a medical detox unit or a hospital outpatient clinic.", time: "Depends on the program" },
  residential: { title: "Residential treatment", what: "You live at the program and take part in therapy, groups and activities every day, with staff on site day and night.", time: "Often about 30 to 90 days", href: "/care/treatment-centers" },
  php: { title: "Partial hospitalization (PHP)", what: "Day treatment: you spend most of the day in the program, usually five days a week, and sleep at home or in sober housing.", time: "Usually 20 or more hours a week", href: "/care/outpatient-programs" },
  iop: { title: "Intensive outpatient (IOP)", what: "Several group and individual sessions each week while you keep living at home and, for many people, working or going to school.", time: "Usually at least 9 hours a week, often 3 days a week", href: "/care/outpatient-programs" },
  outpatient: { title: "Outpatient care", what: "Regular appointments, such as weekly counseling, group sessions or medication visits, while you live at home.", time: "Usually fewer than 9 hours a week", href: "/care/outpatient-programs" },
  telehealth: { title: "Telehealth", what: "Sessions by video or phone, so you can get care from home. Ask whether your state and your insurance allow it.", time: "Scheduled like in-person visits" },
  "sober-living": { title: "Sober living", what: "A shared home with house rules and peer support for people in recovery. It is housing, not treatment, and many residents also attend outpatient care.", time: "Often several months, at your own pace", href: "/care/sober-living" },
  "mental-health": { title: "Mental health care", what: "Care for conditions such as depression, anxiety, trauma and bipolar disorder, sometimes alongside substance use treatment.", time: "Depends on the program" },
  therapy: { title: "Counseling and therapy", what: "One-on-one, group or family sessions with a licensed counselor or therapist.", time: "Often weekly sessions" },
  "recovery-support": { title: "Recovery coaching and support", what: "Peer coaches and support services that help you stay on track during or after treatment.", time: "Ongoing, as long as it helps" },
};

/** Up to three "what to expect" cards for the listing's own care types, in the order the listing gives them. */
export function careExpectations(provider: Provider) {
  return providerCareItems(provider).map((item) => EXPECTATIONS[item.key]).filter(Boolean).slice(0, 3);
}

/** Questions worth asking on the first call, chosen from what this listing offers. */
export function questionsToAsk(provider: Provider) {
  const keys = new Set(providerCareItems(provider).map((item) => item.key));
  const { populations, focus } = providerSpecialties(provider);
  const text = [...focus, ...provider.therapies, ...provider.treatmentTypes, ...provider.levelsOfCare].join(" ").toLowerCase();
  const insurance = providerInsuranceLabels(provider).filter((item) => item !== "Self-pay");
  const questions = [
    "Do you have an opening, and how soon could I start?",
    insurance.length
      ? "Are you in network with my insurance plan, and what would I pay after insurance?"
      : "What would treatment cost if I pay myself, and do you offer a payment plan?",
    keys.has("detox") ? "Are doctors or nurses on site around the clock during detox?" : null,
    keys.has("residential") ? "How long do most people stay, and how can family visit or call?" : null,
    keys.has("iop") || keys.has("php") ? "Which days and hours are the sessions, and are evening times available?" : null,
    /buprenorphine|naltrexone|methadone|medication-assisted|\bmat\b/.test(text) ? "Do you prescribe or continue medication such as buprenorphine or naltrexone?" : null,
    populations.includes("Teens") ? "How do you handle school and family involvement for teens?" : null,
    /co-occurring|mental health/.test(text) ? "Do you treat mental health and substance use together?" : null,
    "Who will I see: doctors, nurses, licensed therapists or counselors?",
    "What happens when the program ends? Do you help plan next steps?",
  ].filter((question): question is string => Boolean(question));
  return questions.slice(0, 7);
}
