import Link from 'next/link';
import type { ReactNode } from 'react';
import { readTheme } from '../lib/session';
import { DemoDeck } from './demo-deck';
import { DemoVideo } from './demo-video';
import { DESIGNS, DesignSketch } from './design-choice';
import { ThemeToggle } from './theme-toggle';
import { Icon, type IconName } from './ui/icon';
import { Logo } from './ui/logo';

declare module 'react' {
  interface CSSProperties {
    /** Variables CSS lues par une classe de `globals.css`. */
    [variable: `--${string}`]: string;
  }
}

const WIDTH = 'mx-auto max-w-6xl px-4 sm:px-6';
const SECTION = `${WIDTH} py-16 lg:py-24`;
const TITLE =
  'scroll-rise text-[28px] leading-9 tracking-[-0.01em] text-balance lg:text-4xl lg:leading-11';
const LEAD = 'scroll-rise text-soft mt-4 max-w-[52ch] text-base leading-7';
const LARGE = 'h-12 px-5 text-base';

/** Accueil d'un visiteur : ce que fait Shift, montré avec les composants de l'application. */
export async function Landing() {
  return (
    <>
      <header className="bg-page/85 sticky top-0 z-20 backdrop-blur-md">
        <div className={`${WIDTH} flex h-16 items-center gap-1`}>
          <Logo />
          <div className="ml-auto">
            <ThemeToggle theme={await readTheme()} />
          </div>
          <Link href="/login" className="button button-quiet">
            Connexion
          </Link>
          <Link href="/register" className="button button-primary max-sm:hidden">
            Créer mon compte
          </Link>
        </div>
      </header>

      <div className={`${WIDTH} pt-4 lg:pt-6`}>
        <Hook />
        <DemoVideo
          name="la présentation"
          label="Présentation : Shift rassemble les offres, note chacune, adapte le CV, vérifie ce que l’IA écrit, puis attend votre accord"
          src="/presentation.mp4"
          poster="/presentation.jpg"
          width={1920}
          height={1080}
          hasSound
          className="w-[min(100%,calc((100dvh-328px)*16/9))] scroll-recede rounded-2xl border"
        />
      </div>

      {/* Coupe ce qui attend hors de l'écran, sans créer de zone défilante. */}
      <div className="overflow-x-clip">
        <section
          className={`${WIDTH} scroll-stage grid items-center gap-x-12 gap-y-10 pt-10 pb-16 lg:min-h-[calc(100dvh-64px)] lg:grid-cols-[minmax(0,1fr)_416px] lg:py-8`}
        >
          <div className="scroll-from-left">
            <h2 className="text-[32px] leading-[1.1] tracking-[-0.02em] text-balance lg:text-5xl">
              Un geste pour trier, un CV prêt à relire
            </h2>
            <p className="text-soft mt-6 max-w-[46ch] text-lg leading-7">
              Shift rassemble des offres d’emploi, vous montre celles qui vous correspondent et
              prépare un CV pour chacune. Il ne vous reste qu’à relire et à postuler.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className={`button button-primary ${LARGE}`}>
                Créer mon compte
              </Link>
              <Link href="/jobs" className={`button ${LARGE}`}>
                Voir les offres
              </Link>
            </div>
          </div>
          <div className="scroll-from-right">
            <DemoVideo
              name="la démo"
              label="Démonstration : deux offres triées d’un geste, puis un CV créé, relu et validé"
              caption="Démo accélérée, avec un profil d’exemple"
              src="/demo.mp4"
              poster="/demo.jpg"
              width={720}
              height={1404}
              className="w-[clamp(246px,calc((100dvh-176px)*0.52),344px)] rounded-[28px] border-4"
            />
          </div>
        </section>
      </div>

      <div className="border-line bg-card border-y">
        <Advantages />
      </div>

      <div className="overflow-x-clip">
        <section
          className={`${SECTION} grid items-center gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_416px]`}
        >
          <div>
            <h2 className={TITLE}>
              <span className="scroll-ink">
                Voyez tout de suite si une offre est faite pour vous
              </span>
            </h2>
            <p className={LEAD}>
              <span className="scroll-ink">
                Shift compare l’annonce à votre CV sur quatre points : vos compétences, le poste,
                votre expérience et le contrat. Vous voyez ce qui correspond, ce qui manque, et
                pourquoi.
              </span>
            </p>
          </div>
          {/* Dans une page qui défile, les boutons de la pile restent sous la carte. */}
          <div className="scroll-stand min-w-0 max-sm:-mx-4 [&_.sticky]:static">
            <p className="text-soft text-center text-[13px]">
              Essayez avec ces offres d’exemple : glissez la carte
            </p>
            <DemoDeck />
          </div>
        </section>
      </div>

      <div className="border-line bg-card border-y">
        <Steps />
      </div>

      <section className={SECTION}>
        <div className="grid gap-x-16 lg:grid-cols-2 lg:items-end">
          <h2 className={TITLE}>Un CV plus convaincant, tiré de votre vrai parcours</h2>
          <p className={LEAD}>
            Une IA écrit les phrases, puis Shift vérifie chaque chiffre, chaque outil et chaque nom.
            Ce qui n’est pas dans votre profil est refusé.
          </p>
        </div>
        <Example label="Exemple de vérification" className="mt-10">
          <dl className="divide-line divide-y">
            <Row term="Vous avez écrit">
              Webdesigner chez Acme. J’ai refait le site internet de 12 agences
            </Row>
            <Row term="L’IA propose">
              <s className="decoration-danger text-soft">
                Refonte complète du site internet de 30 agences
              </s>
              <Verdict icon="close" className="text-danger">
                Refusé : « 30 » n’apparaît pas dans votre profil
              </Verdict>
            </Row>
            <Row term="Votre CV contient">
              <span className="font-medium">Refonte complète du site internet de 12 agences</span>
              <Verdict icon="check" className="text-good">
                Accepté : le chiffre est bien dans votre profil
              </Verdict>
            </Row>
          </dl>
        </Example>
        <p className="text-soft mt-4 max-w-[68ch]">
          Une exagération sans chiffre ni nom peut passer. C’est pourquoi vous relisez chaque
          phrase, à côté de ce que vous aviez écrit, avant de valider.
        </p>
      </section>

      <div className="border-line bg-card border-y">
        <section className={`${SECTION} grid gap-x-16 gap-y-8 lg:grid-cols-[2fr_3fr]`}>
          <h2 className={TITLE}>Ce que Shift utilise, en clair</h2>
          <dl className="divide-line border-line divide-y border-y">
            <Tool icon="briefcase" name="Des sites d’emploi, pour trouver les offres">
              Shift récupère les annonces de sites d’emploi et de pages de recrutement
              d’entreprises. Pour l’instant, surtout dans les métiers du numérique.
            </Tool>
            <Tool icon="filter" name="Un calcul, pour les noter">
              Les mêmes règles s’appliquent à toutes les offres, et chaque point gagné ou perdu vous
              est expliqué.
            </Tool>
            <Tool icon="copy" name="Une IA, pour écrire">
              C’est celle d’OpenAI, l’entreprise de ChatGPT. Elle reçoit les annonces et votre
              parcours. Shift retire d’abord vos coordonnées, mais une écriture inhabituelle peut
              lui échapper.
            </Tool>
          </dl>
        </section>
      </div>

      <div className={`${SECTION} grid gap-x-16 gap-y-16 lg:grid-cols-[3fr_2fr]`}>
        <section>
          <h2 className={TITLE}>Votre mise en page, ou l’une des nôtres</h2>
          <p className={LEAD}>
            Shift améliore le texte de votre PDF sans toucher à sa présentation, ou crée un nouveau
            CV d’une page dans l’un de ces trois styles.
          </p>
          <ul className="scroll-rise mt-8 grid max-w-xl grid-cols-3 gap-3 sm:gap-6">
            {DESIGNS.map(({ value, label, sketch }) => (
              <li key={value}>
                <DesignSketch className="scroll-fan w-full rounded-sm shadow-[0_8px_24px_rgb(17_24_39/0.06)]">
                  {sketch}
                </DesignSketch>
                <p className="text-soft mt-3 text-[13px]">{label}</p>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className={TITLE}>C’est vous qui postulez</h2>
          <p className={LEAD}>
            Shift n’envoie rien à votre place. Il réunit ce qu’il faut pour chaque candidature.
          </p>
          <ul className="divide-line border-line scroll-rise mt-8 divide-y border-y text-base">
            {(
              [
                ['download', 'Le CV en PDF, relu et validé par vous'],
                ['copy', 'Un message prêt à copier'],
                ['external', 'Le lien vers l’annonce de l’employeur'],
                ['check', 'Le suivi de ce que vous avez envoyé'],
              ] as const
            ).map(([icon, text]) => (
              <li key={icon} className="flex items-center gap-3 py-4">
                <Icon name={icon} className="text-accent" />
                {text}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="bg-accent text-on-accent">
        <div
          className={`${SECTION} flex flex-wrap items-center justify-between gap-x-16 gap-y-8 lg:py-20`}
        >
          <div>
            <h2 className={TITLE}>Importez votre CV, triez vos premières offres</h2>
            <p className="mt-3 max-w-[52ch] text-base leading-7">
              Votre profil se remplit à partir de votre PDF. Vous corrigez, Shift trie les offres.
            </p>
          </div>
          <Link
            href="/register"
            className={`button text-ink focus-visible:outline-on-accent ${LARGE}`}
          >
            Créer mon compte
          </Link>
        </div>
      </section>

      <footer className={`${WIDTH} text-soft flex flex-wrap items-center gap-x-6 gap-y-3 py-8`}>
        <Logo />
        <Link href="/jobs" className="link ml-auto">
          Offres
        </Link>
        <Link href="/login" className="link">
          Connexion
        </Link>
      </footer>
    </>
  );
}

/** Mots écartés avant « emploi », du dessous de la pile au dessus. */
const SWIPED = ['CDI', 'stage', 'job'];

/** Accroche : des mots sont balayés comme on trie les offres, jusqu'au bon. */
function Hook() {
  return (
    <h1 className="relative z-10 -mx-4 mb-6 overflow-x-clip text-center text-[clamp(20px,7vw,40px)] leading-[1.15] tracking-[-0.025em] lg:text-5xl xl:text-[56px]">
      <span className="block">
        Chercher un{' '}
        <span className="hook-word">
          emploi
          {SWIPED.map((word, index) => (
            <span
              key={word}
              data-word={word}
              className="hook-card"
              style={{
                '--side': index % 2 === 0 ? '1' : '-1',
                '--wait': `${String(700 + (SWIPED.length - 1 - index) * 550)}ms`,
              }}
            />
          ))}
        </span>{' '}
      </span>
      <span className="block transition-[opacity,translate] delay-[2100ms] duration-700 motion-safe:starting:translate-y-3 motion-safe:starting:opacity-0">
        ne devrait pas en être un.
      </span>
    </h1>
  );
}

/** Ce que chaque tâche demande sans Shift, puis avec. */
const ADVANTAGES = [
  {
    task: 'Chercher',
    without: 'Faire le tour de plusieurs sites, encore et encore',
    with: 'Les offres de plusieurs sites arrivent au même endroit',
  },
  {
    task: 'Choisir',
    without: 'Lire chaque annonce pour savoir si elle vous va',
    with: 'Une note sur 100 vous dit lesquelles regarder d’abord',
  },
  {
    task: 'Adapter le CV',
    without: 'Reprendre le même document pour chaque offre',
    with: 'Un CV adapté est écrit pour vous, il reste à le relire',
  },
  {
    task: 'Suivre',
    without: 'Se rappeler à qui vous avez écrit, et quand',
    with: 'Vos candidatures envoyées sont dans une liste, avec leur date',
  },
];

function Advantages() {
  return (
    <section className={SECTION}>
      <h2 className={TITLE}>Passez votre temps à postuler, pas à chercher</h2>
      <p className={LEAD}>
        Répondre à une offre demande quatre tâches. Shift prend en charge le plus répétitif de
        chacune.
      </p>
      <ul className="divide-line border-line mt-10 divide-y border-y">
        {ADVANTAGES.map((advantage) => (
          <li
            key={advantage.task}
            className="scroll-rise grid gap-x-8 gap-y-4 py-6 lg:grid-cols-[160px_minmax(0,1fr)_minmax(0,1fr)]"
          >
            <h3 className="text-lg leading-6 font-semibold">{advantage.task}</h3>
            <div>
              <p className="text-soft text-[13px]">Sans Shift</p>
              <p className="text-soft mt-1 text-base leading-6">
                <span className="scroll-strike">{advantage.without}</span>
              </p>
            </div>
            <div className="scroll-follow">
              <p className="text-good flex items-center gap-2 text-[13px]">
                <Icon name="check" />
                Avec Shift
              </p>
              <p className="mt-1 text-base leading-6 font-medium">{advantage.with}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

const FRAGMENT = 'border-line bg-card flex items-center gap-2 rounded-lg border px-3 py-2';

/** Parcours réel, dans l'ordre des écrans. L'aperçu illustre l'étape sans rien ajouter au texte. */
const STEPS: { title: string; text: string; preview: ReactNode }[] = [
  {
    title: 'Importez votre CV',
    text: 'Votre profil se remplit à partir du PDF. Complétez-le, puis indiquez le contrat et les villes qui vous vont.',
    preview: (
      <span className={FRAGMENT}>
        <Icon name="check" className="text-good" />
        Mon-CV.pdf
      </span>
    ),
  },
  {
    title: 'Triez les offres',
    text: 'Elles arrivent notées et classées. Un geste met l’offre en favori, un autre l’écarte.',
    preview: (
      <span className="flex gap-2">
        <span className={FRAGMENT}>
          <Icon name="heart" className="text-accent" />
          Favori
        </span>
        <span className={FRAGMENT}>
          <Icon name="close" className="text-soft" />
        </span>
      </span>
    ),
  },
  {
    title: 'Choisissez le CV',
    text: 'Faites adapter le vôtre, créez-en un nouveau ou gardez-le tel quel. Une lettre de motivation est possible aussi.',
    preview: (
      <span className="flex items-end gap-2">
        {DESIGNS.map(({ value, sketch }) => (
          <DesignSketch key={value} className="w-12 rounded-xs">
            {sketch}
          </DesignSketch>
        ))}
      </span>
    ),
  },
  {
    title: 'Relisez et validez',
    text: 'Chaque phrase s’affiche à côté de ce que vous aviez écrit. Rien n’est prêt à partir sans votre accord.',
    preview: (
      <span className={FRAGMENT}>
        <Icon name="check" className="text-good" />
        Tout est vérifié
      </span>
    ),
  },
  {
    title: 'Postulez',
    text: 'Envoyez votre dossier chez l’employeur, puis notez-le : Shift garde la liste de vos candidatures.',
    preview: (
      <span className={FRAGMENT}>
        <Icon name="send" className="text-accent" />
        Envoyée
      </span>
    ),
  },
];

function Steps() {
  return (
    <section className={SECTION}>
      <h2 className={TITLE}>De votre CV à la candidature, en cinq étapes</h2>
      <ol className="mt-10 lg:mt-14 lg:grid lg:grid-cols-5 lg:gap-x-6">
        {STEPS.map(({ title, text, preview }, index) => (
          // Le trait relie une étape à la suivante : vertical sur petit écran, horizontal ensuite.
          <li
            key={title}
            style={{ '--i': String(index) }}
            className="step before:bg-line relative pb-10 pl-14 before:absolute before:top-10 before:bottom-0 before:left-4.5 before:w-px last:pb-0 last:before:hidden lg:row-span-4 lg:grid lg:grid-rows-subgrid lg:p-0 lg:before:top-4.5 lg:before:-right-6 lg:before:bottom-auto lg:before:left-9 lg:before:h-px lg:before:w-auto"
          >
            <span
              aria-hidden
              className="step-number num border-line bg-card text-accent absolute top-0 left-0 flex size-9 items-center justify-center rounded-lg border border-b-3 text-base font-medium lg:relative"
            >
              {index + 1}
            </span>
            <h3 className="pt-1.5 text-lg leading-6 font-semibold lg:mt-5 lg:pt-0">{title}</h3>
            <p className="text-soft mt-2 text-[15px] leading-6">{text}</p>
            <div
              aria-hidden
              className="mt-4 flex items-start text-[13px] whitespace-nowrap lg:mt-5"
            >
              {preview}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Extrait de l'application, avec des données annoncées comme fictives. */
function Example({
  label,
  className = '',
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <figure className={`panel scroll-rise overflow-hidden rounded-2xl ${className}`}>
      <figcaption className="border-line bg-page text-soft border-b px-5 py-3 text-[13px] sm:px-8">
        {label}
      </figcaption>
      {children}
    </figure>
  );
}

function Tool({ icon, name, children }: { icon: IconName; name: string; children: ReactNode }) {
  return (
    <div className="scroll-rise py-6">
      <dt className="flex items-center gap-3 text-lg leading-6 font-semibold">
        <Icon name={icon} className="text-accent" />
        {name}
      </dt>
      <dd className="text-soft mt-2 max-w-[60ch] pl-7 text-base leading-7">{children}</dd>
    </div>
  );
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="scroll-follow grid gap-x-8 gap-y-1 px-5 py-5 sm:grid-cols-[160px_minmax(0,1fr)] sm:px-8">
      <dt className="text-soft leading-6">{term}</dt>
      <dd className="text-base leading-6">{children}</dd>
    </div>
  );
}

function Verdict({
  icon,
  className,
  children,
}: {
  icon: 'check' | 'close';
  className: string;
  children: ReactNode;
}) {
  return (
    <span className={`mt-2 flex gap-2 text-sm leading-5 ${className}`}>
      <Icon name={icon} className="mt-0.5" />
      {children}
    </span>
  );
}
