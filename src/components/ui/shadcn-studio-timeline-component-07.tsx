"use client"

import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react"

import {
  type MotionValue,
  LazyMotion,
  domAnimation,
  m,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react"

import { cn } from "@/lib/utils"

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

export interface ExperienceStep {
  id: string
  /** Picture for the tile. Without one, the tile shows the company's initials. */
  logo?: string
  /** Short text for the tile, when initials would not make sense. */
  mark?: string
  company: string
  role: string
  period: string
  status?: { text: string; tone: "positive" | "accent" }
  stack: string[]
  achievement?: string
  description?: string
}

export interface TimelineComponent07Props {
  /** Steps shown on the timeline, from top to bottom. */
  data: ExperienceStep[]
  /** Small italic label shown above the heading. */
  eyebrow?: string
  heading?: ReactNode
  headingId?: string
  headingClassName?: string
  className?: string
}

/* -------------------------------------------------------------------------- */
/*  Local UI primitives (kept in this file so the block is fully standalone)  */
/* -------------------------------------------------------------------------- */

const Badge = ({ className, ...props }: ComponentProps<"span">) => (
  <span
    data-slot="badge"
    className={cn(
      "inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border border-transparent bg-secondary px-2 py-0.5 text-xs font-medium whitespace-nowrap text-secondary-foreground",
      className
    )}
    {...props}
  />
)

/* Drawn here instead of loaded from another site, so nothing external is requested. */
const Icon = ({ name }: { name: "calendar" | "medal" | "speaker" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="size-6 shrink-0 text-primary"
  >
    {name === "calendar" && (
      <>
        <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
        <path d="M8 3v4M16 3v4M3.5 10h17" />
      </>
    )}
    {name === "medal" && (
      <>
        <circle cx="12" cy="14.5" r="6" />
        <path d="M8.5 9.6 6 3.5h4l2 4.8M15.5 9.6 18 3.5h-4l-2 4.8" />
      </>
    )}
    {name === "speaker" && (
      <path d="M4 10v4h3l8 5V5l-8 5H4ZM18.5 9a4.5 4.5 0 0 1 0 6" />
    )}
  </svg>
)

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((word) => /^[A-Z]/.test(word))
    .slice(0, 3)
    .map((word) => word[0])
    .join("")

/* -------------------------------------------------------------------------- */
/*  Scroll-animated timeline                                                  */
/* -------------------------------------------------------------------------- */

interface TimelineAnimateEntry {
  index: string
  content: ReactNode
}

// How much higher the content sits compared to its index marker, in pixels
const CONTENT_LIFT = 10
const LINE_GAP = 28

type Segment = { start: number; end: number }

type TimelineAnimateRowProps = TimelineAnimateEntry & {
  isLast: boolean
  /** False until the page's scripts run, and for visitors who prefer reduced motion. */
  animate: boolean
  rowRef: (node: HTMLLIElement | null) => void
  indexRef: (node: HTMLDivElement | null) => void
}

const TimelineAnimateRow = ({
  index,
  content,
  isLast,
  animate,
  rowRef,
  indexRef,
}: TimelineAnimateRowProps) => {
  const localRowRef = useRef<HTMLLIElement>(null)

  const { scrollYProgress } = useScroll({
    target: localRowRef,
    // Fully readable soon after it comes on screen: text left part-faded is hard to read.
    offset: ["start 95%", "start 80%"],
  })

  const progress = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 20,
    mass: 0.5,
  })
  const opacity = useTransform(progress, [0, 1], [0, 1])
  const y = useTransform(progress, [0, 1], [32, 0])
  const contentY = useTransform(
    progress,
    [0, 1],
    [32 - CONTENT_LIFT, -CONTENT_LIFT]
  )

  return (
    <li
      ref={(node) => {
        localRowRef.current = node
        rowRef(node)
      }}
      className={cn("relative", !isLast && "pb-10 sm:pb-16")}
    >
      <m.div
        ref={indexRef}
        style={animate ? { opacity, y } : undefined}
        aria-hidden="true"
        className="absolute left-7 w-fit -translate-x-1/2 px-1 text-center text-lg font-semibold text-muted-foreground sm:left-9 sm:text-xl"
      >
        {index}
      </m.div>
      <m.div
        style={animate ? { opacity, y: contentY } : undefined}
        className="min-w-0 pl-16 sm:pl-20"
      >
        {content}
      </m.div>
    </li>
  )
}

const TimelineAnimateSegment = ({
  start,
  end,
  animate,
  revealed,
}: {
  start: number
  end: number
  animate: boolean
  revealed: MotionValue<number>
}) => {
  const height = useTransform(revealed, (value) =>
    Math.min(Math.max(value - start, 0), end - start)
  )

  return (
    <div
      aria-hidden="true"
      style={{ top: start, height: end - start }}
      className="absolute left-7 w-0.5 -translate-x-1/2 overflow-hidden bg-transparent sm:left-9"
    >
      <m.div
        style={{ height: animate ? height : end - start }}
        className="absolute inset-x-0 top-0 w-0.5 rounded-full bg-border"
      />
    </div>
  )
}

