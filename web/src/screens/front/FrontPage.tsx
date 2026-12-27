import { Link } from 'react-router'
import { ButtonLink } from '@/ui/Button'
import { Heading } from '@/ui/Heading'
import { Hen } from '@/ui/Hen'
import { DrawnDots } from './DrawnDots'
import { drawing, hens, unsureHens } from '../count/drawn-shed'
import { Sweep } from './Sweep'
import styles from './FrontPage.module.css'

const code = 'https://github.com/hasnainsaleem18/hen-counter'

const answers = [
  {
    ask: 'Is the number always right?',
    say: 'No. It can miss a hen that sits behind another one or in a dark corner. You see a dot on every hen it counted, so you can correct it before you save.',
  },
  {
    ask: 'Who sees my pictures?',
    say: 'Nobody. The counting happens on your phone, and pictures and videos never leave it.',
  },
  {
    ask: 'Which phones does it work on?',
    say: 'iPhone and Android, in the browser. You can put it on your home screen like an app.',
  },
  {
    ask: 'Does it work without internet?',
    say: 'Yes. Open it once with internet and let the counter load. After that it counts without.',
  },
  {
    ask: 'What does it cost?',
    say: 'Nothing. There are no adverts and nothing to buy, and everyone can read the code.',
  },
  {
    ask: 'Do I need an account?',
    say: 'No. Your counts stay on your phone. With a free account they are also saved online, ready for a new phone.',
  },
]

/** What a new visitor and a search engine see first. A person with a shed never comes here. */
export function FrontPage() {
  return (
    <>
      <header className={styles.bar}>
        <div className={styles.wide}>
          <Hen className={styles.logo} />
          <span className={styles.name}>Hen counter</span>
          <Link to="/sign-in">Sign in</Link>
        </div>
      </header>
      <main>
        <section className="planks">
          <div className={`${styles.wide} ${styles.say}`}>
            <Heading title="Count hens and eggs with your phone, free" className={styles.title}>
              Count your hens with your phone
            </Heading>
            <div>
              <p className={styles.lead}>
                Film the shed once. The app puts a dot on each hen and gives you the number.
              </p>
              <div className={styles.act}>
                <Start />
                <p>Free, nothing to install</p>
              </div>
            </div>
          </div>
        </section>
        <Sweep />
        <Steps />
        <section className={styles.know}>
          <div className={styles.wide}>
            <h2 className={styles.part}>Good to know</h2>
            <dl>
              {answers.map(({ ask, say }) => (
                <div key={ask}>
                  <dt>{ask}</dt>
                  <dd>{say}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
        <section className={`planks ${styles.end}`}>
          <div className={styles.wide}>
            <h2 className={styles.part}>Try it in your shed</h2>
            <div className={styles.act}>
              <Start />
              <p className={styles.laptop}>On a computer? Open hen-counter.vercel.app on your phone.</p>
            </div>
          </div>
        </section>
      </main>
      <footer className={styles.foot}>
        <div className={styles.wide}>
          <span>Hen counter</span>
          <a href={code}>Code on GitHub</a>
          <Link to="/sign-in">Sign in</Link>
        </div>
      </footer>
    </>
  )
}

const Start = () => (
  <ButtonLink look="main" to="/new-shed" className={styles.start}>
    Start counting
  </ButtonLink>
)

function Steps() {
  const all = hens.length + unsureHens.length
  const days: [string, number][] = [
    ['Today', all],
    ['Yesterday', all],
    ['2 days ago', all],
    ['3 days ago', all - 1],
  ]
  return (
    <section className={`${styles.wide} ${styles.steps}`}>
      <h2 className={styles.part}>How it works</h2>
      <ol>
        <li>
          <div className={styles.picture} aria-hidden="true">
            <div className={`${styles.crop} ${styles.far}`}>
              <img src={drawing.src} alt="" loading="lazy" />
            </div>
            <div className={styles.phone} />
          </div>
          <div>
            <h3>
              <span>1</span> Sweep the shed
            </h3>
            <p>
              Stand at the door and move the phone slowly from the left wall to the right wall. A saved video or a
              picture works too.
            </p>
          </div>
        </li>
        <li>
          <div className={styles.picture} aria-hidden="true">
            <div className={`${styles.crop} ${styles.near}`}>
              <img src={drawing.src} alt="" loading="lazy" />
              <DrawnDots />
            </div>
          </div>
          <h3>
            <span>2</span> Check the dots
          </h3>
          <p>Green is a hen, blue is an egg, and yellow means the app is not sure. Tap to add or remove a dot.</p>
        </li>
        <li>
          <ul className={styles.days} aria-label="An example of saved counts">
            {days.map(([day, count]) => (
              <li key={day}>
                <span>{day}</span> <b>{count}</b>
              </li>
            ))}
          </ul>
          <h3>
            <span>3</span> Save the count
          </h3>
          <p>Every count is kept with its day, so you notice when the number changes.</p>
        </li>
      </ol>
    </section>
  )
}
