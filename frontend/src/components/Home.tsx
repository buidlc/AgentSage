import { useState } from 'react'
import { motion } from 'motion/react'
import { useI18n } from '../lib/i18n'
import LanguageSwitcher from './LanguageSwitcher'
import OnChain from './OnChain'
import SageChat from './SageChat'

interface Props {
  connecting: boolean
  hasWallet: boolean
  onConnect: () => void
  connected?: boolean
  onEnter?: () => void
}

const X_URL = 'https://x.com/buidlc1'
const GITHUB_URL = 'https://github.com/buidlc'
const DISCORD_URL = 'https://discord.com/users/buidlc'
const TELEGRAM_URL = 'https://t.me/sageogbot'

export default function Home({
  connecting,
  hasWallet,
  onConnect,
  connected,
  onEnter,
}: Props) {
  const { t } = useI18n()
  const [legal, setLegal] = useState<null | 'docs' | 'terms' | 'privacy'>(null)
  const cta = connected
    ? t('dashboard')
    : connecting
      ? t('connecting')
      : hasWallet
        ? t('connect')
        : t('getWallet')
  const primary = connected && onEnter ? onEnter : onConnect

  return (
    <div className="flex min-h-screen flex-col">
      <header>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-5 py-5 sm:px-8">
          <span className="flex shrink-0 items-center gap-2.5">
            <img
              src="/img/logo.jpg"
              alt="Agent Sage"
              className="h-9 w-9 rounded-lg object-cover"
            />
            <span className="hidden whitespace-nowrap font-display text-xl text-bone sm:inline sm:text-2xl">
              Agent Sage
            </span>
          </span>
          <div className="flex shrink-0 items-center gap-2.5">
            <LanguageSwitcher />
            <button
              onClick={primary}
              className="rounded-full bg-white px-4 py-2 text-sm font-medium text-bg transition hover:bg-white/90"
            >
              {cta}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:py-24">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-start"
          >
            <h1 className="text-2xl leading-tight text-bone sm:text-3xl">{t('heroTitle')}</h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-bone-dim">{t('heroSub')}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                onClick={primary}
                className="rounded-full bg-white px-7 py-3 text-sm font-medium text-bg transition hover:bg-white/90"
              >
                {cta}
              </button>
              <a
                href="#how-it-works"
                className="rounded-full px-6 py-3 text-sm text-bone-dim transition hover:text-bone"
              >
                {t('seeHow')}
              </a>
            </div>
            {!connected && <p className="mt-4 text-xs text-muted">{t('beginNote')}</p>}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.1 }}
            className="relative overflow-hidden rounded-3xl"
          >
            <img
              src="/img/hero-own.jpg"
              alt=""
              className="h-[360px] w-full object-cover sm:h-[470px]"
              loading="eager"
            />
          </motion.div>
        </section>

        <section className="py-10 sm:py-14">
          <OnChain />
        </section>

        <section id="telegram">
          <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
            <p className="text-xs uppercase tracking-[0.25em] text-sage">{t('tgKicker')}</p>
            <h2 className="mt-4 max-w-2xl text-2xl leading-snug text-bone sm:text-3xl">
              {t('tgTitle')}
            </h2>
            <p className="mt-4 max-w-2xl leading-relaxed text-bone-dim">{t('tgBody')}</p>
            <div className="mt-8 grid gap-6 sm:grid-cols-3">
              <Benefit title={t('tg1t')} body={t('tg1b')} />
              <Benefit title={t('tg2t')} body={t('tg2b')} />
              <Benefit title={t('tg3t')} body={t('tg3b')} />
            </div>
            <div className="mt-8">
              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-block rounded-full bg-white px-7 py-3 text-sm font-medium text-bg transition hover:bg-white/90"
              >
                {t('tgCta')}
              </a>
            </div>
          </div>
        </section>

        <section>
          <div className="mx-auto max-w-5xl px-5 py-14 sm:px-8 sm:py-20">
            <div className="flex items-center gap-4">
              <img
                src="/img/logo.jpg"
                alt="Agent Sage"
                className="h-16 w-16 shrink-0 rounded-2xl object-cover sm:h-20 sm:w-20"
                loading="lazy"
              />
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-sage">{t('whatItIs')}</p>
                <h2 className="mt-1 font-display text-3xl text-bone sm:text-4xl">Agent Sage</h2>
              </div>
            </div>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-bone-dim">{t('sageBody')}</p>
            <SageChat />
          </div>
        </section>

        <section id="how">
          <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
            <p className="text-xs uppercase tracking-[0.25em] text-sage">{t('whatItDoes')}</p>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              <Feature img="/img/feature-track.jpg" title={t('f1t')} body={t('f1b')} i={0} />
              <Feature img="/img/feature-talk.jpg" title={t('f2t')} body={t('f2b')} i={1} />
              <Feature img="/img/feature-own.jpg" title={t('f3t')} body={t('f3b')} i={2} />
            </div>
          </div>
        </section>

        <section id="how-it-works">
          <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
            <p className="text-xs uppercase tracking-[0.25em] text-sage">How it works</p>
            <h2 className="mt-4 max-w-2xl text-2xl leading-snug text-bone sm:text-3xl">
              From a quick note to advice you own, in three steps.
            </h2>
            <HowItWorks />
          </div>
        </section>

        <section>
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-2">
            <div className="order-2 lg:order-1">
              <ComparisonTable />
            </div>
            <div className="order-1 lg:order-2">
              <p className="text-xs uppercase tracking-[0.25em] text-sage">{t('howItHelps')}</p>
              <div className="mt-6 space-y-6">
                <Benefit title={t('b1t')} body={t('b1b')} />
                <Benefit title={t('b2t')} body={t('b2b')} />
                <Benefit title={t('b3t')} body={t('b3b')} />
              </div>
            </div>
          </div>
        </section>

        <section id="roadmap">
          <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
            <p className="text-xs uppercase tracking-[0.25em] text-sage">Roadmap</p>
            <h2 className="mt-4 max-w-2xl text-2xl leading-snug text-bone sm:text-3xl">
              A strong simple core now, deeper every round.
            </h2>
            <p className="mt-4 max-w-2xl leading-relaxed text-bone-dim">
              Sage ships in the open and gets deeper with every release. Here is what is live today
              and what is coming next.
            </p>
            <Roadmap />
          </div>
        </section>

        <section>
          <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
            <p className="text-xs uppercase tracking-[0.25em] text-sage">{t('builtOn0G')}</p>
            <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:items-center">
              <div>
                <img src="/0g-logo.svg" alt="0G" className="h-12 w-12 rounded-xl" />
                <h2 className="mt-6 text-xl leading-snug text-bone sm:text-2xl">{t('builtTitle')}</h2>
                <p className="mt-4 leading-relaxed text-bone-dim">{t('builtBody')}</p>
              </div>
              <div className="space-y-6">
                <Benefit title={t('z1t')} body={t('z1b')} />
                <Benefit title={t('z2t')} body={t('z2b')} />
                <Benefit title={t('z3t')} body={t('z3b')} />
              </div>
            </div>
          </div>
        </section>

        <section>
          <div className="mx-auto max-w-5xl px-5 py-14 sm:px-8 sm:py-20">
            <div className="relative overflow-hidden rounded-3xl">
              <img
                src="/img/money-side.jpg"
                alt=""
                className="h-[380px] w-full object-cover sm:h-[440px]"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-bg/70" />
              <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                <h2 className="text-2xl text-bone sm:text-3xl">{t('closingTitle')}</h2>
                {!connected && <p className="mt-4 text-bone-dim">{t('beginNote')}</p>}
                <button
                  onClick={primary}
                  className="mt-8 rounded-full bg-white px-8 py-3 text-sm font-medium text-bg transition hover:bg-white/90"
                >
                  {cta}
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
          <div className="flex flex-wrap gap-12 sm:gap-16">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted">{t('footResources')}</p>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <button onClick={() => setLegal('docs')} className="text-bone-dim transition hover:text-bone">
                    {t('footDocs')}
                  </button>
                </li>
                <li>
                  <button onClick={() => setLegal('terms')} className="text-bone-dim transition hover:text-bone">
                    {t('footTerms')}
                  </button>
                </li>
                <li>
                  <button onClick={() => setLegal('privacy')} className="text-bone-dim transition hover:text-bone">
                    {t('footPrivacy')}
                  </button>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-muted">{t('footContact')}</p>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <a href={X_URL} target="_blank" rel="noreferrer" className="text-bone-dim transition hover:text-bone">
                    X
                  </a>
                </li>
                <li>
                  <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="text-bone-dim transition hover:text-bone">
                    GitHub
                  </a>
                </li>
                <li>
                  <a href={DISCORD_URL} target="_blank" rel="noreferrer" className="text-bone-dim transition hover:text-bone">
                    Discord
                  </a>
                </li>
              </ul>
            </div>
          </div>
          <p className="mt-10 text-xs text-muted">{t('footCopyright')}</p>
        </div>
      </footer>

      {legal && <InfoModal kind={legal} onClose={() => setLegal(null)} />}
    </div>
  )
}

