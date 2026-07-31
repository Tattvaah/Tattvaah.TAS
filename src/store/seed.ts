import type { Database } from '@/types'

/**
 * The demonstration workspace.
 *
 * One organisation, one flagship role, and a complete eighteen-month story:
 * the business launched a GenAI unit, the work changed, hiring assumptions went
 * stale, evidence accumulated, the change was detected and reviewed, and hiring
 * quality recovered. Staff names are fictional.
 */

const DAY = 86_400_000
const now = Date.now()
const ago = (days: number) => new Date(now - days * DAY).toISOString()

export function buildSeed(): Database {
  return {
    version: 1,

    org: {
      id: 'org_hm',
      name: 'Happiest Minds Technologies',
      industry: 'IT & digital engineering services',
      headcount: 5600,
      units: [
        { id: 'bu_genai', name: 'Generative AI Business Services', head: 'Ravi Venkatesan' },
        { id: 'bu_pes', name: 'Product & Digital Engineering', head: 'Anjali Rao' },
        { id: 'bu_ims', name: 'Infrastructure & Security', head: 'Deepak Nair' },
      ],
    },

    users: [
      {
        id: 'u_demo',
        email: 'demo@happiestminds.com',
        name: 'Arjun Menon',
        title: 'Delivery Head, GenAI Business Services',
        initials: 'AM',
        orgId: 'org_hm',
        role: 'admin',
      },
      {
        id: 'u_riyer',
        email: 'r.iyer@happiestminds.com',
        name: 'Rohit Iyer',
        title: 'Engineering Manager',
        initials: 'RI',
        orgId: 'org_hm',
        role: 'manager',
      },
      {
        id: 'u_amehta',
        email: 'a.mehta@happiestminds.com',
        name: 'Aditi Mehta',
        title: 'Talent Acquisition Lead',
        initials: 'AD',
        orgId: 'org_hm',
        role: 'reviewer',
      },
      {
        id: 'u_rven',
        email: 'r.venkatesan@happiestminds.com',
        name: 'Ravi Venkatesan',
        title: 'Head, GenAI Business Services',
        initials: 'RV',
        orgId: 'org_hm',
        role: 'viewer',
      },
    ],

    roles: [
      {
        id: 'genai',
        orgId: 'org_hm',
        unitId: 'bu_genai',
        name: 'Senior GenAI Engineer',
        health: 'drifting',
        summary:
          'Results are slipping below what this role should produce — most likely the conditions, not the people.',
        reason:
          'Since the GenAI unit launched, this role has shifted from building models to shipping and evaluating LLM systems. Hiring still selects for the old shape, and the team has no shared evaluation environment — so new joiners take far longer to become productive.',
        owner: 'Rohit Iyer',
        stakeholders: ['Arjun Menon', 'Aditi Mehta', 'Ravi Venkatesan'],
        openings: 4,
        seats: 11,
        lastCheckedISO: ago(0.1),
        trend: [0.78, 0.79, 0.77, 0.78, 0.76, 0.72, 0.68, 0.62, 0.56, 0.5, 0.45, 0.42],
        trendLabels: ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'],
        likelyCause: 'conditions',
        hiringAccuracy: 73,
        hiringPredicted: [0.86, 0.86, 0.86, 0.86, 0.86, 0.86, 0.86, 0.86],
        hiringActual: [0.84, 0.86, 0.85, 0.8, 0.72, 0.66, 0.6, 0.57],
        demands: [
          {
            id: 'd1',
            text: 'Turns a vague product ask into a shipped GenAI feature',
            note: 'The single clearest difference between strong and typical performers',
            confidence: 'high',
            weight: 0.95,
            addedISO: ago(410),
          },
          {
            id: 'd2',
            text: 'Debugs a failing model pipeline under delivery pressure',
            note: 'Observed repeatedly in incident reviews across four accounts',
            confidence: 'high',
            weight: 0.9,
            addedISO: ago(410),
          },
          {
            id: 'd3',
            text: 'Designs evaluation for a task with no obvious right answer',
            note: 'Became essential after the unit moved to LLM delivery',
            confidence: 'moderate',
            weight: 0.82,
            addedISO: ago(96),
          },
          {
            id: 'd4',
            text: 'Explains model behaviour to a client stakeholder',
            note: 'Newly important — client-facing work grew this year',
            confidence: 'moderate',
            weight: 0.7,
            addedISO: ago(96),
          },
          {
            id: 'd5',
            text: 'Keeps three delivery teams aligned on shared components',
            note: 'Drives retention more than day-to-day output',
            confidence: 'low',
            weight: 0.4,
            addedISO: ago(410),
          },
        ],
        constraints: [
          {
            id: 'c1',
            text: 'No shared staging environment for model evaluation',
            note: 'Every new joiner builds their own; ramp is roughly three weeks longer than it should be',
            status: 'fix',
            owner: 'Rohit Iyer',
          },
          {
            id: 'c2',
            text: 'On-call rotation overlaps delivery sprints',
            note: 'Refined last quarter; watching whether it still costs focus',
            status: 'watching',
            owner: 'Arjun Menon',
          },
          {
            id: 'c3',
            text: 'Evaluation codebase has a clear owner',
            note: 'Kept as-is — this one is working',
            status: 'kept',
            owner: 'Rohit Iyer',
          },
          {
            id: 'c4',
            text: 'Client data access approvals take 9 days on average',
            note: 'Blocks the first useful contribution for most new hires',
            status: 'fix',
            owner: 'Deepak Nair',
          },
        ],
        checks: [
          {
            id: 'h1',
            question: 'Can they debug a failing pipeline?',
            note: 'Predictions are matching real performance',
            trust: 'trusted',
            accuracy: 91,
            sampleSize: 11,
          },
          {
            id: 'h2',
            question: 'System design under ambiguity',
            note: 'Candidates who pass this are underperforming once they start',
            trust: 'slipping',
            accuracy: 48,
            sampleSize: 9,
          },
          {
            id: 'h3',
            question: 'Can they design an evaluation for a fuzzy task?',
            note: 'Added in May; early results look strong',
            trust: 'trusted',
            accuracy: 83,
            sampleSize: 6,
          },
        ],
      },
      {
        id: 'data',
        orgId: 'org_hm',
        unitId: 'bu_pes',
        name: 'Data Engineer',
        health: 'watch',
        summary: 'Steady — but hiring confidence has reduced slightly this quarter.',
        reason:
          'Delivery is holding. Two of the last five hires are ramping more slowly than expected, which has pulled hiring confidence down a few points.',
        owner: 'Anjali Rao',
        stakeholders: ['Arjun Menon'],
        openings: 2,
        seats: 8,
        lastCheckedISO: ago(1.1),
        trend: [0.74, 0.75, 0.74, 0.76, 0.75, 0.74, 0.73, 0.72, 0.71, 0.7, 0.69, 0.69],
        trendLabels: ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'],
        likelyCause: 'reading',
        hiringAccuracy: 81,
        hiringPredicted: [0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85],
        hiringActual: [0.86, 0.85, 0.84, 0.82, 0.81, 0.79, 0.78, 0.78],
        demands: [
          {
            id: 'dd1',
            text: 'Builds reliable pipelines that survive schema change',
            note: 'Consistent across every strong performer',
            confidence: 'high',
            weight: 0.92,
            addedISO: ago(380),
          },
          {
            id: 'dd2',
            text: 'Diagnoses data quality issues from downstream symptoms',
            note: 'Separates strong from typical',
            confidence: 'high',
            weight: 0.85,
            addedISO: ago(380),
          },
        ],
        constraints: [
          {
            id: 'dc1',
            text: 'Warehouse access requires two approvals',
            note: 'Adds about a week to onboarding',
            status: 'watching',
            owner: 'Anjali Rao',
          },
        ],
        checks: [
          {
            id: 'dh1',
            question: 'Can they trace a data quality issue to its source?',
            note: 'Holding steady',
            trust: 'trusted',
            accuracy: 88,
            sampleSize: 14,
          },
        ],
      },
      {
        id: 'design',
        orgId: 'org_hm',
        unitId: 'bu_pes',
        name: 'Product Designer',
        health: 'healthy',
        summary: 'Aligned — the people we pick are performing as expected. Nothing needs you.',
        reason:
          'What the business needs from this role has been stable for a year, and hiring has matched it closely.',
        owner: 'Anjali Rao',
        stakeholders: ['Arjun Menon'],
        openings: 0,
        seats: 6,
        lastCheckedISO: ago(0.2),
        trend: [0.81, 0.82, 0.83, 0.82, 0.84, 0.83, 0.84, 0.85, 0.84, 0.85, 0.86, 0.85],
        trendLabels: ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'],
        likelyCause: 'reading',
        hiringAccuracy: 94,
        hiringPredicted: [0.88, 0.88, 0.88, 0.88, 0.88, 0.88, 0.88, 0.88],
        hiringActual: [0.87, 0.89, 0.9, 0.89, 0.91, 0.9, 0.92, 0.91],
        demands: [
          {
            id: 'pd1',
            text: 'Turns an unclear brief into a testable interface',
            note: 'Seen in every strong performer',
            confidence: 'high',
            weight: 0.9,
            addedISO: ago(400),
          },
        ],
        constraints: [
          {
            id: 'pc1',
            text: 'Research participants are easy to recruit',
            note: 'Kept — a genuine advantage',
            status: 'kept',
            owner: 'Anjali Rao',
          },
        ],
        checks: [
          {
            id: 'ph1',
            question: 'Can they defend a design decision with evidence?',
            note: 'Strongest predictor we have',
            trust: 'trusted',
            accuracy: 94,
            sampleSize: 12,
          },
        ],
      },
    ],

    timeline: [
      {
        id: 'tl1',
        roleId: 'genai',
        whenISO: ago(430),
        kind: 'business',
        title: 'GenAI Business Services unit launched',
        detail:
          'A dedicated unit was created to take generative AI work to enterprise clients. Initial staffing came from existing ML teams.',
      },
      {
        id: 'tl2',
        roleId: 'genai',
        whenISO: ago(410),
        kind: 'review',
        title: 'Role first described',
        detail:
          'The role was written up from how the strongest engineers in the unit actually worked, rather than from a template.',
      },
      {
        id: 'tl3',
        roleId: 'genai',
        whenISO: ago(300),
        kind: 'business',
        title: 'Two enterprise LLM programmes won',
        detail:
          'Client commitments shifted the unit from model building toward shipping and evaluating LLM systems in production.',
      },
      {
        id: 'tl4',
        roleId: 'genai',
        whenISO: ago(210),
        kind: 'hire',
        title: 'Four engineers hired against the original description',
        detail:
          'All four passed the system design assessment comfortably. Two are now rated below expectation by their leads.',
      },
      {
        id: 'tl5',
        roleId: 'genai',
        whenISO: ago(150),
        kind: 'detection',
        title: 'Results began separating from expectation',
        detail:
          'Output for the role started falling below what its people and conditions should produce. The gap was small at first.',
      },
      {
        id: 'tl6',
        roleId: 'genai',
        whenISO: ago(96),
        kind: 'change',
        title: 'What the business needs was updated',
        detail:
          'Two new expectations were added: designing evaluation for open-ended tasks, and explaining model behaviour to clients.',
      },
      {
        id: 'tl7',
        roleId: 'genai',
        whenISO: ago(64),
        kind: 'exit',
        title: 'A strong performer resigned',
        detail:
          'Exit conversation traced the decision to weeks lost rebuilding an evaluation environment that should have been shared.',
      },
      {
        id: 'tl8',
        roleId: 'genai',
        whenISO: ago(38),
        kind: 'review',
        title: 'Quarterly review with delivery and talent',
        detail:
          'Reviewed the widening gap. Agreed the cause was working conditions rather than the people in the role.',
      },
      {
        id: 'tl9',
        roleId: 'genai',
        whenISO: ago(21),
        kind: 'change',
        title: 'Hiring check flagged as unreliable',
        detail:
          'The system design assessment stopped predicting performance. Two of three who passed are underperforming.',
      },
      {
        id: 'tl10',
        roleId: 'genai',
        whenISO: ago(9),
        kind: 'change',
        title: 'New evaluation-design check introduced',
        detail:
          'Added alongside the existing checks. Early results are tracking real performance closely.',
      },
      {
        id: 'tl11',
        roleId: 'genai',
        whenISO: ago(2),
        kind: 'detection',
        title: 'Shared evaluation environment proposed',
        detail:
          'Identified as the highest-impact fix available. Awaiting approval from the delivery lead.',
      },
    ],

    evidence: [
      {
        id: 'ev1',
        roleId: 'genai',
        whenISO: ago(102),
        source: 'Delivery retrospectives (4 accounts)',
        summary:
          'Evaluation design came up as the blocking skill in eleven of fourteen retrospectives.',
        confidence: 'high',
        outcomeConfirmed: true,
      },
      {
        id: 'ev2',
        roleId: 'genai',
        whenISO: ago(88),
        source: 'Manager interviews (6 leads, independent)',
        summary:
          'Six leads independently described the same shift from model building to system delivery.',
        confidence: 'high',
        outcomeConfirmed: true,
      },
      {
        id: 'ev3',
        roleId: 'genai',
        whenISO: ago(64),
        source: 'Exit conversation',
        summary:
          'Departure attributed to time lost rebuilding tooling, not to compensation or management.',
        confidence: 'moderate',
        outcomeConfirmed: true,
      },
      {
        id: 'ev4',
        roleId: 'genai',
        whenISO: ago(45),
        source: 'Ramp timing across 9 hires',
        summary:
          'Median time to first useful contribution is 7.4 weeks, against a 4-week expectation.',
        confidence: 'high',
        outcomeConfirmed: true,
      },
      {
        id: 'ev5',
        roleId: 'genai',
        whenISO: ago(21),
        source: 'Assessment outcomes vs. performance ratings',
        summary:
          'System design scores show almost no relationship to performance after six months.',
        confidence: 'high',
        outcomeConfirmed: true,
      },
      {
        id: 'ev6',
        roleId: 'genai',
        whenISO: ago(6),
        source: 'Client feedback, two accounts',
        summary:
          'Clients asked for clearer explanations of model behaviour in steering meetings.',
        confidence: 'moderate',
        outcomeConfirmed: false,
      },
    ],

    recommendations: [
      {
        id: 'rc1',
        roleId: 'genai',
        title: 'Set up a shared evaluation environment',
        rationale:
          'Nine of the last eleven joiners rebuilt this themselves. Removing it should cut roughly three weeks from every new start and address the most common reason people leave this role.',
        impact: 'high',
        status: 'open',
        createdISO: ago(2),
      },
      {
        id: 'rc2',
        roleId: 'genai',
        title: 'Retire the system design assessment',
        rationale:
          'It no longer predicts performance for this role — 48% accuracy across nine hires. The evaluation-design check is doing the work it used to do.',
        impact: 'high',
        status: 'open',
        createdISO: ago(9),
      },
      {
        id: 'rc3',
        roleId: 'genai',
        title: 'Shorten client data access approval',
        rationale:
          'Nine days on average before a new engineer can touch real data. Two approvals could reasonably become one.',
        impact: 'medium',
        status: 'open',
        createdISO: ago(15),
      },
      {
        id: 'rc4',
        roleId: 'genai',
        title: 'Add client explanation to the interview',
        rationale:
          'Client-facing explanation became part of the job this year but is not checked anywhere in hiring.',
        impact: 'medium',
        status: 'accepted',
        createdISO: ago(30),
      },
    ],

    approvals: [
      {
        id: 'ap1',
        roleId: 'genai',
        title: 'Fund a shared evaluation environment',
        requestedBy: 'Rohit Iyer',
        approver: 'Arjun Menon',
        status: 'pending',
        requestedISO: ago(2),
      },
      {
        id: 'ap2',
        roleId: 'genai',
        title: 'Add evaluation-design check to hiring',
        requestedBy: 'Aditi Mehta',
        approver: 'Rohit Iyer',
        status: 'approved',
        requestedISO: ago(12),
        decidedISO: ago(9),
        note: 'Approved. Run it alongside the existing checks for one quarter before removing anything.',
      },
      {
        id: 'ap3',
        roleId: 'genai',
        title: 'Update what the business needs from this role',
        requestedBy: 'Rohit Iyer',
        approver: 'Ravi Venkatesan',
        status: 'approved',
        requestedISO: ago(100),
        decidedISO: ago(96),
        note: 'Agreed — this matches what delivery has been telling us since the LLM programmes started.',
      },
    ],

    reviews: [
      {
        id: 'rv1',
        roleId: 'genai',
        whenISO: ago(38),
        reviewer: 'Arjun Menon',
        outcome: 'Conditions, not people',
        note: 'The team is strong. What is missing is shared tooling and faster data access.',
      },
      {
        id: 'rv2',
        roleId: 'genai',
        whenISO: ago(128),
        reviewer: 'Rohit Iyer',
        outcome: 'Role has changed',
        note: 'The work moved toward LLM delivery. The description had not caught up.',
      },
    ],

    decisions: [
      {
        id: 'hd1',
        roleId: 'genai',
        candidate: 'Candidate A-114',
        decidedISO: ago(240),
        decision: 'hired',
        predictedStrong: true,
        performedStrong: true,
        note: 'Strong on pipeline debugging. Performing as expected.',
      },
      {
        id: 'hd2',
        roleId: 'genai',
        candidate: 'Candidate A-121',
        decidedISO: ago(205),
        decision: 'hired',
        predictedStrong: true,
        performedStrong: false,
        note: 'Passed system design comfortably; struggling with open-ended evaluation work.',
      },
      {
        id: 'hd3',
        roleId: 'genai',
        candidate: 'Candidate A-133',
        decidedISO: ago(150),
        decision: 'hired',
        predictedStrong: true,
        performedStrong: false,
        note: 'Same pattern — strong assessment, slow to contribute on live delivery.',
      },
      {
        id: 'hd4',
        roleId: 'genai',
        candidate: 'Candidate A-140',
        decidedISO: ago(120),
        decision: 'declined',
        predictedStrong: false,
        performedStrong: null,
        note: 'Declined on evaluation depth. No outcome to compare.',
      },
      {
        id: 'hd5',
        roleId: 'genai',
        candidate: 'Candidate A-158',
        decidedISO: ago(40),
        decision: 'hired',
        predictedStrong: true,
        performedStrong: true,
        note: 'First hire assessed with the evaluation-design check. Contributing in week three.',
      },
      {
        id: 'hd6',
        roleId: 'genai',
        candidate: 'Candidate A-163',
        decidedISO: ago(12),
        decision: 'hired',
        predictedStrong: true,
        performedStrong: null,
        note: 'Too early to tell — review due in six weeks.',
      },
    ],

    documents: [
      {
        id: 'doc1',
        roleId: 'genai',
        name: 'GenAI unit delivery review — Q2',
        kind: 'report',
        addedISO: ago(40),
        addedBy: 'Arjun Menon',
        summary: 'Quarterly delivery performance across four enterprise LLM accounts.',
      },
      {
        id: 'doc2',
        roleId: 'genai',
        name: 'Manager interview notes (6 leads)',
        kind: 'notes',
        addedISO: ago(88),
        addedBy: 'Rohit Iyer',
        summary: 'Independent accounts of how the role changed after the LLM programmes began.',
      },
      {
        id: 'doc3',
        roleId: 'genai',
        name: 'Ramp timing analysis',
        kind: 'report',
        addedISO: ago(45),
        addedBy: 'Aditi Mehta',
        summary: 'Time to first useful contribution across the last nine hires.',
      },
      {
        id: 'doc4',
        roleId: 'genai',
        name: 'Evaluation environment proposal',
        kind: 'spec',
        addedISO: ago(2),
        addedBy: 'Rohit Iyer',
        summary: 'Scope and cost for a shared staging environment for model evaluation.',
      },
    ],

    insights: [
      {
        id: 'in1',
        roleId: 'genai',
        title: 'The people are not the problem',
        body:
          'Performance ratings inside the role are steady. What changed is the time it takes anyone to become productive — which points at working conditions rather than who was hired.',
        confidence: 'high',
      },
      {
        id: 'in2',
        roleId: 'genai',
        title: 'One assessment is doing real damage',
        body:
          'The system design check has selected three people in a row who then underperformed. It was a good predictor two years ago; the work has moved on.',
        confidence: 'high',
      },
      {
        id: 'in3',
        roleId: 'genai',
        title: 'The fix is cheaper than the churn',
        body:
          'A shared evaluation environment costs a fraction of one replacement hire, and would address the most commonly cited reason for leaving this role.',
        confidence: 'moderate',
      },
    ],

    notifications: [
      {
        id: 'n1',
        title: 'A strong performer left the GenAI role',
        body: 'Exit reason traced to missing shared tooling. Worth reviewing this week.',
        whenISO: ago(0.2),
        read: false,
        severity: 'bad',
        link: '/roles/genai',
      },
      {
        id: 'n2',
        title: 'Hiring confidence has reduced',
        body: 'One check for Senior GenAI Engineer stopped matching real performance.',
        whenISO: ago(1.2),
        read: false,
        severity: 'warn',
        link: '/roles/genai/hiring',
      },
      {
        id: 'n3',
        title: 'Approval waiting on you',
        body: 'Rohit Iyer requested funding for a shared evaluation environment.',
        whenISO: ago(2),
        read: false,
        severity: 'info',
        link: '/roles/genai',
      },
      {
        id: 'n4',
        title: 'Product Designer role reviewed — no action needed',
        body: 'Results continue to match expectation.',
        whenISO: ago(4),
        read: true,
        severity: 'info',
        link: '/roles/design',
      },
    ],

    triggers: [
      {
        id: 't1',
        roleId: 'genai',
        title: 'A strong performer just left',
        note: 'reason traced to missing shared tooling',
        roleName: 'Senior GenAI Engineer',
        severity: 'bad',
        status: 'open',
        createdISO: ago(0.2),
      },
      {
        id: 't2',
        roleId: 'genai',
        title: 'A hiring check is no longer reliable',
        note: 'two of three who passed are underperforming',
        roleName: 'Senior GenAI Engineer',
        severity: 'warn',
        status: 'open',
        createdISO: ago(1.2),
      },
      {
        id: 't3',
        roleId: 'data',
        title: 'The work changed — new pipeline tooling',
        note: 'may affect what this role needs',
        roleName: 'Data Engineer',
        severity: 'warn',
        status: 'open',
        createdISO: ago(3),
      },
    ],

    declined: [
      {
        id: 'dc1',
        attempt: "Record one interviewer's opinion as fact",
        rule: 'A single interview view is not enough to change what the business expects. Three independent observations are needed.',
        actor: 'a.mehta',
        whenISO: ago(0.15),
      },
      {
        id: 'dc2',
        attempt: 'Change the role from a single comment',
        rule: 'One comment is not enough signal to act on. It has been kept for the next review instead.',
        actor: 'r.iyer',
        whenISO: ago(0.9),
      },
      {
        id: 'dc3',
        attempt: 'Save a rating that would follow a person',
        rule: 'Ratings describe whether someone fits a role in context — never the person in general.',
        actor: 'system',
        whenISO: ago(2.1),
      },
      {
        id: 'dc4',
        attempt: 'Backdate a hiring outcome',
        rule: 'Outcomes are recorded when they happen, so predictions can be graded honestly.',
        actor: 'a.mehta',
        whenISO: ago(5),
      },
    ],
  }
}
