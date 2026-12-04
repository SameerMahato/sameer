import TimelineComponent07, { type ExperienceStep } from "@/components/ui/shadcn-studio-timeline-component-07";

/** Current role and education (education from the résumé). Most recent first. */
const steps: ExperienceStep[] = [
  {
    id: "01",
    company: "Krescent IT Labs Pvt. Ltd.",
    role: "iOS Developer",
    period: "August 2026 – ",
    status: { text: "Present", tone: "positive" },
    stack: [],
    description: "E43, Phase-8, Industrial Area, Sahibzada Ajit Singh Nagar, Punjab 160071",
  },
  {
    id: "02",
    company: "Lovely Professional University",
    role: "B.Tech, Computer Science & Engineering",
    period: "Graduated June 2026",
    stack: ["Computer Science", "Data Structures", "Algorithms"],
    achievement: "CGPA 7.3 out of 10",
    description:
      "Bachelor of Technology in Computer Science and Engineering in Punjab, India. Alongside the degree I built native iOS apps with SwiftUI, UIKit and Firebase.",
  },
  {
    id: "03",
    company: "Star International School",
    role: "Intermediate (12th)",
    period: "Completed March 2021",
    stack: [],
    achievement: "Scored 77%",
    description: "Higher secondary education in Ranchi, Jharkhand.",
  },
];

export default function EducationJourney() {
  return (
    <TimelineComponent07
      className="edu-journey"
      eyebrow="// Work and education"
      headingId="education-heading"
      headingClassName="works__title"
      heading={
        <>
          <span>Career</span>
          <span className="works__title-accent">Journey</span>
        </>
      }
      data={steps}
    />
  );
}