function Feature({ img, title, body, i = 0 }: { img: string; title: string; body: string; i?: number }) {
  return (
    <motion.div
      className="overflow-hidden rounded-2xl bg-surface/30"
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.5, delay: i * 0.12, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -6 }}
    >
      <div className="h-44 overflow-hidden">
        <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" />
      </div>
      <div className="p-5">
        <h3 className="font-display text-xl text-bone">{title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-bone-dim">{body}</p>
      </div>
    </motion.div>
  )
}

function Benefit({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <h3 className="text-base text-bone">{title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-bone-dim">{body}</p>
    </div>
  )
}

const COMPARE_ROWS = [
  'Money, health, fitness, anything',
  'Affordable AI advisor',
  'Your data, owned on-chain',
  'Private, readable only by you',
]

function Check() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="h-4 w-4 text-sage"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 10.5l3.8 3.8L16 6" />
    </svg>
  )
}

function Cross() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="h-3.5 w-3.5 text-muted/50"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
    >
      <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" />
    </svg>
  )
}

function ComparisonTable() {
  return (
    <div>
      <div className="grid grid-cols-[1fr_5.5rem_5.5rem] items-center py-4">
        <span />
        <span className="text-center text-[11px] font-medium uppercase tracking-wider text-sage">
          Agent Sage
        </span>
        <span className="text-center text-[11px] uppercase tracking-wider text-muted">Other AI</span>
      </div>
      {COMPARE_ROWS.map((row) => (
        <div
          key={row}
          className="grid grid-cols-[1fr_5.5rem_5.5rem] items-center border-t border-line/50 py-4"
        >
          <span className="pr-3 text-sm text-bone-dim">{row}</span>
          <span className="flex justify-center">
            <Check />
          </span>
          <span className="flex justify-center">
            <Cross />
          </span>
        </div>
      ))}
    </div>
  )
}

