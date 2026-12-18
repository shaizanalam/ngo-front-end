export const STATS_DATA = [
  {
    id: "lifetime",
    value: "₹0",
    label: "Total Lifetime Raised",
  },
  {
    id: "month",
    value: "₹0",
    label: "Raised This Month",
  },
  {
    id: "logs",
    value: "0",
    label: "Verified Rescue Logs",
  },
  {
    id: "audited",
    value: "100%",
    label: "Ledger Audited Bills",
  },
]

export const MISSION_CARDS = [
  {
    eyebrow: "Rapid Field Dispatch",
    title: "Real-Time Emergency Animal Triage",
    copy: "Citizens report injured or abandoned animals with live GPS coordinates and photos. Nearby verified volunteers dispatch immediately for on-spot first aid or safe ambulance transport.",
    footer: "Every distress call triggers instant coordination across responders.",
    image:
      "https://images.unsplash.com/photo-1516734212186-a967f81ad0d7?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80",
    imageAlt: "Veterinary care and rapid animal triage",
  },
  {
    eyebrow: "Audited Medical Ledger",
    title: "100% Ledger-Verified Medical Accounting",
    copy: "Every rupee donated is tracked against verified clinic bills, medication invoices, and recovery milestones—building unshakeable trust between donors, volunteers, and communities.",
    footer: "Radical transparency turns compassion into measurable lives saved.",
    image:
      "https://images.unsplash.com/photo-1522276498395-f4f68f7f8454?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80",
    imageAlt: "Rescued dog cared for by community volunteers",
  },
]

export const PROGRAMS_DATA = [
  {
    badge: "24/7 SOS Grid",
    title: "Rescues & Ambulance Dispatch",
    description:
      "Swift emergency response for road-accident victims, critical trauma, and distressed strays across local zones.",
    icon: "ambulance" as const,
  },
  {
    badge: "Rehab Care",
    title: "Recovery Home & Foster Care",
    description:
      "Pre- and post-operative boarding, wound dressing, and safe rehabilitation before release or adoption.",
    icon: "home" as const,
  },
  {
    badge: "Preventive Care",
    title: "Sterilization & Vaccination Drives",
    description:
      "Humane ABC population stabilization and anti-rabies / parvo / distemper immunization drives.",
    icon: "syringe" as const,
  },
  {
    badge: "Daily Nourishment",
    title: "Feeding & Water Bowl Drives",
    description:
      "Organizing regular nutrition routes and clean summer hydration stations for neighborhood strays.",
    icon: "bowl" as const,
  },
  {
    badge: "Night Safety",
    title: "Reflective Collar Drives",
    description:
      "Equipping street dogs with high-visibility reflective collars to prevent nighttime highway and street accidents.",
    icon: "sparkle" as const,
  },
  {
    badge: "Forever Homes",
    title: "Adoption & Community Awareness",
    description:
      "Matching healed rescues with loving forever families and educating communities on compassionate coexistence.",
    icon: "heart" as const,
  },
]

export const PROCESS_STEPS = [
  {
    step: "Step 01",
    title: "Report & Dispatch",
    description:
      "A citizen logs an SOS alert with GPS location and photos; nearest verified volunteers are notified immediately.",
  },
  {
    step: "Step 02",
    title: "Emergency Medical Care",
    description:
      "Responders provide on-spot stabilization and transport critical animals to partner veterinary clinics.",
  },
  {
    step: "Step 03",
    title: "Recovery & Rehab",
    description:
      "Animals heal in monitored foster or recovery setups with full clinical updates and verified expense records.",
  },
  {
    step: "Step 04",
    title: "Adopt or Safe Release",
    description:
      "Friendly rescues find forever homes via adoption, while sterilized community animals return safely to their territory.",
  },
]

export const INVOLVEMENT_CARDS = [
  {
    id: "adopt",
    title: "Adopt & Report SOS",
    description:
      "Spot an injured stray or ready to open your home to a healed rescue? Sign up to broadcast GPS SOS alerts or connect on the feed.",
    cta: "Create Citizen Account",
    action: "register" as const,
  },
  {
    id: "volunteer",
    title: "Volunteer With Us",
    description:
      "Assist with field rescues, foster recovery, feeding drives, or outreach. Applications stay on standard User access until admin verification.",
    cta: "Apply as Volunteer",
    action: "volunteer" as const,
  },
  {
    id: "donate",
    title: "Donate & Sponsor Care",
    description:
      "Fund surgeries, vaccinations, and recovery meals with full FIFO ledger transparency and verified hospital receipts.",
    cta: "Support a Medical Case",
    action: "login" as const,
  },
]

export const STORIES_DATA = [
  {
    quote:
      "Found limping near a busy intersection, Max received timely fracture care and walked comfortably within six weeks before finding a loving home.",
    author: "Max — Orthopedic Recovery",
    tag: "Adopted Rescue Story",
  },
  {
    quote:
      "Early emergency reporting and round-the-clock IV fluid support helped Luna pull through severe parvovirus and thrive in foster care.",
    author: "Luna — Parvo Survivor",
    tag: "Medical Recovery Story",
  },
  {
    quote:
      "Community feeding, sterilization, and a reflective collar transformed Bella’s neighborhood safety—proving small local actions save lives.",
    author: "Bella — Night Collar & Care",
    tag: "Community Welfare Story",
  },
]

export const FAQ_DATA = [
  {
    q: "What should I do if I spot an injured or sick street animal?",
    a: 'Sign in and tap "Raise Emergency SOS" from the feed (or use Report SOS here). Share clear photos, a 10-digit contact number, and your GPS location so nearby verified volunteers and admins can coordinate dispatch.',
  },
  {
    q: "How does volunteer registration and verification work?",
    a: "Anyone can apply directly from this page or from their Profile. New applicants start with standard User access while an admin reviews and verifies their application before Volunteer dispatch permissions are enabled.",
  },
  {
    q: "How are donations tracked and accounted for?",
    a: "Donations are logged on the RescuePulse ledger and allocated transparently to verified medical bills, surgeries, and recovery updates with clinic receipts visible on the feed.",
  },
  {
    q: "Can I help even if I cannot foster or donate money?",
    a: "Yes! You can raise SOS alerts for animals in distress, join feeding or reflective-collar drives as a volunteer, or share urgent adoption and recovery stories in your neighborhood.",
  },
]
