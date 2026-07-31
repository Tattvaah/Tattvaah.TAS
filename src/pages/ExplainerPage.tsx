import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { TrendChart } from '@/components/ui/TrendChart'
import { cn } from '@/lib/cn'

/**
 * The onboarding experience: what this product is, in five minutes, in business
 * language. No internal terminology appears anywhere on this page.
 */

const STORY = [
  {
    year: 'Two years ago',
    title: 'You wrote the job description',
    body: 'It described the work accurately. You hired well against it. Everyone was happy.',
    health: 'healthy' as const,
    trend: [0.82, 0.83, 0.82, 0.84, 0.83, 0.84],
  },
  {
    year: 'Last year',
    title: 'The business moved',
    body: 'New clients, new technology, new priorities. The work quietly changed shape. The job description did not.',
    health: 'healthy' as const,
    trend: [0.83, 0.82, 0.8, 0.79, 0.78, 0.76],
  },
  {
    year: 'Six months ago',
    title: 'Hiring started missing',
    body: 'Candidates kept passing your interviews and then struggling in the job. Nobody could say exactly why.',
    health: 'watch' as const,
    trend: [0.76, 0.74, 0.71, 0.68, 0.64, 0.6],
  },
  {
    year: 'Today',
    title: 'The gap shows up as cost',
    body: 'Slower delivery. Longer ramp. Good people leaving. It arrives months later, in a different column of the budget.',
    health: 'drifting' as const,
    trend: [0.6, 0.55, 0.5, 0.46, 0.43, 0.41],
  },
]

const QUESTIONS = [
  {
    q: 'What problem does it actually solve?',
    a: 'Roles change faster than the documents that describe them. That gap is invisible day to day, and expensive by the time it shows up. This keeps the description of a role honest as the work moves, and tells you when something meaningful has shifted.',
  },
  {
    q: "Why can't our existing systems do this?",
    a: 'Your HR system records what a role is called and who fills it. Your hiring system tracks candidates through a process. Both assume somebody already knows what the role needs. That assumption is the thing that quietly goes out of date.',
  },
  {
    q: 'How is this different?',
    a: 'It watches one thing continuously: whether what you expect from a role still matches what the business needs. When those separate, you hear about it early — with the reason, and what to do next.',
  },
  {
    q: 'What changes after we start?',
    a: 'Hiring decisions get graded against how people actually performed, so you learn which parts of your process to trust. Managers stop guessing why a team is struggling. And when a role changes, everyone finds out in weeks rather than a year.',
  },
  {
    q: 'Who gets the most from it?',
    a: 'Delivery and engineering leaders who depend on a role they hire for repeatedly. HR leaders who need hiring quality they can defend. Executives who want to know a costly role is a solved problem rather than an ongoing bleed.',
  },
  {
    q: 'What does success look like?',
    a: 'Fewer expensive hiring mistakes. Shorter time to productivity. Fewer surprises at review time. And a clear answer, in your own numbers, to whether it worked.',
  },
]

const NOT = [
  ['Not a hiring system', 'It does not track candidates through a pipeline. It tells you whether the pipeline is selecting the right strengths.'],
  ['Not an HR database', 'It does not store who reports to whom. It keeps what the business needs from a role honest as that changes.'],
  ['Not a competency framework', 'Nothing is filled in from a template. Everything comes from how the work is actually done in your company.'],
  ['Not performance management', 'It never rates a person in general. It looks at whether a role and the conditions around it are set up to succeed.'],
  ['Not a chatbot', 'It does not wait to be asked. It watches continuously and speaks up when something matters.'],
]

const ANALOGIES = [
  ['Like GPS, not a printed map', 'A map was right when it was printed. GPS keeps recalculating as the road changes. Job descriptions are maps; this is the recalculation.'],
  ['Like a forecast, not an almanac', 'Weather updates as conditions move. So should your picture of what a role needs.'],
  ['Like a thermostat, not a thermometer', 'A thermometer tells you the temperature once. A thermostat keeps correcting toward the temperature you want.'],
]