const STEPS = [
  {
    n: '01',
    t: 'Log anything',
    b: 'Type it in plain words. A spend, a workout, a mood, a note. Sage reads it and files it under the right area for you.',
  },
  {
    n: '02',
    t: 'Sage thinks on 0G',
    b: 'Your real numbers run through Sage on 0G Compute. Honest analysis and advice across every area you track, at a fraction of the usual cost.',
  },
  {
    n: '03',
    t: 'Owned on 0G',
    b: 'Each record is encrypted with your own key, stored on 0G Storage, and anchored to your wallet on 0G Chain. Only you can ever read it.',
  },
]

const reveal = (i: number) => ({
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: 0.5, delay: i * 0.14, ease: [0.22, 1, 0.36, 1] as const },
})

function FlowConnectors({ n }: { n: number }) {
  return (
    <>
      <motion.div
        className="flow-line pointer-events-none absolute left-[12%] right-[12%] top-10 hidden h-px origin-left md:block"
        initial={{ scaleX: 0, opacity: 0 }}
        whileInView={{ scaleX: 1, opacity: 1 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.9, ease: 'easeInOut' }}
      />
      {Array.from({ length: n - 1 }).map((_, i) => (
        <motion.span
          key={i}
          className="absolute top-10 hidden -translate-x-1/2 -translate-y-1/2 md:block"
          style={{ left: `${((i + 1) / n) * 100}%` }}
          initial={{ opacity: 0, x: -6 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.3, delay: 0.45 + i * 0.18 }}
        >
          <span className="block h-0 w-0 border-y-[5px] border-l-[8px] border-y-transparent border-l-sage/50" />
        </motion.span>
      ))}
    </>
  )
}

