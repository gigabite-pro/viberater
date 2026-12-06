// Home: what Vibe-Rater is, in one screen and a scroll. Live counts come from the DB
// (refreshed every 5 min); if the DB is unreachable the strip just doesn't show.
import { Bricolage_Grotesque, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import { sql } from "@/lib/db";
import s from "./page.module.css";

export const revalidate = 300;

const display = Bricolage_Grotesque({ subsets: ["latin"], weight: ["500", "700", "800"], variable: "--font-display" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-mono" });

async function liveCounts(): Promise<{ n: number; label: string }[]> {
  try {
    const [r] = await Promise.race([
      sql<{ people: number; connections: number; bumps: number; intros: number }[]>`
        select (select count(*) from users)::int as people,
               (select count(*) from edges)::int as connections,
               (select count(*) from bumps where paired_with is not null)::int as bumps,
               (select count(*) from intros where state = 'INTRO_SENT')::int as intros`,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000)),
    ]);
    return [
      { n: r.people, label: "people on the graph" },
      { n: r.connections, label: "real-life connections" },
      { n: r.bumps, label: "phones bumped" },
      { n: r.intros, label: "warm intros sent" },
    ].filter((c) => c.n > 0).slice(0, 3);
  } catch {
    return [];
  }
}

function Puck({ size = 120, cheer = false }: { size?: number; cheer?: boolean }) {
  return (
    <svg className={s.puck} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="52" cy="52" r="44" fill="#111111" />
      <circle cx="48" cy="48" r="44" fill={cheer ? "#FF4F1F" : "#FFC93C"} stroke="#111111" strokeWidth="3" />
      <circle cx="48" cy="48" r="30" fill="none" stroke="#111111" strokeOpacity="0.18" strokeWidth="2" />
      <circle cx="48" cy="48" r="16" fill="none" stroke="#111111" strokeOpacity="0.18" strokeWidth="2" />
      {cheer ? (
        <>
          <path d="M30 44 Q36 36 42 44" stroke="#111111" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M54 44 Q60 36 66 44" stroke="#111111" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M34 60 Q48 76 62 60 Z" fill="#111111" />
        </>
      ) : (
        <>
          <ellipse cx="36" cy="42" rx="6" ry="7.5" fill="#111111" />
          <ellipse cx="60" cy="42" rx="6" ry="7.5" fill="#111111" />
          <circle cx="38" cy="39.5" r="2" fill="#fff" />
          <circle cx="62" cy="39.5" r="2" fill="#fff" />
          <path d="M40 62 Q48 68 56 62" stroke="#111111" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

const STEPS = [
  { n: "01", title: "Bump phones", body: "Met someone cool? Tap your phones together. We pair you by the moment you bumped, not by GPS." },
  { n: "02", title: "See who they know", body: "Their friends you'd click with show up blurred, each with a Vibe Score and what you share." },
  { n: "03", title: "Get vouched in", body: "Tap Request Intro and we text your mutual friend. They reply YES, or NO. That's it." },
  { n: "04", title: "Unblur, live", body: "The match unblurs on your phone and on the projector, and you both get an intro text with an actual opener." },
];

const CREATOR = [
  { title: "Vibe Pass", body: "Your free Stan lead magnet becomes the door in. Fans get a personal reason to show up, not just a link." },
  { title: "Vibe Lures", body: "Drop an IRL event and your crew gets a text. At the door, everyone sees who in the room shares their vibe." },
  { title: "Pods", body: "One tap groups the room into small pods of strangers who'd get along, each with a colour and a topic." },
  { title: "Audience DNA", body: "What your fans are actually into, and what to launch on Stan next. Also feeds straight into Stanley." },
];

export default async function Home() {
  const counts = await liveCounts();
  return (
    <div className={`${s.page} ${display.variable} ${mono.variable}`}>
      <header className={s.nav}>
        <Link href="/" className={s.brand}>
          <Puck size={34} />
          <span>Vibe-Rater</span>
        </Link>
        <nav className={s.navLinks}>
          <a href="#how">How it works</a>
          <a href="#creators">For creators</a>
          <Link href="/stage" className={s.navCta}>Live projector</Link>
        </nav>
      </header>

      <main>
        <section className={s.hero}>
          <div className={s.heroCopy}>
            <p className={s.kicker}>Meet people through people you know</p>
            <h1 className={s.title}>
              &ldquo;Can I get your <span className={s.mark}>Vibe-Rater</span>?&rdquo;
            </h1>
            <p className={s.lede}>
              Bump phones with someone you just met. See the people <em>they</em> know that you&apos;d actually click
              with, then get a friend to vouch you in.
            </p>
            <div className={s.ctas}>
              <Link href="/get" className={`${s.btn} ${s.btnHot}`}>Get the app</Link>
              <Link href="/stage" className={`${s.btn} ${s.btnPlain}`}>Watch it live</Link>
            </div>
          </div>

          <div className={s.heroArt} aria-hidden="true">
            <div className={s.puckWrap}><Puck size={92} cheer /></div>
            <div className={`${s.card} ${s.matchCard}`}>
              <div className={s.matchTop}>
                <div className={s.blurFace} />
                <div>
                  <div className={s.blurName}>A••••</div>
                  <div className={s.via}>via Sarah · 2nd degree</div>
                </div>
                <div className={s.score}>
                  <span className={s.scoreNum}>87</span>
                  <span className={s.scoreLabel}>VIBE</span>
                </div>
              </div>
              <div className={s.shared}>
                You both love <b>Kaytranada</b>, <b>Jamie xx</b> and <b>Past Lives</b>
              </div>
              <div className={`${s.btn} ${s.btnHot} ${s.btnSmall}`}>Ask Sarah to vouch</div>
            </div>
            <div className={`${s.card} ${s.textCard}`}>
              <div className={s.bubbleIn}>Ana wants you to vouch them in to Aisha. Reply YES 7 or NO 7</div>
              <div className={s.bubbleOut}>YES 7</div>
            </div>
          </div>
        </section>

        {counts.length ? (
          <section className={s.stats} style={{ gridTemplateColumns: `repeat(${counts.length}, 1fr)` }} aria-label="Live numbers">
            {counts.map((c) => (
              <div key={c.label}><span className={s.statNum}>{c.n.toLocaleString()}</span><span>{c.label}</span></div>
            ))}
          </section>
        ) : null}

        <section id="how" className={s.section}>
          <h2 className={s.h2}>How it works</h2>
          <div className={s.steps}>
            {STEPS.map((st) => (
              <div key={st.n} className={`${s.card} ${s.step}`}>
                <span className={s.stepN}>{st.n}</span>
                <h3>{st.title}</h3>
                <p>{st.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="creators" className={`${s.section} ${s.creators}`}>
          <div className={s.creatorsHead}>
            <p className={s.kickerDark}>For Stan creators</p>
            <h2 className={s.h2}>Turn followers into a crew that actually meets.</h2>
            <p className={s.creatorsLede}>
              Your audience already shares your taste. Vibe-Rater helps them find each other in real life, at your events.
            </p>
          </div>
          <div className={s.creatorGrid}>
            {CREATOR.map((c) => (
              <div key={c.title} className={s.creatorItem}>
                <h3>{c.title}</h3>
                <p>{c.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className={s.section}>
          <div className={`${s.card} ${s.privacy}`}>
            <div>
              <h2 className={s.h3}>What we keep</h2>
              <p>
                Your synced taste is saved to your profile. Matching runs on a 48-number vibe and hashed items, so the
                server knows <em>that</em> you match, and your phone works out <em>why</em>.
              </p>
            </div>
            <Link href="/get" className={`${s.btn} ${s.btnHot}`}>Get the app</Link>
          </div>
        </section>
      </main>

      <footer className={s.footer}>
        <span>Built at HackAI × Stan, Toronto · December 2026</span>
        <Link href="/stage">Projector</Link>
      </footer>
    </div>
  );
}