const TimelineAnimate = ({
  data,
  className,
}: {
  data: TimelineAnimateEntry[]
  className?: string
}) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLOListElement>(null)
  const rowNodes = useRef<Array<HTMLLIElement | null>>([])
  const indexNodes = useRef<Array<HTMLDivElement | null>>([])
  const [segments, setSegments] = useState<Segment[]>([])
  const reduced = useReducedMotion()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const animate = mounted && !reduced

  useEffect(() => {
    const contentNode = contentRef.current

    if (!contentNode) return

    const measure = () => {
      const containerTop = contentNode.getBoundingClientRect().top

      const bounds = rowNodes.current
        .map((rowNode, nodeIndex) =>
          rowNode ? { rowNode, indexNode: indexNodes.current[nodeIndex] } : null
        )
        .filter(
          (
            entry
          ): entry is { rowNode: HTMLLIElement; indexNode: HTMLDivElement } =>
            !!entry?.indexNode
        )
        .map(({ rowNode, indexNode }) => {
          const top = rowNode.getBoundingClientRect().top - containerTop
          const height = indexNode.getBoundingClientRect().height

          return { top, bottom: top + height }
        })

      if (!bounds.length) return

      let cursor = 0
      const nextSegments: Segment[] = []

      bounds.forEach((bound) => {
        nextSegments.push({
          start: cursor,
          end: Math.max(cursor, bound.top - LINE_GAP),
        })
        cursor = bound.bottom + LINE_GAP
      })

      setSegments(nextSegments)
    }

    measure()

    const observer = new ResizeObserver(measure)

    observer.observe(contentNode)

    return () => observer.disconnect()
  }, [data.length])

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start 80%", "end 80%"],
  })

  const totalHeight = segments.at(-1)?.end ?? 0
  const revealed = useTransform(scrollYProgress, [0, 1], [0, totalHeight])

  return (
    // Only the animation features this timeline uses are downloaded, not the whole library.
    <LazyMotion features={domAnimation} strict>
    <div ref={containerRef} className={cn("relative w-full", className)}>
      <ol ref={contentRef} className="relative list-none">
        <li aria-hidden="true" className="h-16 sm:h-24" />

        {data.map((item, itemIndex) => (
          <TimelineAnimateRow
            key={item.index}
            {...item}
            isLast={itemIndex === data.length - 1}
            animate={animate}
            rowRef={(node) => {
              rowNodes.current[itemIndex] = node
            }}
            indexRef={(node) => {
              indexNodes.current[itemIndex] = node
            }}
          />
        ))}
      </ol>

      {/* The line sits beside the list, not inside it: a list may only contain its items. */}
      {segments.map((segment, segmentIndex) => (
        <TimelineAnimateSegment
          key={segmentIndex}
          start={segment.start}
          end={segment.end}
          animate={animate}
          revealed={revealed}
        />
      ))}
    </div>
    </LazyMotion>
  )
}

/* -------------------------------------------------------------------------- */
/*  Experience card                                                           */
/* -------------------------------------------------------------------------- */

const ExperienceCard = ({
  logo,
  mark,
  company,
  role,
  period,
  status,
  stack,
  achievement,
  description,
}: Omit<ExperienceStep, "id">) => {
  return (
    <div className="space-y-4">
      <div className="mb-2 flex gap-3 sm:items-center">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-md bg-muted sm:size-13.5">
          {logo ? (
            <img
              src={logo}
              alt={`${company} logo`}
              loading="lazy"
              className="size-8 sm:size-9"
            />
          ) : (
            <span aria-hidden="true" className="text-sm font-semibold text-primary">
              {mark ?? initials(company)}
            </span>
          )}
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{company}</p>
          <h3 className="text-lg font-semibold text-foreground sm:text-2xl">{role}</h3>
        </div>
      </div>

      <div className="space-y-3 text-sm text-foreground sm:text-base">
        <p className="flex items-center gap-2">
          <Icon name="calendar" />
          <span>
            {period}
            {status && (
              <span
                className={cn(
                  "ml-1 font-medium",
                  status.tone === "positive"
                    ? "text-primary"
                    : "text-muted-foreground"
                )}
              >
                {status.text}
              </span>
            )}
          </span>
        </p>

        {stack.length > 0 && (
          <div className="flex gap-2 sm:items-center">
            <Icon name="medal" />
            <ul aria-label="Topics" className="flex flex-wrap items-center gap-2">
              {stack.map((tech) => (
                <li key={tech}>
                  <Badge className="h-5.5 rounded-full bg-muted text-foreground">
                    {tech}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        )}

        {achievement && (
          <p className="flex items-start gap-2">
            <Icon name="speaker" />
            <span className="text-base font-semibold">{achievement}</span>
          </p>
        )}
      </div>

      {description && <p className="max-w-145 text-muted-foreground">{description}</p>}
    </div>
  )
}

const TimelineComponent07 = ({
  data,
  eyebrow = "// Stacks & Experience",
  heading = "Where I’m good and where I learned from",
  headingId,
  headingClassName,
  className,
}: TimelineComponent07Props) => {
  return (
    <section className={cn("bg-background py-8 sm:py-16 lg:py-24", className)} aria-labelledby={headingId}>
      <div className="mx-auto max-w-3xl space-y-8 px-4 sm:px-6 lg:space-y-8 lg:px-8">
        <div className="space-y-2">
          <p className="text-lg font-medium text-primary italic sm:text-xl">
            {eyebrow}
          </p>
          <h2 id={headingId} className={headingClassName ?? "text-2xl font-semibold sm:text-3xl lg:text-4xl"}>
            {heading}
          </h2>
        </div>
        <TimelineAnimate
          data={data.map(({ id, ...step }) => ({
            index: id,
            content: <ExperienceCard {...step} />,
          }))}
        />
      </div>
    </section>
  )
}

export default TimelineComponent07