export function ExplainerPage() {
  const [stage, setStage] = useState(0)
  const [openQ, setOpenQ] = useState<number | null>(0)
  const current = STORY[stage]

  return (
    <div className="pb-6">
      <PageHeader
        eyebrow="A five-minute introduction"
        answer="Your roles change. Your job descriptions don't."
        support="That gap is why good hiring quietly stops working. This is a short tour of what this product does about it."
      />

      {/* --- The story --- */}
      <section className="mt-10">
        <h2 className="text-[13px] font-semibold text-muted">How it usually goes</h2>
        <div className="mt-4 rounded-[18px] bg-surface p-5 shadow-card sm:p-6">
          <div className="flex flex-wrap gap-1.5">
            {STORY.map((s, i) => (
              <button
                key={s.year}
                onClick={() => setStage(i)}
                aria-current={i === stage}
                className={cn(
                  'rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors',
                  i === stage ? 'bg-ink text-canvas' : 'bg-surface-2 text-muted hover:text-ink',
                )}
              >
                {s.year}
              </button>
            ))}
          </div>
          <h3 className="mt-5 text-[20px] font-semibold tracking-tight">{current.title}</h3>
          <p className="mt-2 max-w-[54ch] text-[15px] leading-relaxed text-muted">{current.body}</p>
          <TrendChart
            series={current.trend}
            health={current.health}
            height={64}
            className="mt-5"
            ariaLabel={`Illustrative performance for ${current.year}`}
          />
          <p className="mt-2 text-[12px] text-faint">
            What the role produces, over time. Nothing dramatic happens on any single day.
          </p>
          {stage < STORY.length - 1 && (
            <Button variant="ghost" className="mt-4 h-[36px] px-3.5 text-[13px]" onClick={() => setStage(stage + 1)}>
              What happens next <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          )}
          {stage === STORY.length - 1 && (
            <div className="mt-5 rounded-[12px] bg-surface-2 p-4">
              <p className="text-[14px] font-[550]">This is the moment the product exists for.</p>
              <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
                Not the drop — the twelve quiet months before it, when the gap was small enough to fix cheaply and
                nobody could see it.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* --- Before / after --- */}
      <section className="mt-10">
        <h2 className="text-[13px] font-semibold text-muted">What changes</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-[16px] bg-surface-2 p-5">
            <p className="font-mono text-[10.5px] uppercase tracking-wider text-faint">Before</p>
            <ul className="mt-3 space-y-2.5 text-[14px] leading-snug text-muted">
              <li>The role is described once, then left alone.</li>
              <li>Interviews test what mattered two years ago.</li>
              <li>Nobody knows which interview questions actually predict anything.</li>
              <li>When a team struggles, the debate is about people.</li>
              <li>You find out something was wrong when someone resigns.</li>
            </ul>
          </div>
          <div className="rounded-[16px] bg-surface p-5 shadow-card">
            <p className="font-mono text-[10.5px] uppercase tracking-wider text-accent">After</p>
            <ul className="mt-3 space-y-2.5 text-[14px] leading-snug text-ink">
              <li>The role stays current as the work moves.</li>
              <li>Hiring checks are graded against how people actually performed.</li>
              <li>You know which parts of your process to trust, and which to retire.</li>
              <li>When a team struggles, you can see whether it is the people or the conditions.</li>
              <li>You hear about meaningful change in weeks, not after the exit interview.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* --- Questions --- */}
      <section className="mt-10">
        <h2 className="text-[13px] font-semibold text-muted">Questions people ask</h2>
        <div className="mt-3">
          {QUESTIONS.map((item, i) => (
            <div key={item.q} className="border-t border-line first:border-t-0">
              <button
                onClick={() => setOpenQ(openQ === i ? null : i)}
                aria-expanded={openQ === i}
                className="flex w-full items-center gap-3 py-4 text-left"
              >
                <span className="flex-1 text-[15px] font-[550] tracking-tight">{item.q}</span>
                <ChevronDown
                  className={cn('h-4 w-4 flex-none text-faint transition-transform', openQ === i && 'rotate-180')}
                />
              </button>
              {openQ === i && (
                <p className="max-w-[60ch] pb-5 text-[14.5px] leading-relaxed text-muted">{item.a}</p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* --- What it is not --- */}
      <section className="mt-10">
        <h2 className="text-[13px] font-semibold text-muted">What this is not</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {NOT.map(([t, b]) => (
            <div key={t} className="rounded-[14px] bg-surface-2 p-4">
              <p className="text-[14px] font-[550]">{t}</p>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{b}</p>
            </div>
          ))}
        </div>
      </section>

      {/* --- Analogies --- */}
      <section className="mt-10">
        <h2 className="text-[13px] font-semibold text-muted">If it helps to compare</h2>
        <div className="mt-3">
          {ANALOGIES.map(([t, b]) => (
            <div key={t} className="border-t border-line py-4 first:border-t-0">
              <p className="text-[15px] font-[550] tracking-tight">{t}</p>
              <p className="mt-1.5 max-w-[60ch] text-[14px] leading-relaxed text-muted">{b}</p>
            </div>
          ))}
        </div>
      </section>

      {/* --- The worked example --- */}
      <section className="mt-10 rounded-[18px] bg-surface p-5 shadow-card sm:p-6">
        <p className="font-mono text-[10.5px] uppercase tracking-wider text-faint">A worked example</p>
        <h2 className="mt-2 text-[20px] font-semibold tracking-tight">
          One role, eighteen months, in your workspace
        </h2>
        <p className="mt-2.5 max-w-[58ch] text-[15px] leading-relaxed text-muted">
          The demonstration workspace follows a real-shaped story: a services firm launched a generative AI unit, the
          engineering role changed underneath it, hiring kept selecting for the old shape, and good people started
          leaving over a missing piece of tooling. You can see how it was spotted, what was suggested, who approved
          it, and what happened next.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link to="/roles/genai">
            <Button>
              Open the example role <ChevronRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link to="/roles/genai/hiring">
            <Button variant="ghost">See hiring accuracy</Button>
          </Link>
        </div>
      </section>

      {/* --- Takeaways --- */}
      <section className="mt-10">
        <h2 className="text-[13px] font-semibold text-muted">Three things worth remembering</h2>
        <ol className="mt-3">
          {[
            ['Roles drift. Documents don’t.', 'The description stays still while the work moves. The gap between them is where hiring quality goes.'],
            ['The cost arrives late, somewhere else.', 'It shows up as slow delivery and resignations months later — which is why nobody connects it back.'],
            ['A prediction you never check is just a guess.', 'Every hire is a prediction. Grading it against what actually happened is how a process gets better instead of just older.'],
          ].map(([t, b], i) => (
            <li key={t} className="flex gap-4 border-t border-line py-4 first:border-t-0">
              <span className="font-mono text-[13px] text-faint">{i + 1}</span>
              <div>
                <p className="text-[15px] font-[550] tracking-tight">{t}</p>
                <p className="mt-1.5 max-w-[58ch] text-[14px] leading-relaxed text-muted">{b}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-10 flex flex-wrap gap-2">
        <Link to="/">
          <Button>
            See your roles <ChevronRight className="h-4 w-4" />
          </Button>
        </Link>
        <Link to="/roles/new">
          <Button variant="ghost">Add a role</Button>
        </Link>
      </div>
    </div>
  )
}