function HowItWorks() {
  return (
    <div className="relative mt-14">
      <FlowConnectors n={STEPS.length} />
      <div className="flex flex-col items-stretch gap-12 md:flex-row md:gap-6">
        {STEPS.map((s, i) => (
          <motion.div
            key={s.n}
            className="flex flex-1 flex-col items-center px-3 text-center"
            {...reveal(i)}
          >
            <motion.div
              whileHover={{ y: -4, scale: 1.04 }}
              transition={{ type: 'spring', stiffness: 300, damping: 18 }}
              className="grid h-20 w-20 place-items-center rounded-full bg-surface ring-1 ring-sage/40 shadow-[0_0_30px_rgba(95,208,138,0.18)]"
            >
              <span className="font-display text-3xl text-sage">{s.n}</span>
            </motion.div>
            <h3 className="mt-6 text-base text-bone">{s.t}</h3>
            <p className="mt-2 max-w-[28ch] text-sm leading-relaxed text-bone-dim">{s.b}</p>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

const ROADMAP = [
  {
    tag: 'Now',
    live: true,
    title: 'The foundation, live',
    summary: 'Everything you need to track your life and own your data is already running on 0G.',
    items: [
      'Web platform for money, health, fitness, mind, and notes',
      'Telegram bot to log and ask Sage right from chat',
      'Sage advisor and natural language logging on 0G Compute',
      'Records encrypted in your browser and owned on 0G',
    ],
  },
  {
    tag: 'Next',
    title: 'Faster, and everywhere',
    summary: 'We sharpen speed and reach so Sage feels instant and meets you where you already are.',
    items: [
      'A faster, smoother platform with near instant answers',
      'A lighter Telegram bot tuned to scale to thousands of people',
      'Recurring entries and gentle daily check ins',
    ],
  },
  {
    tag: 'Soon',
    title: 'Sage gets smarter',
    summary: 'Sage moves from answering questions to anticipating them, and you can simply talk to it.',
    items: [
      'Voice to Sage, speak your day and it understands and plans with you',
      'Proactive nudges and forecasts drawn from your own history',
      'Custom areas you define beyond the built in ones',
    ],
  },
  {
    tag: 'Later',
    title: 'Your whole life, scaled',
    summary: 'Broaden what Sage covers and open it to everyone on mainnet.',
    items: [
      'Multi currency and deeper tax knowledge for each country',
      'Shared and household tracking for families and teams',
      'Optional links to bank and wearable data, owned by you',
      'Mainnet launch on the same live code',
    ],
  },
]

function Roadmap() {
  return (
    <div className="relative mt-14">
      <FlowConnectors n={ROADMAP.length} />
      <div className="flex flex-col items-stretch gap-12 md:flex-row md:gap-6">
        {ROADMAP.map((p, i) => (
          <motion.div
            key={p.tag}
            className="flex flex-1 flex-col items-center px-2 text-center"
            {...reveal(i)}
          >
            <motion.div
              whileHover={{ y: -4, scale: 1.04 }}
              transition={{ type: 'spring', stiffness: 300, damping: 18 }}
              className={
                p.live
                  ? 'relative grid h-20 w-20 place-items-center rounded-full bg-surface ring-1 ring-sage shadow-[0_0_30px_rgba(95,208,138,0.3)]'
                  : 'grid h-20 w-20 place-items-center rounded-full bg-surface ring-1 ring-white/15'
              }
            >
              {p.live && (
                <span className="animate-halo absolute inset-0 rounded-full ring-1 ring-sage" />
              )}
              <span
                className={`text-xs font-medium uppercase tracking-[0.15em] ${p.live ? 'text-sage' : 'text-muted'}`}
              >
                {p.tag}
              </span>
            </motion.div>
            <h3 className="mt-6 text-base text-bone">{p.title}</h3>
            <p className="mt-2 max-w-[26ch] text-xs leading-relaxed text-muted">{p.summary}</p>
            <ul className="mt-4 space-y-1.5">
              {p.items.map((it) => (
                <li key={it} className="text-sm leading-relaxed text-bone-dim">
                  {it}
                </li>
              ))}
            </ul>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

const INFO_CONTENT: Record<
  'docs' | 'terms' | 'privacy',
  { title: string; sections: { h?: string; p: string }[] }
> = {
  docs: {
    title: 'Getting started',
    sections: [
      {
        p: 'Agent Sage is your personal assistant for the parts of life worth keeping track of. Your money, your health, your fitness, your mood, or just notes to yourself. Tell it what is going on, ask it anything, and it remembers for you.',
      },
      {
        h: 'Log what happens',
        p: 'Pick an area at the top, like Finance or Health, then type what happened in plain words. Things like spent 20 on lunch or ran 5k this morning. Sage understands you and files it in the right place. You can also just tell Sage in the chat and it will take care of it.',
      },
      {
        h: 'Ask anything',
        p: 'Sage is a general assistant, so you can ask it anything at all, from a quick question to advice on your day, not just about your money or the app. On the home page Sage answers any question. In the dashboard it also looks at what you have logged and gives you honest, friendly advice meant for you. Logging and tracking your own things happens in the dashboard.',
      },
      {
        h: 'It is all yours',
        p: 'Everything you log belongs to you and only you. Sage keeps it safe so no one else can see it, and you can clear any of it, or all of it, any time simply by asking.',
      },
      {
        h: 'Take it anywhere',
        p: 'You can also chat with Sage right inside Telegram, so you can jot a thought or ask a quick question wherever you are.',
      },
    ],
  },
  terms: {
    title: 'Terms',
    sections: [
      { p: 'Welcome. By using Agent Sage you are agreeing to a few simple things.' },
      {
        p: 'Sage is here to help and to give friendly, everyday guidance. It is not a replacement for a professional when something really matters, like a doctor, an accountant, or a lawyer. The big decisions are always yours to make.',
      },
      {
        p: 'Please use Sage kindly and honestly, and only for your own personal life.',
      },
      {
        p: 'Sage is young and still growing. Things may change, and once in a while something may not work perfectly. We are always improving it and we do our best to keep it running smoothly.',
      },
      { p: 'That is it. Use Sage, enjoy it, and take good care of yourself.' },
    ],
  },
  privacy: {
    title: 'Privacy',
    sections: [
      { p: 'Your life is your business. Here is how we treat it, in plain words.' },
      {
        p: 'Whatever you log in Sage belongs to you. Only you can open it. We cannot read it, and we will never sell it or hand it to anyone.',
      },
      {
        p: 'Sage uses what you log for one reason only, to help you. To answer your questions and give you advice meant just for you.',
      },
      {
        p: 'You are always in control. You can clear any of your data, or all of it, any time by asking Sage or using the app. When you sign out, your session ends.',
      },
      {
        p: 'No long forms, no passwords to remember. Simple, and private from the start.',
      },
    ],
  },
}

function InfoModal({
  kind,
  onClose,
}: {
  kind: 'docs' | 'terms' | 'privacy'
  onClose: () => void
}) {
  const data = INFO_CONTENT[kind]
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 sm:p-5" onClick={onClose}>
      <div
        className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-2xl text-bone">{data.title}</h3>
          <button onClick={onClose} aria-label="Close" className="px-2 text-muted transition hover:text-bone">
            ×
          </button>
        </div>
        <div className="mt-5 space-y-5 text-sm leading-relaxed text-bone-dim">
          {data.sections.map((s, i) => (
            <div key={i}>
              {s.h && <p className="mb-1 text-bone">{s.h}</p>}
              <p>{s.p}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
